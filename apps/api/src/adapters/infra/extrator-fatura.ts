/**
 * ExtratorFaturaAdapter — parser em memória para faturas `.pdf` (pdfjs-dist)
 * e `.xlsx` (exceljs), com validação de magic bytes, suporte a PDF protegido
 * por senha, detecção/remapeamento de colunas Excel e chave de deduplicação
 * determinística.
 */
import { createHash } from "node:crypto";
import ExcelJS from "exceljs";
import { RegraDeNegocioError } from "../../application/index.js";
import type {
  ExtratorFatura,
  ItemExtraidoFatura,
  MapeamentoXlsx,
  ResultadoExtracaoFatura,
} from "../../application/index.js";

const LIMITE_BYTES = 10 * 1024 * 1024; // 10 MB

const REGEX_DATA = /(data|date|dt|dia|compra)/i;
const REGEX_DESCRICAO_ESPECIFICA =
  /(descri|estabelecimento|historico|histórico|titulo|título|title|merchant|lancamento|lançamento)/i;
const REGEX_DESCRICAO_FALLBACK =
  /(descri|estabelecimento|historico|histórico|titulo|título|title|merchant|lancamento|lançamento|nome)/i;
const REGEX_VALOR = /(valor|vlr|quantia|total|amount)/i;
const REGEX_PARCELA = /(parcela|parcelamento)/i;
const REGEX_TIPO_CARTAO = /(tipo.*cart[aã]o|modalidade)/i;
const REGEX_NUM_CARTAO = /(n[uú]mero.*cart[aã]o|final.*cart[aã]o)/i;

const MESES_PT: Record<string, string> = {
  jan: "01",
  fev: "02",
  mar: "03",
  abr: "04",
  mai: "05",
  jun: "06",
  jul: "07",
  ago: "08",
  set: "09",
  out: "10",
  nov: "11",
  dez: "12",
};

const sha256 = (conteudo: Buffer | string): string =>
  createHash("sha256").update(conteudo).digest("hex");

function detectarFonte(nome: string, buffer: Buffer): "pdf" | "xlsx" | "csv" {
  if (buffer.byteLength === 0) {
    throw new RegraDeNegocioError("Arquivo vazio");
  }
  if (buffer.byteLength > LIMITE_BYTES) {
    throw new RegraDeNegocioError("Arquivo excede o limite de 10 MB");
  }

  const assinaturaPdf = buffer.subarray(0, 5).toString("ascii") === "%PDF-";
  const assinaturaZip =
    buffer.byteLength >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    buffer[2] === 0x03 &&
    buffer[3] === 0x04;

  const lower = nome.toLowerCase();
  if (assinaturaPdf && lower.endsWith(".pdf")) return "pdf";
  if (assinaturaZip && lower.endsWith(".xlsx")) return "xlsx";
  if (assinaturaPdf) return "pdf";
  if (assinaturaZip) return "xlsx";

  const possuiNulo = buffer.includes(0x00);
  if (lower.endsWith(".csv") && !possuiNulo) return "csv";

  throw new RegraDeNegocioError("Formato inválido — envie uma fatura .pdf, .xlsx ou .csv");
}

function sanitizarTexto(valor: string): string {
  const limpo = valor.replace(/\s+/g, " ").trim();
  // Previne formula injection vinda de planilhas
  return /^[=+\-@]/.test(limpo) ? limpo.slice(1).trim() : limpo;
}

function extrairParcelas(descricao: string): {
  parcelaAtual: number | null;
  parcelaTotal: number | null;
} {
  const match = /\b(?:parcela\s*)?(\d{1,2})\s*(?:\/|de)\s*(\d{1,2})\b/i.exec(descricao);
  if (!match) return { parcelaAtual: null, parcelaTotal: null };
  const atual = Number(match[1]);
  const total = Number(match[2]);
  if (atual >= 1 && total >= atual && total <= 48) {
    return { parcelaAtual: atual, parcelaTotal: total };
  }
  return { parcelaAtual: null, parcelaTotal: null };
}

