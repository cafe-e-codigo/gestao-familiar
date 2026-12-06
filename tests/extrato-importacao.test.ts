import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  AuthCasos,
  CartoesCasos,
  CategoriasCasos,
  ContasCasos,
  LancamentosCasos,
} from "../src/application";
import type { Ator, Clock } from "../src/application";
import { ExtratorExtratoAdapter } from "../src/adapters/infra/extrator-extrato";
import { ExtratorFaturaAdapter } from "../src/adapters/infra/extrator-fatura";
import { AuthGatewayPostgres } from "../src/adapters/persistence/auth-gateway";
import { Conexao } from "../src/adapters/persistence/conexao";
import {
  CartaoRepositorioPostgres,
  CategoriaRepositorioPostgres,
  ContaRepositorioPostgres,
  LancamentoRepositorioPostgres,
} from "../src/adapters/persistence/repositorios";
import { executarMigracao } from "../src/infrastructure/runner-migracao";
import { criarSchemaTeste } from "./helpers/pg-test";

const relogio: Clock = {
  agora: () => "2026-12-06T15:00:00.000Z",
  hoje: () => "2026-12-06",
};

describe("conciliação e data efetiva na importação de extrato", () => {
  let conexao: Conexao;
  let limpar: () => Promise<void>;
  let auth: AuthCasos;
  let contas: ContasCasos;
  let categorias: CategoriasCasos;
  let lancamentos: LancamentosCasos;
  let cartoes: CartoesCasos;
  let ator: Ator;

  beforeAll(async () => {
    const schema = await criarSchemaTeste("extrato_importacao");
    limpar = schema.limpar;
    await executarMigracao({
      databaseUrl: schema.databaseUrl,
      raizRepo: process.cwd(),
      log: () => undefined,
    });
    conexao = Conexao.abrir(schema.databaseUrl);

    const authGw = new AuthGatewayPostgres(conexao, relogio);
    const contaRepo = new ContaRepositorioPostgres(conexao);
    const catRepo = new CategoriaRepositorioPostgres(conexao);
    const lancRepo = new LancamentoRepositorioPostgres(conexao);
    const cartaoRepo = new CartaoRepositorioPostgres(conexao);

    auth = new AuthCasos(authGw);
    contas = new ContasCasos(
      contaRepo,
      relogio,
      undefined,
      new ExtratorExtratoAdapter(),
      catRepo,
    );
    categorias = new CategoriasCasos(catRepo, relogio);
    lancamentos = new LancamentosCasos(lancRepo, contaRepo, catRepo, relogio);
    cartoes = new CartoesCasos(cartaoRepo, contaRepo, catRepo, new ExtratorFaturaAdapter(), relogio);

    const sessao = await auth.primeiroAcesso({ usuario: "familia", senha: "senha-forte-123" });
    ator = await auth.verificarSessao(sessao.token);
  });

  afterAll(async () => {
    await conexao.fechar();
    await limpar();
  });

  it("grava pago_em na data da transação, detecta manuais e faturas, e concilia sem duplicar saldo", async () => {
    const conta = await contas.criar(ator, {
      nome: "Conta Corrente",
      tipo: "corrente",
      saldoInicialCents: 100_000, // R$ 1.000,00
    });
    const cats = await categorias.listar(ator, { page: 1, pageSize: 20 });
    const catId = cats.itens[0]!.id;

    // 1. Lançamento manual já pago em 2026-12-03 (descrição diferente do OFX, valor igual)
    const manualPago = await lancamentos.criar(ator, {
      contaId: conta.conta.id,
      contaDestinoId: null,
      categoriaId: catId,
      tipo: "saida",
      descricao: "Aluguel",
      valorCents: 380_000,
      data: "2026-12-04",
      jaPago: true,
    });

    // 2. Lançamento manual pendente que será efetivado na conciliação
    const manualPendente = await lancamentos.criar(ator, {
      contaId: conta.conta.id,
      contaDestinoId: null,
      categoriaId: catId,
      tipo: "entrada",
      descricao: "Salário",
      valorCents: 500_000,
      data: "2026-12-03",
      jaPago: false,
    });

    // 3. Fatura de cartão paga na mesma conta
    const cartao = await cartoes.criar(ator, {
      nome: "Uniclass Itaú",
      bandeira: "Mastercard",
      ultimosDigitos: "8141",
      limiteCents: 1_000_000,
      diaFechamento: 28,
      diaVencimento: 7,
      contaPagamentoId: conta.conta.id,
    });
    await cartoes.confirmarImportacao(ator, cartao.cartao.id, {
      arquivoHash: "hash-fatura-teste",
      arquivoNome: "fatura.csv",
      fonte: "csv",
      competencia: "2026-12",
      dataVencimento: "2026-12-07",
      itens: [
        {
          chaveDedup: "card-item-extrato-1",
          data: "2026-11-29",
          descricao: "Compra cartão",
          valorCents: 150_000,
          categoriaId: catId,
        },
      ],
    });
    await cartoes.pagarFatura(ator, cartao.cartao.id, "2026-12");

    // OFX contém:
    // - Aluguel (-3800.00 em 04/12) -> possivel_duplicata_manual
    // - Salário (+5000.00 em 03/12) -> possivel_duplicata_manual (pendente)
    // - Fatura (-1500.00 em 04/12) -> pagamento_fatura
    // - Padaria (-5.00 em 01/12) -> novo (deve ficar com dataEfetiva 2026-12-01, NÃO 2026-12-06!)
    const ofx = [
      "OFXHEADER:100",
      "<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKTRANLIST>",
      "<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261204100000[-03:EST]<TRNAMT>-3800.00<FITID>20261204001<MEMO>PIX TRANSF LUIS FE04 12</STMTTRN>",
      "<STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20261203100000[-03:EST]<TRNAMT>5000.00<FITID>20261203001<MEMO>REMUNERACAO SALARIO</STMTTRN>",
      "<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261204100000[-03:EST]<TRNAMT>-1500.00<FITID>20261204002<MEMO>FATURA PAGA Itau Uniclas</STMTTRN>",
      "<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261201100000[-03:EST]<TRNAMT>-5.00<FITID>20261201001<MEMO>PAY PADAR 01 12</STMTTRN>",
      "</BANKTRANLIST><LEDGERBAL><BALAMT>695.00<DTASOF>20261206100000[-03:EST]</LEDGERBAL></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>",
    ].join("\n");

    const previa = await contas.previaImportacaoExtrato(ator, conta.conta.id, {
      nome: "extrato.ofx",
      buffer: Buffer.from(ofx, "utf8"),
    });

    expect(previa.saldoExtratoCents).toBe(69_500);
    expect(previa.totalConciliaveis).toBe(2);
    expect(previa.totalFaturasCartao).toBe(1);

    const itemAluguel = previa.itens.find((i) => i.valorCents === 380_000)!;
    expect(itemAluguel.classificacao).toBe("possivel_duplicata_manual");
    expect(itemAluguel.matchExistente?.id).toBe(manualPago.id);

    const itemSalario = previa.itens.find((i) => i.valorCents === 500_000)!;
    expect(itemSalario.classificacao).toBe("possivel_duplicata_manual");
    expect(itemSalario.matchExistente?.id).toBe(manualPendente.id);
    expect(itemSalario.matchExistente?.status).toBe("pendente");

    const itemFatura = previa.itens.find((i) => i.valorCents === 150_000)!;
    expect(itemFatura.classificacao).toBe("pagamento_fatura");
    expect(itemFatura.matchFatura?.cartaoId).toBe(cartao.cartao.id);

    const itemPadaria = previa.itens.find((i) => i.valorCents === 500)!;
    expect(itemPadaria.classificacao).toBe("novo");

    // Confirma importando apenas o novo (Padaria) e conciliando os 2 manuais (sem importar a fatura)
    const resultado = await contas.confirmarImportacaoExtrato(ator, conta.conta.id, {
      arquivoHash: previa.arquivoHash,
      arquivoNome: previa.arquivoNome,
      fonte: previa.fonte,
      jaPago: true,
      itens: [
        {
          chaveDedup: itemAluguel.chaveDedup,
          data: itemAluguel.data,
          tipo: itemAluguel.tipo,
          descricao: itemAluguel.descricao,
          valorCents: itemAluguel.valorCents,
          categoriaId: catId,
          conciliarComId: itemAluguel.matchExistente!.id,
        },
        {
          chaveDedup: itemSalario.chaveDedup,
          data: itemSalario.data,
          tipo: itemSalario.tipo,
          descricao: itemSalario.descricao,
          valorCents: itemSalario.valorCents,
          categoriaId: catId,
          conciliarComId: itemSalario.matchExistente!.id,
        },
        {
          chaveDedup: itemPadaria.chaveDedup,
          data: itemPadaria.data,
          tipo: itemPadaria.tipo,
          descricao: itemPadaria.descricao,
          valorCents: itemPadaria.valorCents,
          categoriaId: catId,
        },
      ],
    });

    expect(resultado.importados).toBe(1);
    expect(resultado.conciliados).toBe(2);

    // Saldo final deve bater exatamente com LEDGERBAL (69.500 cents = R$ 695,00):
    // 100.000 (inicial) - 380.000 (aluguel) + 500.000 (salario) - 150.000 (fatura) - 500 (padaria) = 69.500
    const extrato = await contas.extrato(ator, {
      contaId: conta.conta.id,
      m: "2026-12",
      status: "todos",
    });
    expect(extrato.resumo.saldoFinalCents).toBe(69_500);

    // Padaria deve estar em 2026-12-01 (data da transação), não em 2026-12-06 (data do relógio)
    const movPadaria = extrato.movimentos.find((m) => m.descricao.includes("PAY PADAR"))!;
    expect(movPadaria.dataEfetiva).toBe("2026-12-01");

    // Reimportar o mesmo OFX agora marca os 3 itens conciliados/importados como duplicados
    const previa2 = await contas.previaImportacaoExtrato(ator, conta.conta.id, {
      nome: "extrato.ofx",
      buffer: Buffer.from(ofx, "utf8"),
    });
    expect(previa2.totalDuplicados).toBe(3);
  });
});
