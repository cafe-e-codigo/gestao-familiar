/**
 * Parser Markdown mínimo e seguro para respostas do assistente.
 *
 * Gera uma árvore de nós tipados (nunca HTML cru) para renderização via React
 * nodes. Links só são aceitos com esquemas seguros (http/https/mailto ou rota
 * interna); qualquer HTML presente no texto permanece como texto literal.
 */

export type MarkdownInline =
  | { tipo: "texto"; valor: string }
  | { tipo: "codigo"; valor: string }
  | { tipo: "negrito"; filhos: MarkdownInline[] }
  | { tipo: "italico"; filhos: MarkdownInline[] }
  | { tipo: "link"; href: string; filhos: MarkdownInline[] }
  | { tipo: "quebra" };

export type MarkdownBloco =
  | { tipo: "paragrafo"; filhos: MarkdownInline[] }
  | { tipo: "titulo"; nivel: 1 | 2 | 3 | 4 | 5 | 6; filhos: MarkdownInline[] }
  | { tipo: "lista"; ordenada: boolean; itens: MarkdownInline[][] }
  | { tipo: "codigo"; linguagem: string | null; conteudo: string }
  | { tipo: "tabela"; cabecalho: MarkdownInline[][]; linhas: MarkdownInline[][][] }
  | { tipo: "citacao"; filhos: MarkdownInline[] }
  | { tipo: "linha" };

const RE_TITULO = /^(#{1,6})\s+(.+?)\s*#*\s*$/;
const RE_LINHA_HORIZONTAL = /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/;
const RE_CITACAO = /^\s*>\s?(.*)$/;
const RE_LISTA = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
const RE_FENCE = /^(`{3,}|~{3,})\s*([^\s`]*)\s*$/;
const RE_ESQUEMA = /^([a-z][a-z0-9+.-]*):/i;

const ORIGEM_BASE_SEGURA = "https://app.example";

/**
 * Só permite URLs http(s), mailto e caminhos internos absolutos de mesma origem.
 * Rejeita `//host`, barras invertidas (literais ou `%5c`) e qualquer entrada que
 * o parser de URL resolva para uma origem diferente.
 */
