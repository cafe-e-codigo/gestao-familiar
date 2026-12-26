/**
 * ExportadorExtratoAdapter — gera arquivos de extrato nos formatos OFX 1.0.2,
 * Excel (.xlsx), CSV (UTF-8 BOM, separador `;`) e PDF (A4 via pdfkit).
 */
import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import type {
  ArquivoExportado,
  ExportadorExtrato,
  ExtratoContaResultado,
  FormatoExportacaoExtrato,
  MovimentoExtratoCalculado,
} from "../../application/index.js";

const ROTULOS_TIPO_CONTA: Record<string, string> = {
  corrente: "Conta corrente",
  poupanca: "Poupança",
  cartao: "Cartão",
  dinheiro: "Dinheiro físico",
};

const ACCTTYPE_OFX: Record<string, string> = {
  corrente: "CHECKING",
  poupanca: "SAVINGS",
  cartao: "CREDITLINE",
  dinheiro: "CASH",
};

const ROTULOS_STATUS_FILTRO: Record<string, string> = {
  todos: "Todos",
  pago: "Somente efetivados",
  pendente: "Somente pendentes",
};

function slugificar(texto: string): string {
  const limpo = texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return limpo || "conta";
}

function montarNomeArquivo(
  extrato: ExtratoContaResultado,
  extensao: FormatoExportacaoExtrato,
): string {
  const slugConta = slugificar(extrato.conta.conta.nome);
  const sufixoPeriodo =
    extrato.periodo.m ?? `${extrato.periodo.dataInicio}_a_${extrato.periodo.dataFim}`;
  return `extrato-${slugConta}-${sufixoPeriodo}.${extensao}`;
}

function formatarDataBR(iso: string): string {
  const [ano, mes, dia] = iso.split("-");
  if (!ano || !mes || !dia) return iso;
  return `${dia}/${mes}/${ano}`;
}

function formatarMoedaBR(centavos: number): string {
  return (centavos / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function formatarDecimalCsv(centavos: number): string {
  return (centavos / 100).toFixed(2).replace(".", ",");
}

function rotuloStatusMovimento(mov: MovimentoExtratoCalculado): string {
  if (mov.status === "pendente") return "Pendente";
  return mov.tipo === "entrada" ? "Recebido" : "Pago";
}

function rotuloTipoMovimento(mov: MovimentoExtratoCalculado): string {
  if (mov.tipo === "entrada") return "Entrada";
  if (mov.tipo === "saida") return "Saída";
  return "Transferência";
}

function escaparSgmlOfx(texto: string): string {
  return texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/[\r\n]+/g, " ")
    .trim();
}

function dataOfx(isoDate: string): string {
  return `${isoDate.replace(/-/g, "")}120000[-3:BRT]`;
}

function timestampOfx(isoDatetime: string): string {
  const d = new Date(isoDatetime);
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}` +
    `${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}[0:GMT]`
  );
}

function escaparCsv(valor: string): string {
  if (/[;"\r\n]/.test(valor)) {
    return `"${valor.replace(/"/g, '""')}"`;
  }
  return valor;
}