function parseDataBr(texto: string, competenciaPadrao: string): string | null {
  const limpo = texto.trim();
  const [anoStr, mesStr] = competenciaPadrao.split("-");
  const anoCompNum = Number(anoStr);
  const mesCompNum = Number(mesStr);

  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(limpo);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;

  const full = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(limpo);
  if (full) return `${full[3]}-${full[2]}-${full[1]}`;

  const short = /^(\d{2})\/(\d{2})$/.exec(limpo);
  if (short) {
    const mesItem = Number(short[2]);
    const anoEfetivo = mesItem > mesCompNum + 1 ? anoCompNum - 1 : anoCompNum;
    return `${String(anoEfetivo).padStart(4, "0")}-${short[2]}-${short[1]}`;
  }

  const porExtenso = /^(\d{1,2})\s+([a-zA-Z]{3})(?:\s+(\d{4}))?$/.exec(limpo);
  if (porExtenso) {
    const mes = MESES_PT[porExtenso[2].toLowerCase()];
    if (mes) {
      const dia = porExtenso[1].padStart(2, "0");
      const ano =
        porExtenso[3] ??
        String(Number(mes) > mesCompNum + 1 ? anoCompNum - 1 : anoCompNum).padStart(4, "0");
      return `${ano}-${mes}-${dia}`;
    }
  }
  return null;
}

function decodificarTextoCsv(buffer: Buffer): string {
  let texto: string;
  try {
    texto = new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    texto = new TextDecoder("windows-1252").decode(buffer);
  }
  return texto.replace(/^\uFEFF/, "");
}

function parseCsv(texto: string, separador: string): string[][] {
  const linhas: string[][] = [];
  let linhaAtual: string[] = [];
  let campoAtual = "";
  let emAspas = false;

  for (let i = 0; i < texto.length; i += 1) {
    const ch = texto[i]!;
    if (emAspas) {
      if (ch === '"') {
        if (texto[i + 1] === '"') {
          campoAtual += '"';
          i += 1;
        } else {
          emAspas = false;
        }
      } else {
        campoAtual += ch;
      }
      continue;
    }

    if (ch === '"') {
      emAspas = true;
    } else if (ch === separador) {
      linhaAtual.push(campoAtual);
      campoAtual = "";
    } else if (ch === "\r") {
      if (texto[i + 1] === "\n") i += 1;
      linhaAtual.push(campoAtual);
      linhas.push(linhaAtual);
      linhaAtual = [];
      campoAtual = "";
    } else if (ch === "\n") {
      linhaAtual.push(campoAtual);
      linhas.push(linhaAtual);
      linhaAtual = [];
      campoAtual = "";
    } else {
      campoAtual += ch;
    }
  }

  if (campoAtual.length > 0 || linhaAtual.length > 0) {
    linhaAtual.push(campoAtual);
    linhas.push(linhaAtual);
  }
  return linhas.filter((l) => l.some((c) => c.trim().length > 0));
}

function detectarSeparadorCsv(texto: string): string {
  const candidatos = [";", ",", "\t"];
  const amostra = texto
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .slice(0, 30);

  let melhor = ";";
  let melhorScore = -1;
  for (const sep of candidatos) {
    const contagens = amostra.map((l) => parseCsv(l, sep)[0]?.length ?? 1);
    const multi = contagens.filter((c) => c >= 2);
    const maxCols = multi.length > 0 ? Math.max(...multi) : 1;
    const score = multi.length * 10 + maxCols;
    if (maxCols >= 2 && score > melhorScore) {
      melhorScore = score;
      melhor = sep;
    }
  }
  return melhor;
}

