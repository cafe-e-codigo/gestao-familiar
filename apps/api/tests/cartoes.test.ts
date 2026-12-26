/**
 * Testes do módulo de Cartões de Crédito + Importação de Faturas (.xlsx / .pdf).
 */
import ExcelJS from "exceljs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ExtratorFaturaAdapter } from "../src/adapters/infra/extrator-fatura.js";
import { Conexao } from "../src/adapters/persistence/conexao.js";
import {
  CartaoRepositorioPostgres,
  CategoriaRepositorioPostgres,
  ContaRepositorioPostgres,
  LancamentoRepositorioPostgres,
} from "../src/adapters/persistence/repositorios.js";
import { AuthGatewayPostgres as AuthGw } from "../src/adapters/persistence/auth-gateway.js";
import {
  AuthCasos,
  Cartao,
  CategoriasCasos,
  CartoesCasos,
  ContasCasos,
  ConflitoDeEstadoError,
  LancamentosCasos,
  RegraDeNegocioError,
  RegistroDuplicadoError,
  RelatoriosCasos,
} from "../src/application/index.js";
import type { Ator, Clock } from "../src/application/index.js";
import { executarMigracao } from "../src/infrastructure/runner-migracao.js";
import { criarSchemaTeste } from "./helpers/pg-test.js";

const relogio: Clock = {
  agora: () => "2026-11-28T12:00:00.000Z",
  hoje: () => "2026-11-28",
};

describe("Cartao — invariantes de domínio", () => {
  it("valida dígitos, limite > 0 e dias 1..31", () => {
    expect(() =>
      Cartao.criar(
        {
          usuarioId: 1,
          contaPagamentoId: 1,
          nome: "Nubank",
          bandeira: "mastercard",
          ultimosDigitos: "123",
          limiteCents: 100000,
          diaFechamento: 5,
        },
        relogio.agora(),
      ),
    ).toThrow(RegraDeNegocioError);

    expect(() =>
      Cartao.criar(
        {
          usuarioId: 1,
          contaPagamentoId: 1,
          nome: "Nubank",
          bandeira: "mastercard",
          ultimosDigitos: "1234",
          limiteCents: 0,
          diaFechamento: 5,
        },
        relogio.agora(),
      ),
    ).toThrow(RegraDeNegocioError);
  });
});

