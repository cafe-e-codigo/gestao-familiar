/**
 * ExtratorExtratoAdapter — parser de extratos bancários (.ofx, .csv, .xlsx)
 * com normalização de datas, valores assinados e chave_dedup determinística.
 */
import { createHash } from "node:crypto";
import ExcelJS from "exceljs";
import { RegraDeNegocioError } from "../../application/index.js";
import type {
  ExtratorExtrato,
  ItemExtraidoExtrato,
  ResultadoExtracaoExtrato,
} from "../../application/index.js";

function detectarFonte(nome: string, buffer: Buffer): "ofx" | "csv" | "xlsx" {
  const lower = nome.toLowerCase();
  if (lower.endsWith(".ofx") || lower.endsWith(".qfx")) return "ofx";
  if (buffer.subarray(0, 2).toString("ascii") === "PK" || lower.endsWith(".xlsx")) return "xlsx";
  const inicio = buffer.subarray(0, 512).toString("utf8").toUpperCase();
  if (inicio.includes("OFXHEADER:") || inicio.includes("<OFX>")) return "ofx";
  const possuiNulo = buffer.subarray(0, 512).includes(0);
  if (lower.endsWith(".csv") && !possuiNulo) return "csv";
  throw new RegraDeNegocioError("Formato inválido — envie um extrato .ofx, .csv ou .xlsx");
}

function normalizarData(raw: string): string | null {
  const texto = raw.trim();
  if (!texto) return null;

  // YYYYMMDD... (OFX)
  const ofxMatch = /^(\d{4})(\d{2})(\d{2})/.exec(texto);
  if (ofxMatch) {
    return `${ofxMatch[1]}-${ofxMatch[2]}-${ofxMatch[3]}`;
  }

  // YYYY-MM-DD
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(texto);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const brMatch = /^(\d{2})[/-](\d{2})[/-](\d{4})$/.exec(texto);
  if (brMatch) {
    return `${brMatch[3]}-${brMatch[2]}-${brMatch[1]}`;
  }

  return null;
}

function parseValorAssinadoCents(raw: string | number, permitirZero = false): number | null {
  if (typeof raw === "number") {
    if (!Number.isFinite(raw) || (!permitirZero && raw === 0)) return null;
    return Math.round(raw * 100);
  }
  let s = raw.trim().replace(/R\$/gi, "").replace(/\s+/g, "");
  if (!s) return null;

  const negativo = s.startsWith("-") || s.startsWith("(") || s.endsWith("-");
  s = s.replace(/[()-]/g, "");

  if (s.includes(",") && s.includes(".")) {
    if (s.lastIndexOf(",") > s.lastIndexOf(".")) {
      s = s.replace(/\./g, "").replace(",", ".");
    } else {
      s = s.replace(/,/g, "");
    }
  } else if (s.includes(",")) {
    s = s.replace(",", ".");
  }

  const num = Number(s);
  if (!Number.isFinite(num) || (!permitirZero && num === 0)) return null;
  const cents = Math.round(Math.abs(num) * 100);
  if (cents === 0) return permitirZero ? 0 : null;
  return negativo ? -cents : cents;
}

function normalizarDescricaoDedup(descricao: string): string {
  return descricao.trim().toLowerCase().replace(/\s+/g, " ");
}

function ehLinhaSaldoInformativo(descricao: string): boolean {
  const norm = descricao
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();

  if (norm === "SALDO") return true;
  if (/^S A L D O\b/.test(norm)) return true;
  return /^SALDO (ANTERIOR|TOTAL|DISPONIVEL|DO DIA|FINAL|ATUAL|PARCIAL|BLOQUEADO|EM CONTA|CONSOLIDADO|APLICACAO|APLICACOES)\b/.test(
    norm,
  );
}

function ehFitIdSequencialPorData(fitId: string, data: string): boolean {
  const limpo = fitId.trim();
  const dataCompacta = data.replace(/-/g, "");
  return limpo.startsWith(dataCompacta) && /^\d{9,12}$/.test(limpo);
}

function criarChaveDedup(
  data: string,
  tipo: "entrada" | "saida",
  valorCents: number,
  descricao: string,
  fitId?: string,
  ocorrencia = 1,
): string {
  const fitLimpo = fitId?.trim();
  if (fitLimpo && !ehFitIdSequencialPorData(fitLimpo, data)) {
    const base = `ofx:${fitLimpo}:${data}:${valorCents}`;
    return createHash("sha256").update(base).digest("hex").slice(0, 32);
  }

  const descNorm = normalizarDescricaoDedup(descricao);
  const sufixo = ocorrencia > 1 ? `:${ocorrencia}` : "";
  const base = `ext:${data}:${tipo}:${valorCents}:${descNorm}${sufixo}`;
  return createHash("sha256").update(base).digest("hex").slice(0, 32);
}