function parseValorCentavos(bruto: unknown): number | null {
  if (typeof bruto === "number") {
    if (!Number.isFinite(bruto) || bruto <= 0) return null;
    return Math.round(bruto * 100);
  }
  if (typeof bruto !== "string") return null;
  const texto = bruto.trim().replace(/^R\$\s*/i, "");
  if (!texto || texto.startsWith("-") || texto.endsWith("-")) return null;
  const semSinal = texto.replace(/\+$/, "").trim();

  if (/^\d{1,3}(\.\d{3})*,\d{2}$/.test(semSinal) || /^\d+,\d{1,2}$/.test(semSinal)) {
    const norm = semSinal.replace(/\./g, "").replace(",", ".");
    const num = Number(norm);
    return Number.isFinite(num) && num > 0 ? Math.round(num * 100) : null;
  }
  if (/^\d+(\.\d{1,2})?$/.test(semSinal)) {
    const num = Number(semSinal);
    return Number.isFinite(num) && num > 0 ? Math.round(num * 100) : null;
  }
  return null;
}

function construirChavesDedup(
  cartaoId: number,
  _competencia: string,
  itens: Array<Omit<ItemExtraidoFatura, "chaveDedup">>,
): ItemExtraidoFatura[] {
  const contadores = new Map<string, number>();
  return itens.map((item) => {
    const sufixoParcela =
      item.parcelaAtual !== null && item.parcelaTotal !== null
        ? `|p${item.parcelaAtual}/${item.parcelaTotal}`
        : "";
    const base = `${cartaoId}|${item.data}|${item.descricao.toLowerCase()}|${item.valorCents}${sufixoParcela}`;
    const ocorrencia = (contadores.get(base) ?? 0) + 1;
    contadores.set(base, ocorrencia);
    return {
      ...item,
      chaveDedup: sha256(`${base}|${ocorrencia}`),
    };
  });
}

function celulaParaTexto(valor: ExcelJS.CellValue): string {
  if (valor === null || valor === undefined) return "";
  if (valor instanceof Date) {
    const ano = String(valor.getUTCFullYear()).padStart(4, "0");
    const mes = String(valor.getUTCMonth() + 1).padStart(2, "0");
    const dia = String(valor.getUTCDate()).padStart(2, "0");
    return `${dia}/${mes}/${ano}`;
  }
  if (typeof valor === "object") {
    if ("text" in valor && typeof valor.text === "string") return valor.text;
    if ("result" in valor && valor.result !== undefined) return String(valor.result);
    if ("richText" in valor && Array.isArray(valor.richText)) {
      return valor.richText.map((r) => r.text).join("");
    }
  }
  return String(valor);
}

const ehLinhaIgnoradaPdf = (linha: string): boolean =>
  /(total da fatura|pagamento minimo|pagamento mínimo|saldo anterior|saldo\s+(?:da\s+)?fatura\s+anterior|fatura\s+anterior|pagamento efetuado|pagamento efetivado|pagamento recebido|limite disponivel|limite disponível|vencimento)/i.test(
    linha,
  );

export class ExtratorFaturaAdapter implements ExtratorFatura {
  async extrair(opcoes: {
    cartaoId: number;
    competencia: string;
    arquivoNome: string;
    buffer: Buffer;
    senhaPdf?: string;
    mapeamento?: MapeamentoXlsx;
  }): Promise<ResultadoExtracaoFatura> {
    const fonte = detectarFonte(opcoes.arquivoNome, opcoes.buffer);
    const arquivoHash = sha256(opcoes.buffer);

    if (fonte === "xlsx") {
      return this.extrairXlsx(arquivoHash, opcoes);
    }
    if (fonte === "csv") {
      return this.extrairCsv(arquivoHash, opcoes);
    }
    return this.extrairPdf(arquivoHash, opcoes);
  }

  private async extrairCsv(
    arquivoHash: string,
    opcoes: {
      cartaoId: number;
      competencia: string;
      arquivoNome: string;
      buffer: Buffer;
      mapeamento?: MapeamentoXlsx;
    },
  ): Promise<ResultadoExtracaoFatura> {
    const texto = decodificarTextoCsv(opcoes.buffer);
    const separador = detectarSeparadorCsv(texto);
    const matriz = parseCsv(texto, separador);
    if (matriz.length === 0) {
      throw new RegraDeNegocioError("O arquivo CSV está vazio");
    }
    return this.extrairMatrizTabular(arquivoHash, "csv", [], matriz, opcoes);
  }

