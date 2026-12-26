import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { Conta, Dinheiro } from "../src/domain/index.js";
import type { ExtratoContaResultado } from "../src/application/index.js";
import { ExportadorExtratoAdapter } from "../src/adapters/infra/exportador-extrato.js";
import { ExtratorExtratoAdapter } from "../src/adapters/infra/extrator-extrato.js";

function montarExtratoExemplo(): ExtratoContaResultado {
  const conta = Conta.restaurar(
    7,
    1,
    "Itau Corrente",
    "corrente",
    Dinheiro.de(10000),
    "2026-11-01T00:00:00.000Z",
    "2026-11-01T00:00:00.000Z",
  );

  return {
    conta: {
      conta,
      saldoDisponivelCents: 31458,
      saldoProjetadoCents: 31458,
    },
    periodo: {
      modo: "mes",
      m: "2026-12",
      dataInicio: "2026-12-01",
      dataFim: "2026-12-31",
    },
    filtros: {
      status: "todos",
      tipo: null,
    },
    resumo: {
      saldoAnteriorCents: 10000,
      totalEntradasCents: 40000,
      totalSaidasCents: 18542,
      resultadoPeriodoCents: 21458,
      saldoFinalCents: 31458,
      quantidadeMovimentos: 2,
    },
    movimentos: [
      {
        id: 10,
        data: "2026-12-03",
        dataEfetiva: "2026-12-03",
        dataVencimento: "2026-12-03",
        tipo: "entrada",
        descricao: "Pix Samantha & Cia",
        categoriaNome: "Renda",
        status: "pago",
        pagoEm: "2026-12-03T12:00:00.000Z",
        valorCents: 40000,
        valorAssinadoCents: 40000,
        saldoAposCents: 50000,
        contaContraparteNome: null,
        recorrente: false,
        parcelaAtual: null,
        parcelaTotal: null,
      },
      {
        id: 11,
        data: "2026-12-05",
        dataEfetiva: "2026-12-05",
        dataVencimento: "2026-12-05",
        tipo: "saida",
        descricao: "EDP Eletricidade",
        categoriaNome: "Moradia",
        status: "pendente",
        pagoEm: null,
        valorCents: 18542,
        valorAssinadoCents: -18542,
        saldoAposCents: 31458,
        contaContraparteNome: null,
        recorrente: false,
        parcelaAtual: null,
        parcelaTotal: null,
      },
    ],
  };
}

