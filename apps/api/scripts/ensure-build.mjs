/**
 * Verifica se os artefatos exigidos pelos testes existem E estão atualizados
 * em relação às fontes. Exit 0 = pronto; exit 1 = quem chamou (`ensure:build`/
 * `pretest`) dispara o build existente (`pnpm build`), sem recursão.
 *
 * Comparações por mtime:
 *  - `packages/contracts/dist/index.js` vs `packages/contracts/src`;
 *  - `apps/api/openapi.yaml` vs `packages/contracts/src` e script gerador;
 *  - `apps/api/dist/infrastructure/app.module.js` vs `apps/api/src`,
 *    `apps/api/migrations`, `apps/api/openapi.yaml` e `packages/contracts/src`.
 *    (Usa `contracts/src` em vez de `contracts/dist` para não reconstruir a API
 *    só porque o `tsc` dos contratos reescreveu os mesmos arquivos.)
 */
import { existsSync, readdirSync, statSync } from "node:fs";
import { relative, resolve } from "node:path";

const apiDir = resolve(import.meta.dirname, "..");
const repoRoot = resolve(apiDir, "../..");

const contratosSrc = resolve(repoRoot, "packages/contracts/src");
const contratosDist = resolve(repoRoot, "packages/contracts/dist/index.js");
const openapi = resolve(apiDir, "openapi.yaml");
const apiDist = resolve(apiDir, "dist/infrastructure/app.module.js");

const grupos = [
  {
    artefato: contratosDist,
    fontes: [contratosSrc],
  },
  {
    artefato: openapi,
    fontes: [contratosSrc, resolve(apiDir, "scripts/openapi-generate.ts")],
  },
  {
    artefato: apiDist,
    fontes: [
      resolve(apiDir, "src"),
      resolve(apiDir, "migrations"),
      openapi,
      contratosSrc,
    ],
  },
];

function listarArquivos(caminho) {
  if (!existsSync(caminho)) return [];
  const info = statSync(caminho);
  if (info.isFile()) return [caminho];
  if (!info.isDirectory()) return [];

  const arquivos = [];
  for (const entrada of readdirSync(caminho, { withFileTypes: true })) {
    if (entrada.name === "node_modules" || entrada.name.startsWith(".")) continue;
    arquivos.push(...listarArquivos(resolve(caminho, entrada.name)));
  }
  return arquivos;
}

const relativo = (caminho) => relative(repoRoot, caminho) || ".";

const faltando = grupos
  .map((grupo) => grupo.artefato)
  .filter((artefato) => !existsSync(artefato));

if (faltando.length > 0) {
  console.error(
    `[ensure-build] artefatos ausentes: ${faltando.map(relativo).join(", ")} — executando build`,
  );
  process.exit(1);
}

const desatualizados = [];
for (const { artefato, fontes } of grupos) {
  const mtimeArtefato = statSync(artefato).mtimeMs;
  let maisRecente = null;
  for (const fonte of fontes) {
    for (const arquivo of listarArquivos(fonte)) {
      const mtime = statSync(arquivo).mtimeMs;
      if (mtime > mtimeArtefato && (!maisRecente || mtime > maisRecente.mtime)) {
        maisRecente = { mtime, arquivo };
      }
    }
  }
  if (maisRecente) {
    desatualizados.push(
      `${relativo(artefato)} é mais antigo que ${relativo(maisRecente.arquivo)}`,
    );
  }
}

if (desatualizados.length > 0) {
  console.error(
    `[ensure-build] artefatos desatualizados: ${desatualizados.join("; ")} — executando build`,
  );
  process.exit(1);
}

console.log("[ensure-build] artefatos presentes e atualizados");