  private async extrairXlsx(
    arquivoHash: string,
    opcoes: {
      cartaoId: number;
      competencia: string;
      arquivoNome: string;
      buffer: Buffer;
      mapeamento?: MapeamentoXlsx;
    },
  ): Promise<ResultadoExtracaoFatura> {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(opcoes.buffer as unknown as ArrayBuffer);

    const abasDisponiveis = workbook.worksheets.map((w) => w.name);
    if (abasDisponiveis.length === 0) {
      throw new RegraDeNegocioError("A planilha XLSX não possui abas");
    }

    const abaAlvo =
      (opcoes.mapeamento?.aba && workbook.getWorksheet(opcoes.mapeamento.aba)) ||
      workbook.worksheets[0];

    const matriz: Array<Array<string | number>> = [];
    for (let r = 1; r <= abaAlvo.rowCount; r += 1) {
      const row = abaAlvo.getRow(r);
      const linha: Array<string | number> = [];
      for (let col = 1; col <= row.cellCount; col += 1) {
        const val = row.getCell(col).value;
        linha.push(typeof val === "number" ? val : celulaParaTexto(val));
      }
      matriz.push(linha);
    }

    return this.extrairMatrizTabular(arquivoHash, "xlsx", abasDisponiveis, matriz, opcoes);
  }