function gerarOfx(extrato: ExtratoContaResultado, geradoEmIso: string): Buffer {
  const conta = extrato.conta.conta;
  const acctType = ACCTTYPE_OFX[conta.tipo] ?? "CHECKING";
  const dtServer = timestampOfx(geradoEmIso);
  const dtStart = dataOfx(extrato.periodo.dataInicio);
  const dtEnd = dataOfx(extrato.periodo.dataFim);

  const transacoes = extrato.movimentos
    .map((mov) => {
      const trnType = mov.valorAssinadoCents >= 0 ? "CREDIT" : "DEBIT";
      const trnAmt = (mov.valorAssinadoCents / 100).toFixed(2);
      const dtPosted = dataOfx(mov.dataEfetiva);
      const fitId = `OF-${conta.id}-${mov.id}-${mov.dataEfetiva.replace(/-/g, "")}`;
      const memoBase = mov.contaContraparteNome
        ? `${mov.descricao} (${mov.contaContraparteNome})`
        : `${mov.descricao} [${mov.categoriaNome}]`;
      return [
        "<STMTTRN>",
        `<TRNTYPE>${trnType}`,
        `<DTPOSTED>${dtPosted}`,
        `<TRNAMT>${trnAmt}`,
        `<FITID>${fitId}`,
        `<MEMO>${escaparSgmlOfx(memoBase)}`,
        "</STMTTRN>",
      ].join("\n");
    })
    .join("\n");

  const balAmt = (extrato.resumo.saldoFinalCents / 100).toFixed(2);

  const corpo = [
    "OFXHEADER:100",
    "DATA:OFXSGML",
    "VERSION:102",
    "SECURITY:NONE",
    "ENCODING:UTF-8",
    "CHARSET:NONE",
    "COMPRESSION:NONE",
    "OLDFILEUID:NONE",
    "NEWFILEUID:NONE",
    "",
    "<OFX>",
    "<SIGNONMSGSRSV1>",
    "<SONRS>",
    "<STATUS>",
    "<CODE>0",
    "<SEVERITY>INFO",
    "</STATUS>",
    `<DTSERVER>${dtServer}`,
    "<LANGUAGE>POR",
    "</SONRS>",
    "</SIGNONMSGSRSV1>",
    "<BANKMSGSRSV1>",
    "<STMTTRNRS>",
    "<TRNUID>1",
    "<STATUS>",
    "<CODE>0",
    "<SEVERITY>INFO",
    "</STATUS>",
    "<STMTRS>",
    "<CURDEF>BRL",
    "<BANKACCTFROM>",
    "<BANKID>0000",
    `<ACCTID>${conta.id}`,
    `<ACCTTYPE>${acctType}`,
    "</BANKACCTFROM>",
    "<BANKTRANLIST>",
    `<DTSTART>${dtStart}`,
    `<DTEND>${dtEnd}`,
    ...(transacoes ? [transacoes] : []),
    "</BANKTRANLIST>",
    "<LEDGERBAL>",
    `<BALAMT>${balAmt}`,
    `<DTASOF>${dtEnd}`,
    "</LEDGERBAL>",
    "</STMTRS>",
    "</STMTTRNRS>",
    "</BANKMSGSRSV1>",
    "</OFX>",
    "",
  ].join("\n");

  return Buffer.from(corpo, "utf8");
}

function gerarCsv(extrato: ExtratoContaResultado): Buffer {
  const cabecalho = [
    "Data",
    "Vencimento",
    "Descricao",
    "Categoria",
    "Tipo",
    "Status",
    "Valor",
    "SaldoAcumulado",
  ].join(";");

  const linhas = extrato.movimentos.map((mov) =>
    [
      formatarDataBR(mov.dataEfetiva),
      mov.dataVencimento ? formatarDataBR(mov.dataVencimento) : "",
      escaparCsv(mov.descricao),
      escaparCsv(mov.categoriaNome),
      rotuloTipoMovimento(mov),
      rotuloStatusMovimento(mov),
      formatarDecimalCsv(mov.valorAssinadoCents),
      formatarDecimalCsv(mov.saldoAposCents),
    ].join(";"),
  );

  const conteudo = `\uFEFF${[cabecalho, ...linhas].join("\r\n")}\r\n`;
  return Buffer.from(conteudo, "utf8");
}

