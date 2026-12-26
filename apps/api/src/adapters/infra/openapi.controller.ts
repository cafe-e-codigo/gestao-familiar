/**
 * Servem o contrato na API — SPEC-TECH II (linha 521): `GET /api.yaml` (yaml cru)
 * e `GET /api/docs` (Swagger UI). Adaptador de fora de domínio (ADR-09), como o
 * healthz; nenhum caso de uso aqui — só I/O de artefato.
 *
 * Swagger UI local via `swagger-ui-dist` (node_modules) — SEM CDN: o ambiente
 * precisa funcionar sem rede. O YAML é o artefato GERADO `openapi.yaml` na raiz
 * (pnpm openapi:generate, ligado no prebuild).
 *
 * As rotas moram FORA do prefixo `/api` graças ao exclude do setGlobalPrefix
 * ("api.yaml", "api/docs", "api/docs/{*path}") e são públicas na allowlist do
 * SessaoGuard (contrato é público).
 */
import { Controller, Get, Res } from "@nestjs/common";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import type { Response } from "express";

const require = createRequire(import.meta.url);

/** Sobe a árvore a partir do módulo até achar o artefato (robusto a dist/ e src/). */
function acharOpenapiYaml(): string {
  let diretorio = import.meta.dirname;
  for (let nivel = 0; nivel < 8; nivel++) {
    const candidato = join(diretorio, "openapi.yaml");
    if (existsSync(candidato)) return candidato;
    const acima = dirname(diretorio);
    if (acima === diretorio) break;
    diretorio = acima;
  }
  throw new Error("openapi.yaml não encontrado — rode `pnpm openapi:generate`");
}

@Controller("api.yaml")
export class OpenapiController {
  private readonly yaml: string;

  constructor() {
    this.yaml = readFileSync(acharOpenapiYaml(), "utf8");
  }

  @Get()
  servir(@Res() resposta: Response): void {
    resposta.type("application/yaml").status(200).send(this.yaml);
  }
}

const HTML_DOCS = `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>API — Orçamento Familiar</title>
  <link rel="stylesheet" href="/api/docs/swagger-ui.css" />
</head>
<body>
  <div id="ui"></div>
  <script src="/api/docs/swagger-ui-bundle.js"></script>
  <script>
    window.onload = function () {
      window.ui = SwaggerUIBundle({
        url: "/api.yaml",
        dom_id: "#ui",
        deepLinking: true,
      });
    };
  </script>
</body>
</html>
`;

@Controller("api/docs")
export class DocsController {
  private readonly bundleJs: Buffer;
  private readonly folhaDeEstilo: Buffer;

  constructor() {
    const raiz = dirname(require.resolve("swagger-ui-dist/package.json"));
    this.bundleJs = readFileSync(join(raiz, "swagger-ui-bundle.js"));
    this.folhaDeEstilo = readFileSync(join(raiz, "swagger-ui.css"));
  }

  @Get()
  pagina(@Res() resposta: Response): void {
    resposta.type("text/html; charset=utf-8").status(200).send(HTML_DOCS);
  }

  @Get("swagger-ui-bundle.js")
  script(@Res() resposta: Response): void {
    resposta.type("application/javascript; charset=utf-8").status(200).send(this.bundleJs);
  }

  @Get("swagger-ui.css")
  estilo(@Res() resposta: Response): void {
    resposta.type("text/css; charset=utf-8").status(200).send(this.folhaDeEstilo);
  }
}
