// @ts-check
/**
 * Fronteiras hexagonais — prova mecânica de desacoplamento (fitness function).
 *
 * Fonte normativa: SPEC-TECH Seção I §6 (regras nomeadas R1-R6) e matriz §3.3.
 * Comando: `pnpm arch:check` = `eslint --max-warnings 0` (exit 1 em violação).
 *
 * Limite honesto (§6): lint impede imports, não impede `eslint-disable` —
 * por isso R3/R4 também valem como regra de code review.
 *
 * Não codificado aqui (fora de R1-R6, que §6 define como "as linhas que o
 * comando impõe"): matriz §3.3 "✗ direto" de adapters→domain e
 * adapters→infrastructure — perguntar ao dono (Vision) se quer como regra.
 */
import js from "@eslint/js";
import globals from "globals";
import importPlugin from "eslint-plugin-import";
import tseslint from "typescript-eslint";

const R1 =
  "R1 (SPEC-TECH §6): domain/ é TS puro — não importa application/, contracts/, adapters/ nem infrastructure/.";
const R2 =
  "R2 (SPEC-TECH §6): application/ importa só domain/ — nada de contracts/, adapters/, infrastructure, Nest, Zod ou driver.";
const R4 =
  "R4 (SPEC-TECH §6): @Injectable()/useFactory/DI wiring só em src/infrastructure/ (composition root única).";
const R5 =
  "R5 (SPEC-TECH §6): class-validator proibido no núcleo — validação de fronteira é Zod em contracts/ (ADR-05).";
const R6 =
  "R6 (SPEC-TECH §6): fetch/axios fora de adapters/http — fronteira HTTP com ponto único trocável.";

/** Pacotes proibidos em domain/ e application/ (R1 + R2 + §3.1). */
const CORE_BANNED = [
  "@nestjs/*",
  "class-validator",
  "class-transformer",
  "zod",
  "better-sqlite3",
  "kysely",
];

/** `paths` de no-restricted-imports citando a regra certa por pacote (R5 > R1/R2). */
const bannedPaths = (layerMessage) =>
  CORE_BANNED.map((name) => ({
    name,
    message: name === "class-validator" ? R5 : layerMessage,
  }));

const ADAPTERS = ["http", "auth", "persistence", "infra"];

/**
 * Zonas do import/no-restricted-paths (semântica da doc do plugin):
 * `target` = zona do arquivo que importa; `from` = pastas de onde ele NÃO
 * pode importar (caminho resolvido, não literal).
 */

/** R3: nenhum adaptador importa outro adaptador (SPEC-TECH §6 R3). */
const r3Zones = ADAPTERS.flatMap((from) =>
  ADAPTERS.filter((to) => to !== from).map((to) => ({
    target: `./src/adapters/${from}`,
    from: `./src/adapters/${to}`,
    message: `R3 (SPEC-TECH §6): src/adapters/${from}/ não importa src/adapters/${to}/ — fale só com casos de uso/portas do application/.`,
  })),
);

/** R1: domain/ não importa nenhuma outra camada (SPEC-TECH §6 R1). */
const r1Zones = [
  {
    target: "./src/domain",
    from: [
      "./src/application",
      "./contracts",
      "./src/adapters",
      "./src/infrastructure",
    ],
    message: R1,
  },
];

/** R2: application/ só importa domain/ (SPEC-TECH §6 R2). */
const r2Zones = [
  {
    target: "./src/application",
    from: ["./contracts", "./src/adapters", "./src/infrastructure"],
    message: R2,
  },
];

export default [
  {
    ignores: [
      "node_modules/**",
      "dist/**",
      "data/**",
      "backups/**",
      ".maestri/**",
      "**/*.d.ts",
    ],
  },
  js.configs.recommended,
  {
    plugins: { import: importPlugin },
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "module",
      globals: { ...globals.node, fetch: "readonly" },
    },
    settings: {
      "import/resolver": {
        node: { extensions: [".js", ".mjs", ".cjs", ".ts", ".tsx"] },
      },
    },
  },
  {
    files: ["**/*.ts", "**/*.tsx", "**/*.mts", "**/*.cts"],
    languageOptions: { parser: tseslint.parser },
    plugins: { "@typescript-eslint": tseslint.plugin },
    rules: {
      "no-undef": "off",
      "no-unused-vars": "off",
      "@typescript-eslint/no-unused-vars": "error",
    },
  },
  // Base de todo src/: R4 (fora da composition root), R5 e R6.
  {
    files: ["src/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [{ name: "class-validator", message: R5 }],
          patterns: [
            { group: ["axios", "axios/*"], message: R6 },
          ],
        },
      ],
      "no-restricted-globals": [
        "error",
        { name: "fetch", message: R6 },
      ],
      "no-restricted-syntax": [
        "error",
        { selector: "Decorator[expression.callee.name='Injectable']", message: R4 },
        { selector: "Decorator[expression.name='Injectable']", message: R4 },
        { selector: "Property[key.name='useFactory']", message: R4 },
      ],
    },
  },
  // R1 — domain/
  {
    files: ["src/domain/**"],
    rules: {
      "import/no-restricted-paths": [
        "error",
        { basePath: import.meta.dirname, zones: r1Zones },
      ],
      "no-restricted-imports": [
        "error",
        {
          paths: bannedPaths(R1),
          patterns: [{ group: ["axios", "axios/*"], message: R6 }],
        },
      ],
    },
  },
  // R2 — application/
  {
    files: ["src/application/**"],
    rules: {
      "import/no-restricted-paths": [
        "error",
        { basePath: import.meta.dirname, zones: r2Zones },
      ],
      "no-restricted-imports": [
        "error",
        {
          paths: bannedPaths(R2),
          patterns: [{ group: ["axios", "axios/*"], message: R6 }],
        },
      ],
    },
  },
  // R3 — nenhum adaptador importa outro adaptador
  {
    files: ["src/adapters/**"],
    rules: {
      "import/no-restricted-paths": [
        "error",
        { basePath: import.meta.dirname, zones: r3Zones },
      ],
    },
  },
  // Exceção R6: em adapters/http, fetch/axios são permitidos (ponto único da fronteira HTTP).
  {
    files: ["src/adapters/http/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        { paths: [{ name: "class-validator", message: R5 }] },
      ],
      "no-restricted-globals": "off",
    },
  },
  // Composition root (§3.3: infrastructure importa de todos os lados;
  // R5 permite class-validator aqui "se o Nest exigir internamente"; R4 vive aqui).
  {
    files: ["src/infrastructure/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [{ group: ["axios", "axios/*"], message: R6 }] },
      ],
      "no-restricted-syntax": "off",
    },
  },
];
