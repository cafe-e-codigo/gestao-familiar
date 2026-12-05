// @ts-check
/**
 * Fronteiras hexagonais — prova mecânica de desacoplamento (fitness function).
 *
 * Fonte normativa: SPEC-TECH Seção I §6 (regras nomeadas R1-R7) e matriz §3.3.
 * Comando: `pnpm arch:check` = `eslint --max-warnings 0` (exit 1 em violação).
 *
 * Decisões do usuário 29/09/2026 (divergência Seção I × Seção II, item (c)):
 * - D5 — R4 AJUSTADO: @Injectable()/useFactory/DI permitidos em
 *   src/infrastructure/** E src/adapters/** (guards/pipes do Nest precisam do
 *   decorator); proibidos em domain/** e application/** (a regra que importa —
 *   casos de uso/classes puras; binding via useFactory no composition root).
 * - D6 — R7 NOVA: domain/, application/ e adapters/** não importam
 *   src/infrastructure/** (composition root só importa os lados — matriz §3.3 L224).
 *
 * Limite honesto (§6): lint impede imports, não impede `eslint-disable` —
 * por isso R3/R4 também valem como regra de code review.
 *
 * Ainda não codificado (fora das regras nomeadas): matriz §3.3 "✗ direto" de
 * adapters→domain — perguntar ao dono (Vision) se quer como regra.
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
  "R4 (D5, 29/09/2026): @Injectable()/useFactory/DI só em src/infrastructure/ e src/adapters/ — proibidos em domain/ e application/ (casos de uso/classes puras; binding no composition root).";
const R5 =
  "R5 (SPEC-TECH §6): class-validator proibido no núcleo — validação de fronteira é Zod em contracts/ (ADR-05).";
const R6 =
  "R6 (SPEC-TECH §6): fetch/axios fora de adapters/http — fronteira HTTP com ponto único trocável.";
const R7 =
  "R7 (D6, 29/09/2026): domain/, application/ e adapters/ não importam src/infrastructure/ — composition root só importa os lados (matriz §3.3, linha 224).";

/** Pacotes proibidos em domain/ e application/ (R1 + R2 + §3.1). */
const CORE_BANNED = [
  "@nestjs/*",
  "class-validator",
  "class-transformer",
  "zod",
  "better-sqlite3",
  "pg",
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

/** R1: domain/ não importa nenhuma outra camada (SPEC-TECH §6 R1; via→infra desde D6 é R7). */
const r1Zones = [
  {
    target: "./src/domain",
    from: ["./src/application", "./contracts", "./src/adapters"],
    message: R1,
  },
];

/** R2: application/ só importa domain/ (SPEC-TECH §6 R2; via→infra desde D6 é R7). */
const r2Zones = [
  {
    target: "./src/application",
    from: ["./contracts", "./src/adapters"],
    message: R2,
  },
];

/** R7 (D6): composition root é só o topo que importa os lados (matriz §3.3 L224). */
const r7Zones = [
  {
    target: ["./src/domain", "./src/application", "./src/adapters"],
    from: "./src/infrastructure",
    message: R7,
  },
];

/**
 * Regra local `zod-fronteira/exigir-decorator-zod` (D5 Opção 1, achado de
 * arquitetura pós-T5): parâmetro de controller com @Body()/@Query()/@Param() do
 * @nestjs/common SEM o decorator Zod correspondente = fronteira sem validação —
 * o payload cru chega ao handler (provado pela Lupa: body lixo → 201). É só
 * lint, não muda runtime; sem dependência nova (regra definida aqui mesmo).
 */
const PARES_ZOD = { Body: "ZodBody", Query: "ZodQuery", Param: "ZodParam" };

/** Nome do decorator tanto em `@X` quanto em `@X(...)`/`@mod.X(...)`. */
const nomeDoDecorador = (decorador) => {
  const expressao = decorador.expression;
  if (expressao.type === "CallExpression") {
    const alvo = expressao.callee;
    return alvo.type === "Identifier" ? alvo.name : alvo.property?.name;
  }
  return expressao.type === "Identifier" ? expressao.name : expressao.property?.name;
};

const regraExigirZod = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Exige @ZodBody/@ZodQuery/@ZodParam em todo parâmetro de controller com @Body/@Query/@Param.",
    },
    schema: [],
    messages: {
      semZod:
        'Controller "{{classe}}.{{metodo}}": parâmetro "{{parametro}}" com @{{nest}}() sem @{{zod}}() — a validação de fronteira é obrigatória; sem ela o payload cru chega ao handler (SPEC-TECH II §6.1).',
    },
  },
  create(contexto) {
    const nomesDe = (no) => (no.decorators ?? []).map(nomeDoDecorador);
    return {
      MethodDefinition(no) {
        const classe = no.parent?.parent?.id?.name ?? "(classe)";
        const metodo = no.key?.name ?? no.key?.value ?? "(metodo)";
        for (const bruto of no.value?.params ?? []) {
          const parametro = bruto.type === "AssignmentPattern" ? bruto.left : bruto;
          if (!parametro || parametro.type !== "Identifier") continue;
          const nomes = nomesDe(parametro);
          for (const [nest, zod] of Object.entries(PARES_ZOD)) {
            if (nomes.includes(nest) && !nomes.includes(zod)) {
              contexto.report({
                node: parametro,
                messageId: "semZod",
                data: { classe, metodo, parametro: parametro.name, nest, zod },
              });
            }
          }
        }
      },
    };
  },
};