async function gerarXlsx(
  extrato: ExtratoContaResultado,
  geradoEmIso: string,
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Orçamento Familiar";
  wb.created = new Date(geradoEmIso);

  const ws = wb.addWorksheet("Extrato");
  const formatoMoeda = 'R$ #,##0.00;[Red]-R$ #,##0.00';

  ws.addRow(["Extrato de Conta", extrato.conta.conta.nome]);
  ws.addRow(["Tipo de Conta", ROTULOS_TIPO_CONTA[extrato.conta.conta.tipo] ?? extrato.conta.conta.tipo]);
  ws.addRow([
    "Período",
    `${formatarDataBR(extrato.periodo.dataInicio)} a ${formatarDataBR(extrato.periodo.dataFim)}`,
  ]);
  ws.addRow(["Filtro de Status", ROTULOS_STATUS_FILTRO[extrato.filtros.status] ?? extrato.filtros.status]);
  ws.addRow([]);

  const resumoRows: Array<[string, number]> = [
    ["Saldo Anterior", extrato.resumo.saldoAnteriorCents],
    ["Entradas no Período", extrato.resumo.totalEntradasCents],
    ["Saídas no Período", extrato.resumo.totalSaidasCents],
    ["Resultado do Período", extrato.resumo.resultadoPeriodoCents],
    ["Saldo Final", extrato.resumo.saldoFinalCents],
  ];

  for (const [rotulo, valorCents] of resumoRows) {
    const row = ws.addRow([rotulo, valorCents / 100]);
    row.getCell(1).font = { bold: true };
    row.getCell(2).numFmt = formatoMoeda;
    row.getCell(2).font = { bold: rotulo === "Saldo Final" };
  }

  ws.addRow([]);
  const headerRow = ws.addRow([
    "Data",
    "Vencimento",
    "Descrição",
    "Categoria",
    "Tipo",
    "Status",
    "Valor",
    "Saldo Acumulado",
  ]);
  headerRow.eachCell((cell) => {
    cell.font = { bold: true };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFE4E4E7" },
    };
  });

  for (const mov of extrato.movimentos) {
    const row = ws.addRow([
      formatarDataBR(mov.dataEfetiva),
      mov.dataVencimento ? formatarDataBR(mov.dataVencimento) : "",
      mov.descricao,
      mov.categoriaNome,
      rotuloTipoMovimento(mov),
      rotuloStatusMovimento(mov),
      mov.valorAssinadoCents / 100,
      mov.saldoAposCents / 100,
    ]);
    row.getCell(7).numFmt = formatoMoeda;
    row.getCell(8).numFmt = formatoMoeda;
  }

  ws.columns = [
    { width: 13 },
    { width: 13 },
    { width: 38 },
    { width: 20 },
    { width: 14 },
    { width: 12 },
    { width: 16 },
    { width: 18 },
  ];

  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