function decodificarOfx(buffer: Buffer): string {
  const utf8 = buffer.toString("utf8");
  if (utf8.includes("\uFFFD")) {
    return buffer.toString("latin1");
  }
  return utf8;
}

function extrairTagOfx(bloco: string, tag: string): string {
  const regex = new RegExp(`<${tag}>([^<\\r\\n]+)`, "i");
  const m = regex.exec(bloco);
  return m?.[1]?.trim() ?? "";
}

function decodificarEntidades(texto: string): string {
  return texto
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .trim();
}

function extrairSaldoOfx(conteudo: string): number | null {
  const match = /<LEDGERBAL>[\s\S]*?(?:<\/LEDGERBAL>|<\/STMTRS>|$)/i.exec(conteudo);
  if (!match) return null;
  const balamt = extrairTagOfx(match[0], "BALAMT");
  if (!balamt) return null;
  return parseValorAssinadoCents(balamt, true);
}

function extrairOfx(buffer: Buffer): {
  itens: ItemExtraidoExtrato[];
  saldoExtratoCents: number | null;
} {
  const conteudo = decodificarOfx(buffer);
  const blocos = conteudo.match(/<STMTTRN>[\s\S]*?(?:<\/STMTTRN>|(?=<STMTTRN>|<\/BANKTRANLIST>))/gi) ?? [];
  const itens: ItemExtraidoExtrato[] = [];
  const ocorrencias = new Map<string, number>();

  for (const bloco of blocos) {
    const dtRaw = extrairTagOfx(bloco, "DTPOSTED");
    const amtRaw = extrairTagOfx(bloco, "TRNAMT");
    const trnType = extrairTagOfx(bloco, "TRNTYPE").toUpperCase();
    const fitId = extrairTagOfx(bloco, "FITID");
    const memo = decodificarEntidades(
      extrairTagOfx(bloco, "MEMO") || extrairTagOfx(bloco, "NAME") || "Movimentação bancária",
    );

    const data = normalizarData(dtRaw);
    const assinado = parseValorAssinadoCents(amtRaw);
    if (!data || assinado === null) continue;

    const ehEntrada = assinado > 0 || (assinado === 0 && trnType === "CREDIT");
    const tipo: "entrada" | "saida" = ehEntrada ? "entrada" : "saida";
    const valorCents = Math.abs(assinado);
    const descricao = memo.slice(0, 120) || "Movimentação bancária";

    if (ehLinhaSaldoInformativo(descricao)) continue;

    const chaveOcorrencia = `${data}|${tipo}|${valorCents}|${normalizarDescricaoDedup(descricao)}`;
    const ocorrencia = (ocorrencias.get(chaveOcorrencia) ?? 0) + 1;
    ocorrencias.set(chaveOcorrencia, ocorrencia);

    itens.push({
      chaveDedup: criarChaveDedup(data, tipo, valorCents, descricao, fitId, ocorrencia),
      data,
      tipo,
      descricao,
      valorCents,
    });
  }

  return {
    itens,
    saldoExtratoCents: extrairSaldoOfx(conteudo),
  };
}

function parseLinhaCsv(linha: string, separador: string): string[] {
  const celulas: string[] = [];
  let atual = "";
  let emAspas = false;

  for (let i = 0; i < linha.length; i++) {
    const ch = linha[i]!;
    if (ch === '"') {
      if (emAspas && linha[i + 1] === '"') {
        atual += '"';
        i++;
      } else {
        emAspas = !emAspas;
      }
    } else if (ch === separador && !emAspas) {
      celulas.push(atual.trim());
      atual = "";
    } else {
      atual += ch;
    }
  }
  celulas.push(atual.trim());
  return celulas;
}