export default [
  {
    ignores: [
      "node_modules/**",
      "**/dist/**",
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
  // Base de todo src/: R5 (class-validator) e R6 (fetch/axios).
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
    },
  },
  // R4 (D5): DI/decorators proibidos no núcleo puro; permitidos em
  // src/infrastructure/** (composition root) e src/adapters/** (guards/pipes do Nest).
  {
    files: ["src/domain/**", "src/application/**"],
    rules: {
      "no-restricted-syntax": [
        "error",
        { selector: "Decorator[expression.callee.name='Injectable']", message: R4 },
        { selector: "Decorator[expression.name='Injectable']", message: R4 },
        { selector: "Property[key.name='useFactory']", message: R4 },
      ],
    },
  },
  // R1 + R7 — domain/
  {
    files: ["src/domain/**"],
    rules: {
      "import/no-restricted-paths": [
        "error",
        { basePath: import.meta.dirname, zones: [...r1Zones, ...r7Zones] },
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
  // R2 + R7 — application/
  {
    files: ["src/application/**"],
    rules: {
      "import/no-restricted-paths": [
        "error",
        { basePath: import.meta.dirname, zones: [...r2Zones, ...r7Zones] },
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
  // R3 + R7 — nenhum adaptador importa outro adaptador nem a composition root
  {
    files: ["src/adapters/**"],
    rules: {
      "import/no-restricted-paths": [
        "error",
        { basePath: import.meta.dirname, zones: [...r3Zones, ...r7Zones] },
      ],
    },
  },
  // Exceção R6: em adapters/http, fetch/axios são permitidos (ponto único da fronteira HTTP).
  // Aqui também mora a regra local de fronteira Zod (D5 Opção 1, pós-T5).
  {
    files: ["src/adapters/http/**"],
    plugins: {
      "zod-fronteira": {
        rules: { "exigir-decorator-zod": regraExigirZod },
      },
    },
    rules: {
      "no-restricted-imports": [
        "error",
        { paths: [{ name: "class-validator", message: R5 }] },
      ],
      "no-restricted-globals": "off",
      "zod-fronteira/exigir-decorator-zod": "error",
    },
  },
  // Composition root (§3.3: infrastructure importa de todos os lados;
  // R5 permite class-validator aqui "se o Nest exigir internamente";
  // D5 mantém @Injectable/useFactory aqui — é o lugar do wiring).
  {
    files: ["src/infrastructure/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [{ group: ["axios", "axios/*"], message: R6 }] },
      ],
    },
  },
];