export function ehUrlSegura(url: string): boolean {
  const limpa = url.trim();
  if (!limpa) return false;
  for (const caractere of limpa) {
    const codigo = caractere.charCodeAt(0);
    if (
      codigo <= 0x1f ||
      codigo === 0x7f ||
      /\s/.test(caractere) ||
      caractere === "\\"
    ) {
      return false;
    }
  }
  if (/%5c/i.test(limpa)) return false;

  const esquema = RE_ESQUEMA.exec(limpa)?.[1]?.toLowerCase();
  if (esquema === "mailto") {
    try {
      return new URL(limpa).protocol === "mailto:";
    } catch {
      return false;
    }
  }
  if (esquema === "http" || esquema === "https") {
    if (!/^https?:\/\//i.test(limpa)) return false;
    try {
      const resolvida = new URL(limpa);
      return resolvida.protocol === "http:" || resolvida.protocol === "https:";
    } catch {
      return false;
    }
  }
  if (esquema) return false;
  if (!limpa.startsWith("/") || limpa.startsWith("//")) return false;
  try {
    const resolvida = new URL(limpa, ORIGEM_BASE_SEGURA);
    return resolvida.origin === ORIGEM_BASE_SEGURA;
  } catch {
    return false;
  }
}

function parseInline(texto: string, profundidade = 0): MarkdownInline[] {
  const nos: MarkdownInline[] = [];
  let buffer = "";
  let i = 0;
  const tamanho = texto.length;

  const descarregar = () => {
    if (buffer) {
      nos.push({ tipo: "texto", valor: buffer });
      buffer = "";
    }
  };

  while (i < tamanho) {
    const caractere = texto[i]!;

    if (caractere === "\\" && i + 1 < tamanho) {
      buffer += texto[i + 1];
      i += 2;
      continue;
    }

    if (caractere === "`") {
      const fim = texto.indexOf("`", i + 1);
      if (fim > i + 1) {
        descarregar();
        nos.push({ tipo: "codigo", valor: texto.slice(i + 1, fim) });
        i = fim + 1;
        continue;
      }
    }

    if (caractere === "[" && profundidade < 4) {
      const fimRotulo = texto.indexOf("](", i + 1);
      if (fimRotulo > i + 1) {
        const fimUrl = texto.indexOf(")", fimRotulo + 2);
        if (fimUrl > fimRotulo + 2) {
          const rotulo = texto.slice(i + 1, fimRotulo);
          const url = texto.slice(fimRotulo + 2, fimUrl).trim();
          if (ehUrlSegura(url) && rotulo.trim()) {
            descarregar();
            nos.push({
              tipo: "link",
              href: url,
              filhos: parseInline(rotulo, profundidade + 1),
            });
            i = fimUrl + 1;
            continue;
          }
        }
      }
    }

    if (
      (caractere === "*" || caractere === "_") &&
      i + 1 < tamanho &&
      texto[i + 1] === caractere
    ) {
      const marcador = caractere + caractere;
      const fim = texto.indexOf(marcador, i + 2);
      if (fim > i + 1) {
        const conteudo = texto.slice(i + 2, fim);
        if (conteudo.trim()) {
          descarregar();
          nos.push({
            tipo: "negrito",
            filhos: parseInline(conteudo, profundidade + 1),
          });
          i = fim + 2;
          continue;
        }
      }
    }

    if (caractere === "*" || caractere === "_") {
      if (caractere === "_" && i > 0 && /\w/.test(texto[i - 1]!)) {
        buffer += caractere;
        i += 1;
        continue;
      }
      const fim = texto.indexOf(caractere, i + 1);
      if (fim > i + 1) {
        const conteudo = texto.slice(i + 1, fim);
        if (conteudo.trim() && !/^\s/.test(conteudo)) {
          descarregar();
          nos.push({
            tipo: "italico",
            filhos: parseInline(conteudo, profundidade + 1),
          });
          i = fim + 1;
          continue;
        }
      }
    }

    if (caractere === "\n") {
      descarregar();
      nos.push({ tipo: "quebra" });
      i += 1;
      continue;
    }

    buffer += caractere;
    i += 1;
  }

  descarregar();
  return nos;
}

function dividirCelulas(linha: string): string[] {
  let conteudo = linha.trim();
  if (conteudo.startsWith("|")) conteudo = conteudo.slice(1);
  if (conteudo.endsWith("|")) conteudo = conteudo.slice(0, -1);
  return conteudo.split("|").map((celula) => celula.trim());
}

function ehSeparadorTabela(linha: string): boolean {
  if (!linha.includes("-")) return false;
  const celulas = dividirCelulas(linha);
  return (
    celulas.length > 0 &&
    celulas.every((celula) => /^:?-{1,}:?$/.test(celula))
  );
}

function ehInicioDeBloco(linhas: string[], indice: number): boolean {
  const linha = linhas[indice] ?? "";
  if (!linha.trim()) return false;
  if (RE_FENCE.test(linha.trim())) return true;
  if (RE_TITULO.test(linha)) return true;
  if (RE_LINHA_HORIZONTAL.test(linha)) return true;
  if (RE_CITACAO.test(linha)) return true;
  if (RE_LISTA.test(linha)) return true;
  if (linha.includes("|")) {
    const proxima = linhas[indice + 1] ?? "";
    if (proxima.includes("|") && ehSeparadorTabela(proxima)) return true;
  }
  return false;
}

/** Converte texto Markdown em blocos tipados. Entrada inválida nunca lança. */
export function parseMarkdown(entrada: string): MarkdownBloco[] {
  const texto = (entrada ?? "").replace(/\r\n?/g, "\n");
  const linhas = texto.split("\n");
  const blocos: MarkdownBloco[] = [];
  let i = 0;

  while (i < linhas.length) {
    const linha = linhas[i] ?? "";

    if (!linha.trim()) {
      i += 1;
      continue;
    }

    const fence = RE_FENCE.exec(linha.trim());
    if (fence) {
      const marcador = fence[1] ?? "```";
      const linguagem = fence[2]?.trim() || null;
      const conteudo: string[] = [];
      i += 1;
      while (i < linhas.length) {
        const atual = linhas[i] ?? "";
        if (atual.trim().startsWith(marcador[0]!.repeat(3)) && /^\s*(`{3,}|~{3,})\s*$/.test(atual)) {
          i += 1;
          break;
        }
        conteudo.push(atual);
        i += 1;
      }
      blocos.push({ tipo: "codigo", linguagem, conteudo: conteudo.join("\n") });
      continue;
    }

    const titulo = RE_TITULO.exec(linha);
    if (titulo) {
      const nivel = Math.min(6, Math.max(1, titulo[1]!.length)) as 1 | 2 | 3 | 4 | 5 | 6;
      blocos.push({ tipo: "titulo", nivel, filhos: parseInline(titulo[2] ?? "") });
      i += 1;
      continue;
    }

    if (RE_LINHA_HORIZONTAL.test(linha)) {
      blocos.push({ tipo: "linha" });
      i += 1;
      continue;
    }

    if (linha.includes("|") && i + 1 < linhas.length && ehSeparadorTabela(linhas[i + 1] ?? "")) {
      const cabecalho = dividirCelulas(linha).map((celula) => parseInline(celula));
      const colunas = Math.max(1, cabecalho.length);
      i += 2;
      const linhasTabela: MarkdownInline[][][] = [];
      while (i < linhas.length) {
        const atual = linhas[i] ?? "";
        if (!atual.trim() || !atual.includes("|")) break;
        const celulas = dividirCelulas(atual);
        const normalizadas = Array.from({ length: colunas }, (_, indice) =>
          parseInline(celulas[indice] ?? ""),
        );
        linhasTabela.push(normalizadas);
        i += 1;
      }
      blocos.push({ tipo: "tabela", cabecalho, linhas: linhasTabela });
      continue;
    }

    if (RE_CITACAO.test(linha)) {
      const partes: string[] = [];
      while (i < linhas.length) {
        const atual = linhas[i] ?? "";
        const citacao = RE_CITACAO.exec(atual);
        if (!citacao) break;
        partes.push(citacao[1] ?? "");
        i += 1;
      }
      blocos.push({ tipo: "citacao", filhos: parseInline(partes.join("\n")) });
      continue;
    }

    const itemLista = RE_LISTA.exec(linha);
    if (itemLista) {
      const ordenada = /\d/.test(itemLista[2] ?? "");
      const itens: MarkdownInline[][] = [];
      while (i < linhas.length) {
        const atual = linhas[i] ?? "";
        const item = RE_LISTA.exec(atual);
        if (!item) break;
        const itemOrdenado = /\d/.test(item[2] ?? "");
        if (itemOrdenado !== ordenada) break;
        itens.push(parseInline(item[3] ?? ""));
        i += 1;
      }
      blocos.push({ tipo: "lista", ordenada, itens });
      continue;
    }

    const paragrafo: string[] = [];
    while (i < linhas.length) {
      const atual = linhas[i] ?? "";
      if (!atual.trim()) break;
      if (paragrafo.length > 0 && ehInicioDeBloco(linhas, i)) break;
      paragrafo.push(atual.trim());
      i += 1;
    }
    if (paragrafo.length === 0) {
      // Segurança contra laço infinito caso alguma linha inesperada escape.
      paragrafo.push(linha.trim());
      i += 1;
    }
    blocos.push({ tipo: "paragrafo", filhos: parseInline(paragrafo.join("\n")) });
  }

  return blocos;
}