describe("ExtratorFaturaAdapter (.xlsx e magic bytes)", () => {
  const extrator = new ExtratorFaturaAdapter();

  it("rejeita arquivo com magic bytes inválidos", async () => {
    await expect(
      extrator.extrair({
        cartaoId: 1,
        competencia: "2026-11",
        arquivoNome: "fatura.pdf",
        buffer: Buffer.from("nao-e-pdf"),
      }),
    ).rejects.toThrow(RegraDeNegocioError);
  });

  it("extrai linhas, parcelas e suporta remapeamento de colunas em XLSX", async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Fatura");
    ws.addRow(["Dia Compra", "Estabelecimento", "Quantia"]);
    ws.addRow(["10/11/2026", "Supermercado Central", "250,40"]);
    ws.addRow(["12/11/2026", "Loja Eletrônicos 03/10", 199.9]);
    const buf = Buffer.from(await wb.xlsx.writeBuffer());

    const res = await extrator.extrair({
      cartaoId: 1,
      competencia: "2026-11",
      arquivoNome: "fatura.xlsx",
      buffer: buf,
    });

    expect(res.fonte).toBe("xlsx");
    expect(res.colunasDisponiveis).toEqual(["Dia Compra", "Estabelecimento", "Quantia"]);
    expect(res.itens).toHaveLength(2);
    expect(res.itens[0].valorCents).toBe(25040);
    expect(res.itens[1].valorCents).toBe(19990);
    expect(res.itens[1].parcelaAtual).toBe(3);
    expect(res.itens[1].parcelaTotal).toBe(10);
  });

  it("detecta cabeçalho real em planilha bancária com metadados e coluna Parcelamento", async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Fatura 12-26");
    ws.getRow(3).values = [undefined, "Nome", "Titular Teste"];
    ws.getRow(4).values = [undefined, "Agência", "0349"];
    ws.getRow(9).values = [undefined, "Cartão", "Cartão", "Valor", "Vencimento"];
    ws.getRow(10).values = [undefined, "Itau", "Itau", 4279.03, new Date("2026-12-07T00:00:00.000Z")];
    ws.getRow(14).values = [
      undefined,
      "Data",
      "Lançamento",
      "Parcelamento",
      "Valor",
      "Tipo do cartão",
      "Número do cartão",
    ];
    ws.getRow(15).values = [undefined, new Date("2026-11-02T00:00:00.000Z"), "Pagamento Com Saldo", null, -2615.4, "Físico", "****8141"];
    ws.getRow(16).values = [undefined, new Date("2026-11-19T00:00:00.000Z"), "Localizafast3ds", "Parcela 1 de 4", 224.73, "Virtual recorrente", "****6094"];
    ws.getRow(17).values = [undefined, new Date("2026-11-25T00:00:00.000Z"), "Racao Pet", null, 37, "Físico", "****8141"];

    const buf = Buffer.from(await wb.xlsx.writeBuffer());
    const res = await extrator.extrair({
      cartaoId: 1,
      competencia: "2026-11",
      arquivoNome: "fatura-itau.xlsx",
      buffer: buf,
    });

    expect(res.dataVencimentoDetectada).toBe("2026-12-07");
    expect(res.mapeamentoUsado).toEqual({
      colunaData: "Data",
      colunaDescricao: "Lançamento",
      colunaValor: "Valor",
      colunaParcela: "Parcelamento",
      colunaTipoCartao: "Tipo do cartão",
      colunaNumCartao: "Número do cartão",
    });

    const semTipo = await extrator.extrair({
      cartaoId: 1,
      competencia: "2026-11",
      arquivoNome: "fatura-itau.xlsx",
      buffer: buf,
      mapeamento: { colunaTipoCartao: "__nenhuma__" },
    });
    expect(semTipo.mapeamentoUsado?.colunaTipoCartao).toBeNull();
    expect(semTipo.itens[0].cartaoTipo).toBeNull();
    expect(res.itens).toHaveLength(2);
    expect(res.itens[0]).toMatchObject({
      data: "2026-11-19",
      descricao: "Localizafast3ds",
      valorCents: 22473,
      parcelaAtual: 1,
      parcelaTotal: 4,
      cartaoTipo: "Virtual recorrente",
      cartaoFinal: "6094",
    });
    expect(res.itens[1]).toMatchObject({
      data: "2026-11-25",
      descricao: "Racao Pet",
      valorCents: 3700,
      parcelaAtual: null,
      parcelaTotal: null,
      cartaoTipo: "Físico",
      cartaoFinal: "8141",
    });
  });

  it("gera chaveDedup distinta por parcela e independente da ordem das linhas", async () => {
    const montarPlanilha = async (invertida: boolean): Promise<Buffer> => {
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet("Fatura");
      ws.addRow(["Data", "Lançamento", "Parcelamento", "Valor"]);
      const p1 = ["10/11/2026", "Compra Parcelada", "Parcela 1 de 4", "100,00"];
      const p2 = ["10/11/2026", "Compra Parcelada", "Parcela 2 de 4", "100,00"];
      ws.addRow(invertida ? p2 : p1);
      ws.addRow(invertida ? p1 : p2);
      return Buffer.from(await wb.xlsx.writeBuffer());
    };

    const resA = await extrator.extrair({
      cartaoId: 1,
      competencia: "2026-11",
      arquivoNome: "a.xlsx",
      buffer: await montarPlanilha(false),
    });
    const resB = await extrator.extrair({
      cartaoId: 1,
      competencia: "2026-11",
      arquivoNome: "b.xlsx",
      buffer: await montarPlanilha(true),
    });

    const p1A = resA.itens.find((i) => i.parcelaAtual === 1);
    const p2A = resA.itens.find((i) => i.parcelaAtual === 2);
    const p1B = resB.itens.find((i) => i.parcelaAtual === 1);
    const p2B = resB.itens.find((i) => i.parcelaAtual === 2);

    expect(p1A?.chaveDedup).toBeTruthy();
    expect(p2A?.chaveDedup).toBeTruthy();
    expect(p1A?.chaveDedup).not.toBe(p2A?.chaveDedup);
    expect(p1A?.chaveDedup).toBe(p1B?.chaveDedup);
    expect(p2A?.chaveDedup).toBe(p2B?.chaveDedup);
  });

  it("extrai CSV com separador ponto-e-vírgula, formato BR e metadados de vencimento", async () => {
    const csv = [
      "Vencimento;07/12/2026",
      "Data;Lançamento;Parcelamento;Valor;Tipo do cartão;Número do cartão",
      "19/11/2026;Compra Tenda Atacado;Parcela 2 de 5;1.234,56;Físico;****8141",
      "20/11/2026;Pagamento efetuado;;-500,00;Físico;****8141",
    ].join("\n");

    const res = await extrator.extrair({
      cartaoId: 1,
      competencia: "2026-11",
      arquivoNome: "fatura-tenda.csv",
      buffer: Buffer.from(csv, "utf-8"),
    });

    expect(res.fonte).toBe("csv");
    expect(res.dataVencimentoDetectada).toBe("2026-12-07");
    expect(res.itens).toHaveLength(1);
    expect(res.itens[0]).toMatchObject({
      data: "2026-11-19",
      descricao: "Compra Tenda Atacado",
      valorCents: 123456,
      parcelaAtual: 2,
      parcelaTotal: 5,
      cartaoTipo: "Físico",
      cartaoFinal: "8141",
    });
  });

  it("extrai CSV com vírgula, data ISO e campos entre aspas (padrão Nubank)", async () => {
    const csv = [
      "date,title,amount",
      '2026-11-18,"Mercado, Padaria e Café",224.73',
      '2026-11-20,"Streaming 03/12",49.90',
    ].join("\n");

    const res = await extrator.extrair({
      cartaoId: 1,
      competencia: "2026-11",
      arquivoNome: "nubank.csv",
      buffer: Buffer.from(csv, "utf-8"),
    });

    expect(res.fonte).toBe("csv");
    expect(res.itens).toHaveLength(2);
    expect(res.itens[0]).toMatchObject({
      data: "2026-11-18",
      descricao: "Mercado, Padaria e Café",
      valorCents: 22473,
    });
    expect(res.itens[1]).toMatchObject({
      data: "2026-11-20",
      parcelaAtual: 3,
      parcelaTotal: 12,
      valorCents: 4990,
    });
  });

  it("aceita valores com sufixo + e ignora sufixo - (padrão VoxCred / Tenda)", async () => {
    const csv = [
      "Data;Descrição;Valor",
      "22/10/2026;TENDA SJ CAMPOS;1.084,01+",
      "01/11/2026;PAGAMENTO EFETIVADO;1.616,68-",
    ].join("\n");

    const res = await extrator.extrair({
      cartaoId: 1,
      competencia: "2026-12",
      arquivoNome: "tenda.csv",
      buffer: Buffer.from(csv, "utf-8"),
    });

    expect(res.itens).toHaveLength(1);
    expect(res.itens[0]).toMatchObject({
      data: "2026-10-22",
      descricao: "TENDA SJ CAMPOS",
      valorCents: 108401,
    });
  });
});

