import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  ehUrlSegura,
  parseMarkdown,
  type MarkdownBloco,
} from "../src/composables/assistenteMarkdown";
import { AssistenteMarkdown } from "../src/components/domain/AssistenteMarkdown";

describe("assistenteMarkdown — parser seguro", () => {
  it("interpreta parágrafos, títulos, listas, negrito/itálico, código e links", () => {
    const blocos = parseMarkdown(
      [
        "# Título",
        "",
        "Texto com **negrito**, *itálico* e `código`.",
        "",
        "- item um",
        "- item dois",
        "",
        "1. primeiro",
        "2. segundo",
        "",
        "```ts",
        "const x = 1;",
        "```",
      ].join("\n"),
    );
    const tipos = blocos.map((bloco) => bloco.tipo);
    expect(tipos).toEqual([
      "titulo",
      "paragrafo",
      "lista",
      "lista",
      "codigo",
    ]);
    const lista = blocos[2] as Extract<MarkdownBloco, { tipo: "lista" }>;
    expect(lista.ordenada).toBe(false);
    expect(lista.itens).toHaveLength(2);
    const codigo = blocos[4] as Extract<MarkdownBloco, { tipo: "codigo" }>;
    expect(codigo.linguagem).toBe("ts");
    expect(codigo.conteudo).toBe("const x = 1;");
  });

  it("interpreta tabelas Markdown", () => {
    const blocos = parseMarkdown(
      ["| Conta | Saldo |", "| --- | ---: |", "| Nubank | R$ 10,00 |"].join("\n"),
    );
    expect(blocos).toHaveLength(1);
    const tabela = blocos[0] as Extract<MarkdownBloco, { tipo: "tabela" }>;
    expect(tabela.cabecalho).toHaveLength(2);
    expect(tabela.linhas).toHaveLength(1);
  });

  it("aceita apenas URLs seguras", () => {
    expect(ehUrlSegura("https://orcamento.example/docs")).toBe(true);
    expect(ehUrlSegura("http://localhost:3000")).toBe(true);
    expect(ehUrlSegura("mailto:ana@example.com")).toBe(true);
    expect(ehUrlSegura("/lancamentos?m=2026-12")).toBe(true);
    expect(ehUrlSegura("javascript:alert(1)")).toBe(false);
    expect(ehUrlSegura("data:text/html,<script>alert(1)</script>")).toBe(false);
    expect(ehUrlSegura("vbscript:msgbox(1)")).toBe(false);
  });

  it("rejeita bypass de origem por barra invertida, host duplo ou esquema ambíguo", () => {
    expect(ehUrlSegura("/\\evil.example")).toBe(false);
    expect(ehUrlSegura("\\evil.example")).toBe(false);
    expect(ehUrlSegura("\\\\evil.example")).toBe(false);
    expect(ehUrlSegura("/%5cevil.example")).toBe(false);
    expect(ehUrlSegura("/%5Cevil.example")).toBe(false);
    expect(ehUrlSegura("%5cevil.example")).toBe(false);
    expect(ehUrlSegura("https:\\\\evil.example")).toBe(false);
    expect(ehUrlSegura("http:evil.example")).toBe(false);
    expect(ehUrlSegura("//evil.example")).toBe(false);
    expect(ehUrlSegura("///evil.example")).toBe(false);
    expect(ehUrlSegura("/ok/lancamentos?m=2026-12")).toBe(true);
    expect(ehUrlSegura("HTTPS://orcamento.example/docs")).toBe(true);
  });
});

describe("AssistenteMarkdown — renderização em React nodes", () => {
  it("renderiza Markdown com links seguros e tabela rolável sem HTML cru", () => {
    const conteudo = [
      "## Resumo",
      "",
      "Veja [o extrato](https://orcamento.example/extrato), *itálico* e **confirme**.",
      "",
      "| Item | Valor |",
      "| --- | --- |",
      "| Mercado | R$ 120,00 |",
      "",
      "`inline` e bloco:",
      "```",
      "<b>não é html</b>",
      "```",
      "",
      "<script>alert('x')</script> [ruim](javascript:alert(1))",
    ].join("\n");
    const html = renderToStaticMarkup(createElement(AssistenteMarkdown, { conteudo }));

    expect(html).toContain("<h3");
    expect(html).toContain("Resumo");
    expect(html).toContain('href="https://orcamento.example/extrato"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain("overflow-x-auto");
    expect(html).toContain("<table");
    expect(html).toContain("<strong");
    expect(html).toContain("<em");
    expect(html).toContain("<code");
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("javascript:alert(1)\"");
    expect(html).not.toContain("dangerouslySetInnerHTML");
  });
});