function gerarPdf(
  extrato: ExtratoContaResultado,
  geradoEmIso: string,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 40, bufferPages: true });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const larguraUtil = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    const xInicio = doc.page.margins.left;

    // Cabeçalho
    doc.font("Helvetica-Bold").fontSize(16).fillColor("#18181b").text("Extrato de Conta", xInicio, 40);
    doc
      .font("Helvetica")
      .fontSize(10)
      .fillColor("#3f3f46")
      .text(
        `${extrato.conta.conta.nome} (${ROTULOS_TIPO_CONTA[extrato.conta.conta.tipo] ?? extrato.conta.conta.tipo})`,
        xInicio,
        62,
      )
      .text(
        `Período: ${formatarDataBR(extrato.periodo.dataInicio)} a ${formatarDataBR(extrato.periodo.dataFim)}  ·  Status: ${ROTULOS_STATUS_FILTRO[extrato.filtros.status] ?? extrato.filtros.status}`,
        xInicio,
        76,
      );

    // Caixas de resumo
    const yResumo = 98;
    const gap = 8;
    const boxW = (larguraUtil - gap * 3) / 4;
    const cards: Array<[string, number]> = [
      ["Saldo anterior", extrato.resumo.saldoAnteriorCents],
      ["Entradas", extrato.resumo.totalEntradasCents],
      ["Saídas", extrato.resumo.totalSaidasCents],
      ["Saldo final", extrato.resumo.saldoFinalCents],
    ];

    cards.forEach(([titulo, valor], idx) => {
      const bx = xInicio + idx * (boxW + gap);
      doc.roundedRect(bx, yResumo, boxW, 42, 4).fillAndStroke("#faf7f0", "#18181b");
      doc.font("Helvetica-Bold").fontSize(7.5).fillColor("#52525b").text(titulo.toUpperCase(), bx + 8, yResumo + 7, {
        width: boxW - 16,
      });
      doc.font("Helvetica-Bold").fontSize(10).fillColor("#18181b").text(formatarMoedaBR(valor), bx + 8, yResumo + 21, {
        width: boxW - 16,
      });
    });

    const desenharCabecalhoTabela = (y: number): number => {
      doc.rect(xInicio, y, larguraUtil, 20).fill("#18181b");
      doc.font("Helvetica-Bold").fontSize(8.5).fillColor("#ffffff");
      doc.text("Data", xInicio + 6, y + 6, { width: 56 });
      doc.text("Descrição / Categoria", xInicio + 66, y + 6, { width: 205 });
      doc.text("Status", xInicio + 275, y + 6, { width: 58 });
      doc.text("Valor", xInicio + 335, y + 6, { width: 85, align: "right" });
      doc.text("Saldo", xInicio + 425, y + 6, { width: 85, align: "right" });
      return y + 24;
    };

    let y = desenharCabecalhoTabela(154);

    if (extrato.movimentos.length === 0) {
      doc
        .font("Helvetica")
        .fontSize(10)
        .fillColor("#52525b")
        .text("Nenhuma movimentação encontrada para os filtros selecionados.", xInicio, y + 12);
    } else {
      for (const mov of extrato.movimentos) {
        if (y > doc.page.height - 70) {
          doc.addPage();
          y = desenharCabecalhoTabela(40);
        }

        const desc = mov.descricao.length > 42 ? `${mov.descricao.slice(0, 39)}...` : mov.descricao;
        const sub = `${mov.categoriaNome}${mov.contaContraparteNome ? ` · ${mov.contaContraparteNome}` : ""}`;

        doc.font("Helvetica").fontSize(8.5).fillColor("#18181b");
        doc.text(formatarDataBR(mov.dataEfetiva), xInicio + 6, y, { width: 56 });
        doc.font("Helvetica-Bold").text(desc, xInicio + 66, y, { width: 205 });
        doc.font("Helvetica").fontSize(7.5).fillColor("#52525b").text(sub, xInicio + 66, y + 10, { width: 205 });
        doc.fontSize(8.5).fillColor("#18181b").text(rotuloStatusMovimento(mov), xInicio + 275, y, { width: 58 });
        doc
          .fillColor(mov.valorAssinadoCents >= 0 ? "#047857" : "#be123c")
          .text(formatarMoedaBR(mov.valorAssinadoCents), xInicio + 335, y, { width: 85, align: "right" });
        doc
          .fillColor("#18181b")
          .text(formatarMoedaBR(mov.saldoAposCents), xInicio + 425, y, { width: 85, align: "right" });

        doc
          .moveTo(xInicio, y + 22)
          .lineTo(xInicio + larguraUtil, y + 22)
          .strokeColor("#e4e4e7")
          .lineWidth(0.5)
          .stroke();

        y += 26;
      }
    }

    const paginas = doc.bufferedPageRange();
    const geradoTexto = `Gerado em ${new Date(geradoEmIso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}`;
    for (let i = 0; i < paginas.count; i++) {
      doc.switchToPage(i);
      doc
        .font("Helvetica")
        .fontSize(8)
        .fillColor("#71717a")
        .text(
          `${geradoTexto}  ·  Página ${i + 1} de ${paginas.count}`,
          xInicio,
          doc.page.height - 32,
          { width: larguraUtil, align: "center" },
        );
    }

    doc.end();
  });
}

export class ExportadorExtratoAdapter implements ExportadorExtrato {
  async exportar(
    extrato: ExtratoContaResultado,
    formato: FormatoExportacaoExtrato,
    geradoEmIso: string,
  ): Promise<ArquivoExportado> {
    const nomeArquivo = montarNomeArquivo(extrato, formato);
    switch (formato) {
      case "ofx":
        return {
          buffer: gerarOfx(extrato, geradoEmIso),
          contentType: "application/x-ofx; charset=utf-8",
          nomeArquivo,
        };
      case "csv":
        return {
          buffer: gerarCsv(extrato),
          contentType: "text/csv; charset=utf-8",
          nomeArquivo,
        };
      case "xlsx":
        return {
          buffer: await gerarXlsx(extrato, geradoEmIso),
          contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          nomeArquivo,
        };
      case "pdf":
        return {
          buffer: await gerarPdf(extrato, geradoEmIso),
          contentType: "application/pdf",
          nomeArquivo,
        };
    }
  }
}