describe("ExportadorExtratoAdapter", () => {
  const adaptador = new ExportadorExtratoAdapter();
  const extrato = montarExtratoExemplo();
  const geradoEm = "2026-12-03T04:00:00.000Z";

  it("gera OFX 1.0.2 SGML válido com transações e saldo final", async () => {
    const arquivo = await adaptador.exportar(extrato, "ofx", geradoEm);
    expect(arquivo.nomeArquivo).toBe("extrato-itau-corrente-2026-12.ofx");
    expect(arquivo.contentType).toContain("application/x-ofx");

    const texto = arquivo.buffer.toString("utf8");
    expect(texto).toContain("OFXHEADER:100");
    expect(texto).toContain("<CURDEF>BRL");
    expect(texto).toContain("<ACCTID>7");
    expect(texto).toContain("<ACCTTYPE>CHECKING");
    expect(texto).toContain("<TRNTYPE>CREDIT");
    expect(texto).toContain("<TRNAMT>400.00");
    expect(texto).toContain("<FITID>OF-7-10-20261203");
    expect(texto).toContain("<MEMO>Pix Samantha &amp; Cia [Renda]");
    expect(texto).toContain("<TRNTYPE>DEBIT");
    expect(texto).toContain("<TRNAMT>-185.42");
    expect(texto).toContain("<BALAMT>314.58");
  });

  it("gera CSV UTF-8 com BOM, separador ';' e valores formatados", async () => {
    const arquivo = await adaptador.exportar(extrato, "csv", geradoEm);
    expect(arquivo.nomeArquivo).toBe("extrato-itau-corrente-2026-12.csv");
    expect(arquivo.contentType).toContain("text/csv");

    const texto = arquivo.buffer.toString("utf8");
    expect(texto.startsWith("\uFEFF")).toBe(true);
    expect(texto).toContain("Data;Vencimento;Descricao;Categoria;Tipo;Status;Valor;SaldoAcumulado");
    expect(texto).toContain("03/12/2026;03/12/2026;Pix Samantha & Cia;Renda;Entrada;Recebido;400,00;500,00");
    expect(texto).toContain("05/12/2026;05/12/2026;EDP Eletricidade;Moradia;Saída;Pendente;-185,42;314,58");
  });

  it("gera XLSX legível pelo ExcelJS com resumo e movimentações", async () => {
    const arquivo = await adaptador.exportar(extrato, "xlsx", geradoEm);
    expect(arquivo.nomeArquivo).toBe("extrato-itau-corrente-2026-12.xlsx");

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(arquivo.buffer as unknown as ArrayBuffer);
    const ws = wb.getWorksheet("Extrato");
    expect(ws).toBeDefined();
    expect(ws!.getRow(1).getCell(2).value).toBe("Itau Corrente");
    expect(ws!.getRow(10).getCell(2).value).toBe(314.58);
  });

  it("gera PDF válido com cabeçalho %PDF-", async () => {
    const arquivo = await adaptador.exportar(extrato, "pdf", geradoEm);
    expect(arquivo.nomeArquivo).toBe("extrato-itau-corrente-2026-12.pdf");
    expect(arquivo.contentType).toBe("application/pdf");
    expect(arquivo.buffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    expect(arquivo.buffer.length).toBeGreaterThan(500);
  });
});

describe("ExtratorExtratoAdapter", () => {
  const extrator = new ExtratorExtratoAdapter();

  it("extrai lançamentos de OFX 1.0.2 SGML com FITID determinístico", async () => {
    const ofx = [
      "OFXHEADER:100",
      "DATA:OFXSGML",
      "<OFX>",
      "<BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKTRANLIST>",
      "<STMTTRN>",
      "<TRNTYPE>CREDIT",
      "<DTPOSTED>20261201120000[-3:BRT]",
      "<TRNAMT>400.00",
      "<FITID>TX-001",
      "<MEMO>Pix Samantha &amp; Cia",
      "</STMTTRN>",
      "<STMTTRN>",
      "<TRNTYPE>DEBIT",
      "<DTPOSTED>20261202120000[-3:BRT]",
      "<TRNAMT>-85.50",
      "<FITID>TX-002",
      "<MEMO>Mercado Central",
      "</STMTTRN>",
      "</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1>",
      "</OFX>",
    ].join("\n");

    const res = await extrator.extrair({
      arquivoNome: "extrato.ofx",
      buffer: Buffer.from(ofx, "utf8"),
    });
    expect(res.fonte).toBe("ofx");
    expect(res.itens).toHaveLength(2);
    expect(res.itens[0]).toMatchObject({
      data: "2026-12-01",
      tipo: "entrada",
      descricao: "Pix Samantha & Cia",
      valorCents: 40000,
    });
    expect(res.itens[1]).toMatchObject({
      data: "2026-12-02",
      tipo: "saida",
      descricao: "Mercado Central",
      valorCents: 8550,
    });
  });

  it("extrai lançamentos de CSV com ';' e formato brasileiro", async () => {
    const csv = [
      "\uFEFFData;Descricao;Valor",
      "01/12/2026;Salário;2500,00",
      "02/12/2026;Padaria;-18,90",
    ].join("\r\n");

    const res = await extrator.extrair({
      arquivoNome: "extrato.csv",
      buffer: Buffer.from(csv, "utf8"),
    });
    expect(res.fonte).toBe("csv");
    expect(res.itens).toHaveLength(2);
    expect(res.itens[0]!.tipo).toBe("entrada");
    expect(res.itens[0]!.valorCents).toBe(250000);
    expect(res.itens[1]!.tipo).toBe("saida");
    expect(res.itens[1]!.valorCents).toBe(1890);
  });

  it("extrai lançamentos de XLSX", async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Extrato");
    ws.addRow(["Data", "Descrição", "Valor"]);
    ws.addRow(["2026-12-01", "Freela", 1200.5]);
    ws.addRow(["2026-12-03", "Internet", -99.9]);
    const buf = Buffer.from(await wb.xlsx.writeBuffer());

    const res = await extrator.extrair({ arquivoNome: "extrato.xlsx", buffer: buf });
    expect(res.fonte).toBe("xlsx");
    expect(res.itens).toHaveLength(2);
    expect(res.itens[0]!.valorCents).toBe(120050);
    expect(res.itens[1]!.valorCents).toBe(9990);
    expect(res.saldoExtratoCents).toBeNull();
  });

  it("filtra linhas informativas de saldo no OFX do Itaú e extrai LEDGERBAL", async () => {
    const ofx = [
      "OFXHEADER:100",
      "DATA:OFXSGML",
      "<OFX>",
      "<BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKTRANLIST>",
      "<STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20261204100000[-03:EST]<TRNAMT>210.00<FITID>20261204001<MEMO>PIX RECEBIDO</STMTTRN>",
      "<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261202100000[-03:EST]<TRNAMT>-196.53<FITID>20261202001<MEMO>SALDO TOTAL DISPONÍVEL DIA</STMTTRN>",
      "<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261202100000[-03:EST]<TRNAMT>-169.00<FITID>20261202002<MEMO>TAR PLANO ADAPT</STMTTRN>",
      "<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261130100000[-03:EST]<TRNAMT>-24.54<FITID>20261130001<MEMO>SALDO ANTERIOR</STMTTRN>",
      "</BANKTRANLIST>",
      "<LEDGERBAL><BALAMT>13.47<DTASOF>20261204100000[-03:EST]</LEDGERBAL>",
      "</STMTRS></STMTTRNRS></BANKMSGSRSV1>",
      "</OFX>",
    ].join("\n");

    const res = await extrator.extrair({
      arquivoNome: "itau.ofx",
      buffer: Buffer.from(ofx, "utf8"),
    });
    expect(res.itens).toHaveLength(2);
    expect(res.itens.map((i) => i.descricao)).toEqual(["PIX RECEBIDO", "TAR PLANO ADAPT"]);
    expect(res.saldoExtratoCents).toBe(1347);
  });

  it("resiste à renumeração de FITID sequencial por data e diferencia ocorrências no mesmo dia", async () => {
    const ofx1 = [
      "<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKTRANLIST>",
      "<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261204100000<TRNAMT>-15.00<FITID>20261204001<MEMO>Cafe Padaria</STMTTRN>",
      "<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261204100000<TRNAMT>-15.00<FITID>20261204002<MEMO>Cafe Padaria</STMTTRN>",
      "</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>",
    ].join("\n");

    const ofx2 = [
      "<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKTRANLIST>",
      "<STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20261204100000<TRNAMT>100.00<FITID>20261204001<MEMO>Pix Recebido</STMTTRN>",
      "<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261204100000<TRNAMT>-15.00<FITID>20261204002<MEMO>Cafe Padaria</STMTTRN>",
      "<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261204100000<TRNAMT>-15.00<FITID>20261204003<MEMO>Cafe Padaria</STMTTRN>",
      "</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>",
    ].join("\n");

    const r1 = await extrator.extrair({ arquivoNome: "a.ofx", buffer: Buffer.from(ofx1, "utf8") });
    const r2 = await extrator.extrair({ arquivoNome: "b.ofx", buffer: Buffer.from(ofx2, "utf8") });

    expect(r1.itens[0]!.chaveDedup).not.toBe(r1.itens[1]!.chaveDedup);
    expect(r2.itens[1]!.chaveDedup).toBe(r1.itens[0]!.chaveDedup);
    expect(r2.itens[2]!.chaveDedup).toBe(r1.itens[1]!.chaveDedup);
  });

  it("retorna saldoExtratoCents igual a 0 quando LEDGERBAL/BALAMT é 0.00", async () => {
    const ofx = [
      "<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKTRANLIST>",
      "<STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20261204100000<TRNAMT>50.00<FITID>TX-1<MEMO>Deposito</STMTTRN>",
      "</BANKTRANLIST>",
      "<LEDGERBAL><BALAMT>0.00</LEDGERBAL>",
      "</STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>",
    ].join("\n");

    const res = await extrator.extrair({ arquivoNome: "zerado.ofx", buffer: Buffer.from(ofx, "utf8") });
    expect(res.saldoExtratoCents).toBe(0);
  });
});