  private extrairMatrizTabular(
    arquivoHash: string,
    fonte: "xlsx" | "csv",
    abasDisponiveis: string[],
    matriz: Array<Array<string | number>>,
    opcoes: {
      cartaoId: number;
      competencia: string;
      arquivoNome: string;
      mapeamento?: MapeamentoXlsx;
    },
  ): ResultadoExtracaoFatura {
    let linhaCabecalho = -1;
    let melhorPontuacao = -1;
    let melhorQtdColunas = 0;
    let colunasDisponiveis: string[] = [];

    const limiteLinhasCabecalho = Math.min(matriz.length, 60);
    for (let r = 0; r < limiteLinhasCabecalho; r += 1) {
      const row = matriz[r] ?? [];
      const unicas = new Set<string>();
      for (const cel of row) {
        const nomeCol = sanitizarTexto(String(cel ?? ""));
        if (nomeCol) unicas.add(nomeCol);
      }
      if (unicas.size < 2) continue;

      const lista = [...unicas];
      let pontuacao = 0;
      if (lista.some((c) => REGEX_DATA.test(c))) pontuacao += 1;
      if (lista.some((c) => REGEX_DESCRICAO_ESPECIFICA.test(c))) pontuacao += 1;
      else if (lista.some((c) => REGEX_DESCRICAO_FALLBACK.test(c))) pontuacao += 0.5;
      if (lista.some((c) => REGEX_VALOR.test(c))) pontuacao += 1;

      if (
        pontuacao > melhorPontuacao ||
        (pontuacao === melhorPontuacao && lista.length > melhorQtdColunas)
      ) {
        melhorPontuacao = pontuacao;
        melhorQtdColunas = lista.length;
        linhaCabecalho = r;
        colunasDisponiveis = lista;
      }
    }

    if (colunasDisponiveis.length === 0 || linhaCabecalho < 0) {
      throw new RegraDeNegocioError("Não foi possível identificar cabeçalhos na planilha");
    }

    const acharColuna = (escolhida: string | undefined, ...regexes: RegExp[]): string | null => {
      if (escolhida && colunasDisponiveis.includes(escolhida)) return escolhida;
      for (const regex of regexes) {
        const achou = colunasDisponiveis.find((c) => regex.test(c));
        if (achou) return achou;
      }
      return null;
    };

    const acharColunaOpcional = (escolhida: string | undefined, ...regexes: RegExp[]): string | null =>
      escolhida === "__nenhuma__" ? null : acharColuna(escolhida, ...regexes);

    const colunaData = acharColuna(opcoes.mapeamento?.colunaData, REGEX_DATA);
    const colunaDescricao = acharColuna(
      opcoes.mapeamento?.colunaDescricao,
      REGEX_DESCRICAO_ESPECIFICA,
      REGEX_DESCRICAO_FALLBACK,
    );
    const colunaValor = acharColuna(opcoes.mapeamento?.colunaValor, REGEX_VALOR);
    const colunaParcela = acharColunaOpcional(opcoes.mapeamento?.colunaParcela, REGEX_PARCELA);
    const colunaTipoCartao = acharColunaOpcional(
      opcoes.mapeamento?.colunaTipoCartao,
      REGEX_TIPO_CARTAO,
    );
    const colunaNumCartao = acharColunaOpcional(opcoes.mapeamento?.colunaNumCartao, REGEX_NUM_CARTAO);

    let dataVencimentoDetectada: string | null = null;
    for (let r = 0; r < linhaCabecalho && !dataVencimentoDetectada; r += 1) {
      const row = matriz[r] ?? [];
      for (let col = 0; col < row.length && !dataVencimentoDetectada; col += 1) {
        const texto = sanitizarTexto(String(row[col] ?? ""));
        if (/^(data\s+de\s+)?vencimento$/i.test(texto)) {
          const abaixo = String(matriz[r + 1]?.[col] ?? "");
          const direita = String(row[col + 1] ?? "");
          dataVencimentoDetectada =
            parseDataBr(abaixo, opcoes.competencia) ??
            parseDataBr(direita, opcoes.competencia);
        }
      }
    }

    const competenciaEfetiva = dataVencimentoDetectada
      ? dataVencimentoDetectada.slice(0, 7)
      : opcoes.competencia;

    const indicePorNome = new Map<string, number>();
    const headerRow = matriz[linhaCabecalho] ?? [];
    for (let col = 0; col < headerRow.length; col += 1) {
      const nomeCol = sanitizarTexto(String(headerRow[col] ?? ""));
      if (nomeCol && !indicePorNome.has(nomeCol)) indicePorNome.set(nomeCol, col);
    }

    const brutos: Array<Omit<ItemExtraidoFatura, "chaveDedup">> = [];
    if (colunaData && colunaDescricao && colunaValor) {
      const idxData = indicePorNome.get(colunaData)!;
      const idxDesc = indicePorNome.get(colunaDescricao)!;
      const idxVal = indicePorNome.get(colunaValor)!;
      const idxParcela = colunaParcela ? indicePorNome.get(colunaParcela) : undefined;
      const idxTipoCartao = colunaTipoCartao ? indicePorNome.get(colunaTipoCartao) : undefined;
      const idxNumCartao = colunaNumCartao ? indicePorNome.get(colunaNumCartao) : undefined;

      for (let r = linhaCabecalho + 1; r < matriz.length; r += 1) {
        const row = matriz[r] ?? [];
        const dataBruta = String(row[idxData] ?? "");
        const descBruta = sanitizarTexto(String(row[idxDesc] ?? ""));
        const valCelula = row[idxVal] ?? "";

        const dataIso = parseDataBr(dataBruta, competenciaEfetiva);
        const valorCents = parseValorCentavos(valCelula);
        if (!dataIso || !descBruta || valorCents === null) continue;

        let parcelas = extrairParcelas(descBruta);
        if (parcelas.parcelaAtual === null && idxParcela !== undefined) {
          const parcelaTexto = sanitizarTexto(String(row[idxParcela] ?? ""));
          if (parcelaTexto) parcelas = extrairParcelas(parcelaTexto);
        }

        const cartaoTipoRaw =
          idxTipoCartao !== undefined ? sanitizarTexto(String(row[idxTipoCartao] ?? "")) : "";
        const cartaoTipo = cartaoTipoRaw ? cartaoTipoRaw.slice(0, 40) : null;

        const cartaoNumRaw =
          idxNumCartao !== undefined ? sanitizarTexto(String(row[idxNumCartao] ?? "")) : "";
        const matchFinal = /(\d{4})\s*$/.exec(cartaoNumRaw);
        const cartaoFinal = matchFinal ? matchFinal[1] : null;

        brutos.push({
          data: dataIso,
          descricao: descBruta.slice(0, 120),
          valorCents,
          parcelaAtual: parcelas.parcelaAtual,
          parcelaTotal: parcelas.parcelaTotal,
          cartaoTipo,
          cartaoFinal,
        });
      }
    }

    return {
      arquivoHash,
      arquivoNome: opcoes.arquivoNome,
      fonte,
      dataVencimentoDetectada,
      abasDisponiveis,
      colunasDisponiveis,
      mapeamentoUsado: {
        colunaData,
        colunaDescricao,
        colunaValor,
        colunaParcela,
        colunaTipoCartao,
        colunaNumCartao,
      },
      itens: construirChavesDedup(opcoes.cartaoId, competenciaEfetiva, brutos),
    };
  }