describe("CartoesCasos — CRUD, importação idempotente e pagamento de fatura", () => {
  let limparSchema: () => Promise<void>;
  let conexao: Conexao;
  let contasCasos: ContasCasos;
  let categoriasCasos: CategoriasCasos;
  let cartoesCasos: CartoesCasos;
  let lancamentosCasos: LancamentosCasos;
  let relatoriosCasos: RelatoriosCasos;
  const ator: Ator = { usuarioId: 1 };
  let contaId = 0;

  beforeAll(async () => {
    const schema = await criarSchemaTeste("cartoes");
    limparSchema = schema.limpar;
    await executarMigracao({
      databaseUrl: schema.databaseUrl,
      log: () => {},
    });
    conexao = Conexao.abrir(schema.databaseUrl);

    const auth = new AuthCasos(new AuthGw(conexao, relogio), relogio);
    await auth.primeiroAcesso({ senha: "senha-forte-123" });

    const contaRepo = new ContaRepositorioPostgres(conexao);
    const catRepo = new CategoriaRepositorioPostgres(conexao);
    const cartaoRepo = new CartaoRepositorioPostgres(conexao);
    const lancRepo = new LancamentoRepositorioPostgres(conexao);
    contasCasos = new ContasCasos(contaRepo, relogio);
    categoriasCasos = new CategoriasCasos(catRepo, relogio);
    lancamentosCasos = new LancamentosCasos(lancRepo, contaRepo, catRepo, relogio);
    relatoriosCasos = new RelatoriosCasos(lancRepo, relogio);
    cartoesCasos = new CartoesCasos(
      cartaoRepo,
      contaRepo,
      catRepo,
      new ExtratorFaturaAdapter(),
      relogio,
    );

    const conta = await contasCasos.criar(ator, {
      nome: "Banco Principal",
      tipo: "corrente",
      saldoInicialCents: 100000,
    });
    contaId = conta.conta.id;
  });

  afterAll(async () => {
    await conexao.fechar();
    await limparSchema();
  });

  it("cria, atualiza, bloqueia nome duplicado, importa XLSX sem duplicar e paga/desfaz fatura", async () => {
    const c1 = await cartoesCasos.criar(ator, {
      nome: "Nubank",
      bandeira: "mastercard",
      ultimosDigitos: "4821",
      limiteCents: 500000,
      diaFechamento: 5,
      contaPagamentoId: contaId,
    });
    expect(c1.limiteDisponivelCents).toBe(500000);

    const c2 = await cartoesCasos.criar(ator, {
      nome: "Visa XP",
      bandeira: "visa",
      ultimosDigitos: "9910",
      limiteCents: 300000,
      diaFechamento: 10,
      contaPagamentoId: contaId,
    });
    await expect(
      cartoesCasos.atualizar(ator, {
        id: c2.cartao.id,
        nome: "Nubank",
        bandeira: "visa",
        ultimosDigitos: "9910",
        limiteCents: 300000,
        diaFechamento: 10,
        contaPagamentoId: contaId,
      }),
    ).rejects.toThrow(RegistroDuplicadoError);

    // Gera XLSX real para importação
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Fatura");
    ws.addRow(["Data", "Descrição", "Valor"]);
    ws.addRow(["05/11/2026", "Uber Viagem", "45,00"]);
    ws.addRow(["06/11/2026", "Supermercado 01/02", "155,00"]);
    const buf = Buffer.from(await wb.xlsx.writeBuffer());

    const previa = await cartoesCasos.previaImportacao(ator, c1.cartao.id, {
      competencia: "2026-11",
      arquivoNome: "nubank.xlsx",
      buffer: buf,
    });
    expect(previa.itens).toHaveLength(2);
    expect(previa.qtdDuplicados).toBe(0);

    const conf1 = await cartoesCasos.confirmarImportacao(ator, c1.cartao.id, {
      arquivoHash: previa.arquivoHash,
      arquivoNome: previa.arquivoNome,
      fonte: previa.fonte,
      competencia: previa.competencia,
      dataVencimento: "2026-11-12",
      itens: previa.itens.map((i) => ({
        chaveDedup: i.chaveDedup,
        data: i.data,
        descricao: i.descricao,
        valorCents: i.valorCents,
        categoriaId: i.categoriaSugeridaId ?? 1,
        parcelaAtual: i.parcelaAtual,
        parcelaTotal: i.parcelaTotal,
        cartaoTipo: i.cartaoTipo,
        cartaoFinal: i.cartaoFinal,
      })),
    });
    expect(conf1.linhasNovas).toBe(2);

    // Reimportação idempotente
    const previa2 = await cartoesCasos.previaImportacao(ator, c1.cartao.id, {
      competencia: "2026-11",
      arquivoNome: "nubank.xlsx",
      buffer: buf,
    });
    expect(previa2.qtdDuplicados).toBe(2);

    // Antes do pagamento: saldo disponível intacto, projetado e limite já refletem 200,00 (20000 cents)
    const contasAntes = await contasCasos.listar(ator, { page: 1, pageSize: 10 });
    expect(contasAntes.itens[0].saldoDisponivelCents).toBe(100000);
    expect(contasAntes.itens[0].saldoProjetadoCents).toBe(80000);

    const faturaAberta = await cartoesCasos.fatura(ator, c1.cartao.id, "2026-11");
    // Relógio de teste está em 2026-11-28 e c1 fecha dia 5 -> 2026-11-05 já passou!
    expect(faturaAberta.status).toBe("fechada");
    expect(faturaAberta.fechada).toBe(true);
    expect(faturaAberta.dataFechamento).toBe("2026-11-05");
    expect(faturaAberta.dataVencimento).toBe("2026-11-12");
    expect(faturaAberta.totalCents).toBe(20000);

    // Importação incremental: arquivo atualizado com as 2 antigas + 2 novas
    const wbAtualizado = new ExcelJS.Workbook();
    const wsAtualizado = wbAtualizado.addWorksheet("Fatura");
    wsAtualizado.addRow(["Data", "Descrição", "Valor"]);
    wsAtualizado.addRow(["05/11/2026", "Uber Viagem", "45,00"]);
    wsAtualizado.addRow(["06/11/2026", "Supermercado 01/02", "155,00"]);
    wsAtualizado.addRow(["20/11/2026", "Farmácia Nova", "80,00"]);
    wsAtualizado.addRow(["22/11/2026", "Padaria Central", "25,00"]);
    const bufAtualizado = Buffer.from(await wbAtualizado.xlsx.writeBuffer());

    const previaInc = await cartoesCasos.previaImportacao(ator, c1.cartao.id, {
      competencia: "2026-11",
      arquivoNome: "nubank-atualizada.xlsx",
      buffer: bufAtualizado,
    });
    expect(previaInc.itens).toHaveLength(4);
    expect(previaInc.qtdDuplicados).toBe(2);

    const confInc = await cartoesCasos.confirmarImportacao(ator, c1.cartao.id, {
      arquivoHash: previaInc.arquivoHash,
      arquivoNome: previaInc.arquivoNome,
      fonte: previaInc.fonte,
      competencia: previaInc.competencia,
      dataVencimento: "2026-11-12",
      itens: previaInc.itens
        .filter((i) => !i.duplicado)
        .map((i) => ({
          chaveDedup: i.chaveDedup,
          data: i.data,
          descricao: i.descricao,
          valorCents: i.valorCents,
          categoriaId: i.categoriaSugeridaId ?? 1,
          parcelaAtual: i.parcelaAtual,
          parcelaTotal: i.parcelaTotal,
          cartaoTipo: i.cartaoTipo,
          cartaoFinal: i.cartaoFinal,
        })),
    });
    expect(confInc.linhasNovas).toBe(2);

    const faturaAtualizada = await cartoesCasos.fatura(ator, c1.cartao.id, "2026-11");
    expect(faturaAtualizada.itens).toHaveLength(4);
    expect(faturaAtualizada.totalCents).toBe(30500);

    // Cartão sem diaVencimento no cadastro (vencimento vem da fatura importada)
    const cItau = await cartoesCasos.criar(ator, {
      nome: "Itaú Black",
      bandeira: "mastercard",
      ultimosDigitos: "8141",
      limiteCents: 1000000,
      diaFechamento: 25,
      contaPagamentoId: contaId,
    });

    // Compra antiga (parcela de 2026-02-12) dentro da fatura 2026-12 (venc. 2026-12-07):
    // com hoje = 2026-11-28, NÃO pode contar como atrasada!
    const wbItau = new ExcelJS.Workbook();
    const wsItau = wbItau.addWorksheet("Fatura");
    wsItau.addRow(["Data", "Descrição", "Valor"]);
    wsItau.addRow(["12/02/2026", "Parcela Antiga 10/10", "100,00"]);
    const previaItau = await cartoesCasos.previaImportacao(ator, cItau.cartao.id, {
      competencia: "2026-12",
      arquivoNome: "itau-dez.xlsx",
      buffer: Buffer.from(await wbItau.xlsx.writeBuffer()),
    });
    await cartoesCasos.confirmarImportacao(ator, cItau.cartao.id, {
      arquivoHash: previaItau.arquivoHash,
      arquivoNome: previaItau.arquivoNome,
      fonte: previaItau.fonte,
      competencia: "2026-12",
      dataVencimento: "2026-12-07",
      itens: previaItau.itens.map((i) => ({
        chaveDedup: i.chaveDedup,
        data: i.data,
        descricao: i.descricao,
        valorCents: i.valorCents,
        categoriaId: i.categoriaSugeridaId ?? 1,
        parcelaAtual: i.parcelaAtual,
        parcelaTotal: i.parcelaTotal,
        cartaoTipo: i.cartaoTipo,
        cartaoFinal: i.cartaoFinal,
      })),
    });

    const faturaItau = await cartoesCasos.fatura(ator, cItau.cartao.id, "2026-12");
    expect(faturaItau.dataFechamento).toBe("2026-11-25");
    expect(faturaItau.dataVencimento).toBe("2026-12-07");
    expect(faturaItau.fechada).toBe(true); // hoje = 2026-11-28 > 2026-11-25

    const listaComVigente = await cartoesCasos.listar(ator, { page: 1, pageSize: 10 });
    const itemItauLista = listaComVigente.itens.find((c) => c.cartao.id === cItau.cartao.id);
    expect(itemItauLista?.faturaAtualCents).toBe(10000);

    const resumoDez = await relatoriosCasos.resumo(ator, "2026-12");
    expect(resumoDez.saidasCents).toBe(10000);
    expect(resumoDez.porStatus.atrasadoCents).toBe(0);
    expect(resumoDez.porStatus.qtdAtrasado).toBe(0);

    // Em /lancamentos, por padrão os itens de cartão vêm agrupados em 1 linha de fatura
    const listaAgrupada = await lancamentosCasos.listar(ator, {
      page: 1,
      pageSize: 10,
      ordem: "data_desc",
    });
    expect(listaAgrupada.total).toBe(2);
    const linhaNubank = listaAgrupada.itens.find((i) => i.faturaAgrupada?.cartaoId === c1.cartao.id);
    expect(linhaNubank?.valorCents).toBe(30500);
    expect(linhaNubank?.status).toBe("pendente");
    expect(linhaNubank?.faturaAgrupada).toEqual({
      cartaoId: c1.cartao.id,
      cartaoNome: "Nubank",
      competencia: "2026-11",
      quantidadeItens: 4,
    });

    const listaDetalhada = await lancamentosCasos.listar(ator, {
      page: 1,
      pageSize: 10,
      ordem: "data_desc",
      incluirItensCartao: true,
    });
    expect(listaDetalhada.total).toBe(5);

    // Pagar fatura
    const faturaPaga = await cartoesCasos.pagarFatura(ator, c1.cartao.id, "2026-11");
    expect(faturaPaga.status).toBe("paga");
    expect(faturaPaga.pendenteCents).toBe(0);

    const listaAgrupadaPaga = await lancamentosCasos.listar(ator, {
      page: 1,
      pageSize: 10,
      ordem: "data_desc",
    });
    const linhaNubankPaga = listaAgrupadaPaga.itens.find(
      (i) => i.faturaAgrupada?.cartaoId === c1.cartao.id,
    );
    expect(linhaNubankPaga?.status).toBe("pago");

    const contasDepois = await contasCasos.listar(ator, { page: 1, pageSize: 10 });
    expect(contasDepois.itens[0].saldoDisponivelCents).toBe(69500);

    // Desfazer pagamento
    const faturaReaberta = await cartoesCasos.desfazerPagamentoFatura(ator, c1.cartao.id, "2026-11");
    expect(faturaReaberta.status).toBe("fechada");
    await expect(
      cartoesCasos.desfazerPagamentoFatura(ator, c1.cartao.id, "2026-11"),
    ).rejects.toThrow(ConflitoDeEstadoError);
  });

  it("reimportar mesma fatura em outra competência e com metadados novos atualiza sem duplicar", async () => {
    const cUpsert = await cartoesCasos.criar(ator, {
      nome: "Cartão Upsert",
      bandeira: "visa",
      ultimosDigitos: "5511",
      limiteCents: 200000,
      diaFechamento: 25,
      contaPagamentoId: contaId,
    });

    const wb1 = new ExcelJS.Workbook();
    const ws1 = wb1.addWorksheet("Fatura");
    ws1.addRow(["Data", "Descrição", "Valor"]);
    ws1.addRow(["10/11/2026", "Farmácia Central", "80,00"]);
    const buf1 = Buffer.from(await wb1.xlsx.writeBuffer());

    const previa1 = await cartoesCasos.previaImportacao(ator, cUpsert.cartao.id, {
      competencia: "2026-11",
      arquivoNome: "f1.xlsx",
      buffer: buf1,
    });
    expect(previa1.itens[0].duplicado).toBe(false);

    const catId = previa1.itens[0].categoriaSugeridaId!;
    const conf1 = await cartoesCasos.confirmarImportacao(ator, cUpsert.cartao.id, {
      arquivoHash: previa1.arquivoHash,
      arquivoNome: previa1.arquivoNome,
      fonte: previa1.fonte,
      competencia: "2026-11",
      dataVencimento: "2026-11-30",
      itens: previa1.itens.map((i) => ({
        chaveDedup: i.chaveDedup,
        data: i.data,
        descricao: i.descricao,
        valorCents: i.valorCents,
        categoriaId: catId,
        parcelaAtual: i.parcelaAtual,
        parcelaTotal: i.parcelaTotal,
        cartaoTipo: i.cartaoTipo,
        cartaoFinal: i.cartaoFinal,
      })),
    });
    expect(conf1.linhasNovas).toBe(1);

    // 2ª importação do mesmo item, agora com vencimento em 2026-12 + tipo/final do cartão
    const wb2 = new ExcelJS.Workbook();
    const ws2 = wb2.addWorksheet("Fatura");
    ws2.getRow(2).values = [undefined, "Vencimento"];
    ws2.getRow(3).values = [undefined, new Date("2026-12-07T00:00:00.000Z")];
    ws2.getRow(5).values = [undefined, "Data", "Lançamento", "Valor", "Tipo do cartão", "Número do cartão"];
    ws2.getRow(6).values = [undefined, new Date("2026-11-10T00:00:00.000Z"), "Farmácia Central", 80, "Físico", "****5511"];
    const buf2 = Buffer.from(await wb2.xlsx.writeBuffer());

    const previa2 = await cartoesCasos.previaImportacao(ator, cUpsert.cartao.id, {
      competencia: "2026-11",
      arquivoNome: "f2.xlsx",
      buffer: buf2,
    });
    expect(previa2.competencia).toBe("2026-12");
    expect(previa2.itens).toHaveLength(1);
    expect(previa2.itens[0].duplicado).toBe(true);
    expect(previa2.itens[0].atualizavel).toBe(true);

    const conf2 = await cartoesCasos.confirmarImportacao(ator, cUpsert.cartao.id, {
      arquivoHash: previa2.arquivoHash,
      arquivoNome: previa2.arquivoNome,
      fonte: previa2.fonte,
      competencia: previa2.competencia,
      dataVencimento: previa2.dataVencimentoDetectada!,
      itens: previa2.itens.map((i) => ({
        chaveDedup: i.chaveDedup,
        data: i.data,
        descricao: i.descricao,
        valorCents: i.valorCents,
        categoriaId: catId,
        parcelaAtual: i.parcelaAtual,
        parcelaTotal: i.parcelaTotal,
        cartaoTipo: i.cartaoTipo,
        cartaoFinal: i.cartaoFinal,
      })),
    });
    expect(conf2.linhasNovas).toBe(0);
    expect(conf2.linhasAtualizadas).toBe(1);

    const fatAntiga = await cartoesCasos.fatura(ator, cUpsert.cartao.id, "2026-11");
    expect(fatAntiga.itens).toHaveLength(0);

    const fatNova = await cartoesCasos.fatura(ator, cUpsert.cartao.id, "2026-12");
    expect(fatNova.itens).toHaveLength(1);
    expect(fatNova.itens[0].cartaoTipo).toBe("Físico");
    expect(fatNova.itens[0].cartaoFinal).toBe("5511");
  });

  it("aceita bandeira personalizada (Tenda Atacado) e concilia CSV com XLSX sem duplicar", async () => {
    const cTenda = await cartoesCasos.criar(ator, {
      nome: "Cartão Tenda",
      bandeira: "Tenda Atacado",
      ultimosDigitos: "3344",
      limiteCents: 150000,
      diaFechamento: 20,
      contaPagamentoId: contaId,
    });
    expect(cTenda.cartao.bandeira).toBe("Tenda Atacado");

    const csv = [
      "date,title,amount",
      "2026-11-19,LOCALIZAFAST3DS 01/04,224.73",
    ].join("\n");

    const previaCsv = await cartoesCasos.previaImportacao(ator, cTenda.cartao.id, {
      competencia: "2026-12",
      arquivoNome: "tenda.csv",
      buffer: Buffer.from(csv, "utf-8"),
    });
    const catId = previaCsv.itens[0].categoriaSugeridaId!;
    const confCsv = await cartoesCasos.confirmarImportacao(ator, cTenda.cartao.id, {
      arquivoHash: previaCsv.arquivoHash,
      arquivoNome: previaCsv.arquivoNome,
      fonte: previaCsv.fonte,
      competencia: "2026-12",
      dataVencimento: "2026-12-07",
      itens: previaCsv.itens.map((i) => ({
        chaveDedup: i.chaveDedup,
        data: i.data,
        descricao: i.descricao,
        valorCents: i.valorCents,
        categoriaId: catId,
        parcelaAtual: i.parcelaAtual,
        parcelaTotal: i.parcelaTotal,
        cartaoTipo: i.cartaoTipo,
        cartaoFinal: i.cartaoFinal,
      })),
    });
    expect(confCsv.linhasNovas).toBe(1);

    // Reimporta via XLSX com descrição limpa + coluna Parcelamento + Tipo/Final
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Fatura");
    ws.getRow(1).values = [undefined, "Vencimento", "07/12/2026"];
    ws.getRow(3).values = [
      undefined,
      "Data",
      "Lançamento",
      "Parcelamento",
      "Valor",
      "Tipo do cartão",
      "Número do cartão",
    ];
    ws.getRow(4).values = [
      undefined,
      new Date("2026-11-19T00:00:00.000Z"),
      "Localizafast3ds",
      "Parcela 1 de 4",
      224.73,
      "Virtual recorrente",
      "****3344",
    ];
    const bufXlsx = Buffer.from(await wb.xlsx.writeBuffer());

    const previaXlsx = await cartoesCasos.previaImportacao(ator, cTenda.cartao.id, {
      competencia: "2026-11",
      arquivoNome: "tenda.xlsx",
      buffer: bufXlsx,
    });
    expect(previaXlsx.itens[0].duplicado).toBe(true);
    expect(previaXlsx.itens[0].atualizavel).toBe(true);

    const confXlsx = await cartoesCasos.confirmarImportacao(ator, cTenda.cartao.id, {
      arquivoHash: previaXlsx.arquivoHash,
      arquivoNome: previaXlsx.arquivoNome,
      fonte: previaXlsx.fonte,
      competencia: previaXlsx.competencia,
      dataVencimento: previaXlsx.dataVencimentoDetectada!,
      itens: previaXlsx.itens.map((i) => ({
        chaveDedup: i.chaveDedup,
        data: i.data,
        descricao: i.descricao,
        valorCents: i.valorCents,
        categoriaId: catId,
        parcelaAtual: i.parcelaAtual,
        parcelaTotal: i.parcelaTotal,
        cartaoTipo: i.cartaoTipo,
        cartaoFinal: i.cartaoFinal,
      })),
    });
    expect(confXlsx.linhasNovas).toBe(0);
    expect(confXlsx.linhasAtualizadas).toBe(1);

    const faturaFinal = await cartoesCasos.fatura(ator, cTenda.cartao.id, "2026-12");
    expect(faturaFinal.itens).toHaveLength(1);
    expect(faturaFinal.itens[0].cartaoTipo).toBe("Virtual recorrente");

    const graficosDez = await relatoriosCasos.graficos(ator, "2026-12");
    expect(graficosDez.competencia).toBe("2026-12");
    expect(graficosDez.evolucaoMensal.map((p) => p.competencia)).toEqual([
      "2026-07",
      "2026-08",
      "2026-09",
      "2026-10",
      "2026-11",
      "2026-12",
    ]);
    expect(graficosDez.gastosPorCategoria.length).toBeGreaterThanOrEqual(1);
    const somaPct = graficosDez.gastosPorCategoria.reduce((s, c) => s + c.percentual, 0);
    expect(somaPct).toBeCloseTo(100, 0);

    expect(graficosDez.comprometimentoFuturo.map((m) => m.competencia)).toEqual([
      "2027-01",
      "2027-02",
      "2027-03",
      "2027-04",
      "2027-05",
      "2027-06",
    ]);
    // Parcela 1/4 de R$ 224,73 em 2026-12 projeta parcelas 2, 3 e 4 em 2027-01..2027-03
    expect(graficosDez.comprometimentoFuturo[0].parcelasCartaoCents).toBe(22473);
    expect(graficosDez.comprometimentoFuturo[0].qtdParcelas).toBe(1);
    expect(graficosDez.comprometimentoFuturo[2].parcelasCartaoCents).toBe(22473);
    expect(graficosDez.comprometimentoFuturo[3].parcelasCartaoCents).toBe(0);

    // Regressão: incluirItensCartao + competência usa data efetiva (fatura_vencimento/competência)
    const detalhadaDez = await lancamentosCasos.listar(ator, {
      page: 1,
      pageSize: 10,
      ordem: "data_desc",
      m: "2026-12",
      incluirItensCartao: true,
    });
    expect(detalhadaDez.itens.some((i) => i.descricao.toLowerCase().includes("localizafast3ds"))).toBe(true);

    // Regressão: trocar conta de pagamento do cartão sincroniza apenas itens em aberto
    const contaSec = await contasCasos.criar(ator, {
      nome: "Banco Secundário",
      tipo: "corrente",
      saldoInicialCents: 50000,
    });
    await cartoesCasos.atualizar(ator, {
      id: cTenda.cartao.id,
      nome: cTenda.cartao.nome,
      bandeira: cTenda.cartao.bandeira,
      ultimosDigitos: cTenda.cartao.ultimosDigitos,
      limiteCents: cTenda.cartao.limite.centavos,
      diaFechamento: cTenda.cartao.diaFechamento,
      contaPagamentoId: contaSec.conta.id,
    });
    const faturaPosEdicao = await cartoesCasos.fatura(ator, cTenda.cartao.id, "2026-12");
    expect(faturaPosEdicao.itens[0].conta.id).toBe(contaSec.conta.id);
  });

  it("avança para o próximo ciclo com R$ 0,00 após pagamento e prioriza próxima fatura em aberto", async () => {
    const contas = await contasCasos.listar(ator, { page: 1, pageSize: 10 });
    const contaId = contas.itens[0].conta.id;
    const cats = await categoriasCasos.listar(ator, { page: 1, pageSize: 10 });
    const catId = cats.itens[0].id;

    const cStatus = await cartoesCasos.criar(ator, {
      nome: "Cartão Status",
      bandeira: "visa",
      ultimosDigitos: "4321",
      limiteCents: 300000,
      diaFechamento: 27,
      contaPagamentoId: contaId,
    });

    await cartoesCasos.confirmarImportacao(ator, cStatus.cartao.id, {
      arquivoHash: "hash-status-1",
      arquivoNome: "f1.csv",
      fonte: "csv",
      competencia: "2026-11",
      dataVencimento: "2026-12-07",
      itens: [
        { chaveDedup: "st-1", data: "2026-11-10", descricao: "Compra Nov", valorCents: 20000, categoriaId: catId },
      ],
    });

    // 1. Pendente em 2026-11 -> mostra 2026-11 fechada (hoje = 2026-11-28 > 2026-11-27)
    let card = (await cartoesCasos.listar(ator, { page: 1, pageSize: 20 })).itens.find(
      (c) => c.cartao.id === cStatus.cartao.id,
    );
    expect(card?.faturaAtualCompetencia).toBe("2026-11");
    expect(card?.faturaAtualStatus).toBe("fechada");
    expect(card?.faturaAtualPendenteCents).toBe(20000);

    // 2. Paga 2026-11 sem 2026-12 importada -> avança para 2026-12 aberta com R$ 0,00
    await cartoesCasos.pagarFatura(ator, cStatus.cartao.id, "2026-11");
    card = (await cartoesCasos.listar(ator, { page: 1, pageSize: 20 })).itens.find(
      (c) => c.cartao.id === cStatus.cartao.id,
    );
    expect(card?.faturaAtualCompetencia).toBe("2026-12");
    expect(card?.faturaAtualStatus).toBe("aberta");
    expect(card?.faturaAtualCents).toBe(0);
    expect(card?.faturaAtualPendenteCents).toBe(0);

    // 3. Importa fatura parcial/aberta de 2026-12 -> mostra 2026-12 aberta com R$ 150,00
    await cartoesCasos.confirmarImportacao(ator, cStatus.cartao.id, {
      arquivoHash: "hash-status-2",
      arquivoNome: "f2.csv",
      fonte: "csv",
      competencia: "2026-12",
      dataVencimento: "2027-01-07",
      itens: [
        { chaveDedup: "st-2", data: "2026-11-28", descricao: "Compra Dez", valorCents: 15000, categoriaId: catId },
      ],
    });
    card = (await cartoesCasos.listar(ator, { page: 1, pageSize: 20 })).itens.find(
      (c) => c.cartao.id === cStatus.cartao.id,
    );
    expect(card?.faturaAtualCompetencia).toBe("2026-12");
    expect(card?.faturaAtualStatus).toBe("aberta");
    expect(card?.faturaAtualCents).toBe(15000);
    expect(card?.faturaAtualPendenteCents).toBe(15000);
  });
});