function extrairMatrizTabular(matriz: Array<Array<string | number>>): ItemExtraidoExtrato[] {
  if (matriz.length < 2) return [];

  let idxHeader = -1;
  let colData = -1;
  let colDesc = -1;
  let colValor = -1;
  let colTipo = -1;

  for (let r = 0; r < Math.min(matriz.length, 15); r++) {
    const row = matriz[r]!.map((c) => String(c ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""));
    const d = row.findIndex((c) => c === "data" || c.startsWith("data "));
    const desc = row.findIndex((c) => c.includes("descri") || c.includes("histor") || c.includes("memo"));
    const val = row.findIndex((c) => c === "valor" || c.includes("valor"));
    if (d !== -1 && desc !== -1 && val !== -1) {
      idxHeader = r;
      colData = d;
      colDesc = desc;
      colValor = val;
      colTipo = row.findIndex((c) => c === "tipo" || c.includes("natureza"));
      break;
    }
  }

  if (idxHeader === -1) {
    idxHeader = 0;
    colData = 0;
    colDesc = 1;
    colValor = matriz[0]!.length > 2 ? matriz[0]!.length - 1 : 2;
  }

  const itens: ItemExtraidoExtrato[] = [];
  const ocorrencias = new Map<string, number>();
  for (let r = idxHeader + 1; r < matriz.length; r++) {
    const row = matriz[r]!;
    const rawData = row[colData];
    const data = normalizarData(String(rawData ?? ""));
    const descricao = String(row[colDesc] ?? "").trim().slice(0, 120);
    const assinado = parseValorAssinadoCents(row[colValor] ?? "");
    if (!data || !descricao || assinado === null) continue;
    if (ehLinhaSaldoInformativo(descricao)) continue;

    let tipo: "entrada" | "saida" = assinado >= 0 ? "entrada" : "saida";
    if (colTipo !== -1 && assinado > 0) {
      const t = String(row[colTipo] ?? "").toLowerCase();
      if (t.includes("sa") || t.includes("deb")) tipo = "saida";
    }
    const valorCents = Math.abs(assinado);

    const chaveOcorrencia = `${data}|${tipo}|${valorCents}|${normalizarDescricaoDedup(descricao)}`;
    const ocorrencia = (ocorrencias.get(chaveOcorrencia) ?? 0) + 1;
    ocorrencias.set(chaveOcorrencia, ocorrencia);

    itens.push({
      chaveDedup: criarChaveDedup(data, tipo, valorCents, descricao, undefined, ocorrencia),
      data,
      tipo,
      descricao,
      valorCents,
    });
  }

  return itens;
}

function extrairCsv(buffer: Buffer): ItemExtraidoExtrato[] {
  const texto = buffer.toString("utf8").replace(/^\uFEFF/, "");
  const linhas = texto.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (linhas.length < 2) return [];

  const primeira = linhas[0]!;
  const separador = (primeira.match(/;/g)?.length ?? 0) >= (primeira.match(/,/g)?.length ?? 0) ? ";" : ",";
  const matriz = linhas.map((l) => parseLinhaCsv(l, separador));
  return extrairMatrizTabular(matriz);
}

async function extrairXlsx(buffer: Buffer): Promise<ItemExtraidoExtrato[]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as unknown as ArrayBuffer);
  const ws = wb.worksheets[0];
  if (!ws) return [];

  const matriz: Array<Array<string | number>> = [];
  ws.eachRow((row) => {
    const vals = row.values as Array<string | number | Date | null | undefined>;
    matriz.push(
      vals.slice(1).map((v) => {
        if (v instanceof Date) return v.toISOString().slice(0, 10);
        if (v === null || v === undefined) return "";
        return typeof v === "number" ? v : String(v);
      }),
    );
  });

  return extrairMatrizTabular(matriz);
}

export class ExtratorExtratoAdapter implements ExtratorExtrato {
  async extrair(entrada: {
    arquivoNome: string;
    buffer: Buffer;
  }): Promise<ResultadoExtracaoExtrato> {
    const fonte = detectarFonte(entrada.arquivoNome, entrada.buffer);
    const arquivoHash = createHash("sha256").update(entrada.buffer).digest("hex");

    let itens: ItemExtraidoExtrato[];
    let saldoExtratoCents: number | null = null;
    if (fonte === "ofx") {
      const res = extrairOfx(entrada.buffer);
      itens = res.itens;
      saldoExtratoCents = res.saldoExtratoCents;
    } else if (fonte === "csv") {
      itens = extrairCsv(entrada.buffer);
    } else {
      itens = await extrairXlsx(entrada.buffer);
    }

    if (itens.length === 0) {
      throw new RegraDeNegocioError(
        "Nenhum lançamento válido encontrado no extrato enviado.",
      );
    }

    return { arquivoHash, fonte, saldoExtratoCents, itens };
  }
}