  private async extrairPdf(
    arquivoHash: string,
    opcoes: {
      cartaoId: number;
      competencia: string;
      arquivoNome: string;
      buffer: Buffer;
      senhaPdf?: string;
    },
  ): Promise<ResultadoExtracaoFatura> {
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    let doc: Awaited<ReturnType<typeof pdfjs.getDocument>["promise"]>;
    try {
      const task = pdfjs.getDocument({
        data: new Uint8Array(opcoes.buffer),
        password: opcoes.senhaPdf || undefined,
        useSystemFonts: true,
        disableFontFace: true,
        verbosity: 0,
      });
      doc = await task.promise;
    } catch (erro: unknown) {
      const nomeErro =
        typeof erro === "object" && erro !== null && "name" in erro
          ? String((erro as { name: unknown }).name)
          : "";
      if (nomeErro === "PasswordException") {
        throw new RegraDeNegocioError(
          opcoes.senhaPdf
            ? "Senha do PDF incorreta"
            : "PDF protegido por senha — informe a senha da fatura",
        );
      }
      throw new RegraDeNegocioError("Não foi possível ler o arquivo PDF");
    }

    const linhasTexto: string[] = [];
    for (let p = 1; p <= doc.numPages; p += 1) {
      const page = await doc.getPage(p);
      const viewport = page.getViewport({ scale: 1 });
      const meioX = viewport.width / 2;
      const content = await page.getTextContent();

      const todosTokens: Array<{ x: number; y: number; str: string }> = [];
      for (const item of content.items) {
        if (!("str" in item) || !item.str.trim()) continue;
        todosTokens.push({
          x: item.transform[4],
          y: Math.round(item.transform[5] / 3) * 3,
          str: item.str,
        });
      }

      const agruparLinhas = (tokens: Array<{ x: number; y: number; str: string }>): string[] => {
        const grupos = new Map<number, Array<{ x: number; str: string }>>();
        for (const t of tokens) {
          const lista = grupos.get(t.y) ?? [];
          lista.push({ x: t.x, str: t.str });
          grupos.set(t.y, lista);
        }
        return [...grupos.keys()]
          .sort((a, b) => b - a)
          .map((y) =>
            grupos
              .get(y)!
              .sort((a, b) => a.x - b.x)
              .map((t) => t.str)
              .join(" ")
              .replace(/\s+/g, " ")
              .trim(),
          );
      };

      const esqTokens = todosTokens.filter((t) => t.x < meioX);
      const dirTokens = todosTokens.filter((t) => t.x >= meioX);
      const regexDataInicio = /^\d{2}\/\d{2}(?:\/\d{4})?\b/;
      const linhasEsq = agruparLinhas(esqTokens);
      const linhasDir = agruparLinhas(dirTokens);
      const datasEsq = linhasEsq.filter((l) => regexDataInicio.test(l)).length;
      const datasDir = linhasDir.filter((l) => regexDataInicio.test(l)).length;
      const ysDatasEsq = new Set(
        esqTokens
          .filter((t) => regexDataInicio.test(t.str.trim()))
          .map((t) => t.y),
      );
      const dirNoMesmoBloco = dirTokens.filter((t) => ysDatasEsq.has(t.y)).length;

      if (datasEsq >= 2 && (datasDir >= 2 || dirNoMesmoBloco >= 2)) {
        linhasTexto.push(...linhasEsq, ...linhasDir);
      } else {
        linhasTexto.push(...agruparLinhas(todosTokens));
      }
    }

    let dataVencimentoDetectada: string | null = null;
    for (let i = 0; i < linhasTexto.length; i += 1) {
      const linha = linhasTexto[i]!;
      const mv = /vencimento\s*:?\s*(\d{2}\/\d{2}\/\d{4})/i.exec(linha);
      if (mv) {
        dataVencimentoDetectada = parseDataBr(mv[1], opcoes.competencia);
        if (dataVencimentoDetectada) break;
      }
      if (/^(data\s+de\s+)?vencimento$/i.test(linha) && linhasTexto[i + 1]) {
        const prox = /(\d{2}\/\d{2}\/\d{4})/.exec(linhasTexto[i + 1]!);
        if (prox) {
          dataVencimentoDetectada = parseDataBr(prox[1], opcoes.competencia);
          if (dataVencimentoDetectada) break;
        }
      }
    }
    const competenciaEfetiva = dataVencimentoDetectada
      ? dataVencimentoDetectada.slice(0, 7)
      : opcoes.competencia;

    const brutos: Array<Omit<ItemExtraidoFatura, "chaveDedup">> = [];
    const regexLinha =
      /^(\d{2}\/\d{2}(?:\/\d{4})?|\d{1,2}\s+[a-zA-Z]{3}(?:\s+\d{4})?)\s+(.+?)\s+(?:R\$\s*)?(-?\d{1,3}(?:\.\d{3})*,\d{2}[+-]?)$/;

    let secaoTipo: string | null = null;
    let secaoFinal: string | null = null;
    for (const linha of linhasTexto) {
      const mSecao =
        /cart[aã]o\s+(f[ií]sico|virtual(?:\s+recorrente)?).*?(?:final\s*)?(\d{4})\b/i.exec(
          linha,
        );
      if (mSecao) {
        secaoTipo = /virtual/i.test(mSecao[1]) ? "Virtual" : "Físico";
        secaoFinal = mSecao[2];
        continue;
      }
      const mFinal = /\bfinal\s+(\d{4})\b/i.exec(linha);
      if (mFinal && !regexLinha.test(linha)) {
        secaoFinal = mFinal[1];
      }

      if (ehLinhaIgnoradaPdf(linha)) continue;
      const m = regexLinha.exec(linha);
      if (!m) continue;
      const dataIso = parseDataBr(m[1], competenciaEfetiva);
      const desc = sanitizarTexto(m[2]);
      const valorCents = parseValorCentavos(m[3]);
      if (!dataIso || !desc || valorCents === null) continue;

      const { parcelaAtual, parcelaTotal } = extrairParcelas(desc);
      brutos.push({
        data: dataIso,
        descricao: desc.slice(0, 120),
        valorCents,
        parcelaAtual,
        parcelaTotal,
        cartaoTipo: secaoTipo,
        cartaoFinal: secaoFinal,
      });
    }

    return {
      arquivoHash,
      arquivoNome: opcoes.arquivoNome,
      fonte: "pdf",
      dataVencimentoDetectada,
      abasDisponiveis: [],
      colunasDisponiveis: [],
      mapeamentoUsado: null,
      itens: construirChavesDedup(opcoes.cartaoId, competenciaEfetiva, brutos),
    };
  }
}
