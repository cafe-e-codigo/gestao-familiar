/**
 * Gera `openapi.yaml` a partir dos schemas Zod de `contracts/` — SPEC-TECH Seção II §3.
 *
 * Artefato GERADO (ADR-05): nunca escrito à mão; `pnpm openapi:generate`
 * (ligado em prebuild/predev). Todo schema que vira endpoint vira linha do yaml
 * e o inverso também vale (§3, restrição 6 do Vision).
 *
 * Roda com `tsx scripts/openapi-generate.ts`.
 */
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { stringify } from "yaml";
import { z } from "zod";
import {
  atualizarAtivoSchema,
  atualizarCartaoSchema,
  atualizarCategoriaSchema,
  atualizarContaSchema,
  atualizarLancamentoSchema,
  ativoCarteiraSchema,
  authStatusSchema,
  cancelarPropostaRespostaSchema,
  cartaoCompetenciaParamSchema,
  cartaoSchema,
  categoriaSchema,
  codigoProblemaSchema,
  confirmarImportacaoSchema,
  confirmarPropostaBodySchema,
  confirmarPropostaRespostaSchema,
  contaSchema,
  conversaDetalheSchema,
  criarAtivoSchema,
  criarCartaoSchema,
  criarCategoriaSchema,
  criarContaSchema,
  criarConversaBodySchema,
  criarConversaRespostaSchema,
  criarLancamentoSchema,
  criarOperacaoSchema,
  enviarMensagemSchema,
  eventoAssistenteStreamSchema,
  faturaQuerySchema,
  faturaResumoSchema,
  idParamSchema,
  lancamentoListaSchema,
  listaAtivosSchema,
  listaCartoesQuerySchema,
  listaCartoesSchema,
  listaCategoriasQuerySchema,
  listaCategoriasSchema,
  listaContasQuerySchema,
  listaContasSchema,
  listaConversasSchema,
  listaLancamentosQuerySchema,
  listaLancamentosSchema,
  listaOperacoesQuerySchema,
  listaOperacoesSchema,
  loginSchema,
  operacaoInvestimentoSchema,
  pagarFaturaSchema,
  pagarLancamentoBodySchema,
  paginacaoQuerySchema,
  previaImportacaoRespostaSchema,
  primeiroAcessoSchema,
  problemSchema,
  propostaHitlSchema,
  radarRespostaSchema,
  relatorioRiscoSchema,
  resultadoImportacaoSchema,
  resultadoSincronizacaoSchema,
  resumoCarteiraSchema,
  resumoQuerySchema,
  resumoSchema,
  riscoQuerySchema,
  sessaoSchema,
  turnoAssistenteRespostaSchema,
} from "orcamento-familiar-contracts";

const raiz = resolve(import.meta.dirname, "..");

/** JSON Schema (draft 2020-12 = OpenAPI 3.1) no modo de entrada — request bodies. */
const entrada = (schema: z.ZodType) => z.toJSONSchema(schema, { io: "input" });

/** JSON Schema no modo de saída — responses. */
const saida = (schema: z.ZodType) => z.toJSONSchema(schema, { io: "output" });

/** Query params de um objeto Zod → lista de parâmetros OpenAPI. */
const paramsDeQuery = (schema: z.ZodType, descricoes: Record<string, string> = {}) => {
  const json = entrada(schema) as {
    properties: Record<string, Record<string, unknown>>;
    required?: string[];
  };
  return Object.entries(json.properties).map(([nome, prop]) => ({
    name: nome,
    in: "query" as const,
    required: (json.required ?? []).includes(nome),
    description: descricoes[nome] ?? "",
    schema: prop,
  }));
};

/** `:id` de rota → parâmetro OpenAPI. */
const paramId = {
  name: "id",
  in: "path" as const,
  required: true,
  schema: (entrada(idParamSchema) as { properties: Record<string, unknown> }).properties
    .id as Record<string, unknown>,
};

const problema = (ref: string) => ({ $ref: `#/components/responses/${ref}` });

const ok = (schema: z.ZodType, descricao = "sucesso") => ({
  description: descricao,
  content: { "application/json": { schema: saida(schema) } },
});

const criado = (schema: z.ZodType) => ({
  description: "criado",
  content: { "application/json": { schema: saida(schema) } },
});

const semCorpo = (descricao: string) => ({ description: descricao });

const json = (bodySchema: z.ZodType) => ({
  required: true,
  content: { "application/json": { schema: entrada(bodySchema) } },
});

const autenticado = { sessao: [] as string[] };

const doc = {
  openapi: "3.1.0",
  info: {
    title: "API do Orçamento Familiar",
    version: "0.1.0",
    description:
      "GERADO a partir dos schemas Zod de contracts/ (ADR-05, SPEC-TECH II §3) — " +
      "nunca escrito à mão. Rode `pnpm openapi:generate` para regenerar.",
  },
  servers: [{ url: "/" }],
  tags: [
    { name: "infra", description: "fora do prefixo /api (ADR-09)" },
    { name: "auth" },
    { name: "categorias" },
    { name: "contas" },
    { name: "lancamentos" },
    { name: "cartoes" },
    { name: "relatorios" },
    { name: "assistente" },
    { name: "investimentos" },
  ],
  paths: {
    "/healthz/live": {
      get: {
        tags: ["infra"],
        summary: "Liveness — 200 sem I/O (processo vivo)",
        security: [],
        responses: { "200": semCorpo("processo vivo") },
      },
    },
    "/healthz/ready": {
      get: {
        tags: ["infra"],
        summary:
          "Readiness — SELECT 1 + PRAGMA foreign_keys pela porta do repositório",
        security: [],
        responses: {
          "200": {
            description: "banco acessível",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    status: { type: "string", const: "ok" },
                    db: { type: "string", const: "up" },
                  },
                  required: ["status", "db"],
                },
              },
            },
          },
          "503": {
            description: "banco indisponível",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    status: { type: "string", const: "degraded" },
                    db: { type: "string", const: "down" },
                  },
                  required: ["status", "db"],
                },
              },
            },
          },
        },
      },
    },
    "/auth/status": {
      get: {
        tags: ["auth"],
        summary: "Estado de configuração (público — veredito Spidey→Stark A4)",
        security: [],
        responses: { "200": ok(authStatusSchema, "{ configurado }") },
      },
    },
    "/auth/primeiro-acesso": {
      post: {
        tags: ["auth"],
        summary: "One-shot: cria usuário + categorias padrão (INC-7) e loga",
        description:
          "Só com configurado=false; corrida de dois browsers → 409 ja-configurado.",
        security: [],
        requestBody: json(primeiroAcessoSchema),
        responses: {
          "200": {
            description: "sessão criada (login automático, cookie `sessao`)",
            headers: {
              "Set-Cookie": {
                description: "sessao=<token>; HttpOnly; SameSite=Lax; Path=/",
                schema: { type: "string" },
              },
            },
            content: { "application/json": { schema: saida(sessaoSchema) } },
          },
          "400": problema("Problem400"),
          "409": problema("Problem409JaConfigurado"),
        },
      },
    },
    "/auth/login": {
      post: {
        tags: ["auth"],
        summary: "Login local (usuário + senha)",
        security: [],
        requestBody: json(loginSchema),
        responses: {
          "200": {
            description: "sessão criada (cookie `sessao`)",
            headers: {
              "Set-Cookie": {
                description: "sessao=<token>; HttpOnly; SameSite=Lax; Path=/",
                schema: { type: "string" },
              },
            },
            content: { "application/json": { schema: saida(sessaoSchema) } },
          },
          "400": problema("Problem400"),
          "401": problema("Problem401"),
        },
      },
    },
    "/auth/logout": {
      post: {
        tags: ["auth"],
        summary: "Encerra a sessão (apaga a linha + limpa o cookie)",
        responses: { "204": semCorpo("sessão encerrada"), "401": problema("Problem401") },
      },
    },
    "/auth/sessao": {
      get: {
        tags: ["auth"],
        summary: "Confirma sessão — 200 com sessão válida, 401 sem sessão",
        responses: {
          "200": ok(sessaoSchema, "sessão válida"),
          "401": problema("Problem401"),
        },
      },
    },
    "/categorias": {
      get: {
        tags: ["categorias"],
        summary: "Lista paginada de categorias",
        parameters: paramsDeQuery(listaCategoriasQuerySchema, {
          page: "página (default 1)",
          pageSize: "tamanho da página (default 100, máx 100)",
          order: "ordenação canônica (default data_desc)",
        }),
        responses: { "200": ok(listaCategoriasSchema), "401": problema("Problem401") },
      },
      post: {
        tags: ["categorias"],
        summary: "Cria categoria",
        requestBody: json(criarCategoriaSchema),
        responses: {
          "201": criado(categoriaSchema),
          "400": problema("Problem400"),
          "401": problema("Problem401"),
          "409": problema("Problem409"),
        },
      },
    },
    "/categorias/{id}": {
      // Sem GET de detalhe: a spec não define endpoint de item (só lista + PUT/DELETE).
      put: {
        tags: ["categorias"],
        summary: "Substitui a categoria",
        parameters: [paramId],
        requestBody: json(atualizarCategoriaSchema),
        responses: {
          "200": ok(categoriaSchema),
          "400": problema("Problem400"),
          "401": problema("Problem401"),
          "404": problema("Problem404"),
          "409": problema("Problem409"),
        },
      },
      delete: {
        tags: ["categorias"],
        summary: "Exclui a categoria",
        parameters: [paramId],
        responses: {
          "204": semCorpo("excluída"),
          "401": problema("Problem401"),
          "404": problema("Problem404"),
          "409": problema("Problem409"),
        },
      },
    },
    "/contas": {
      get: {
        tags: ["contas"],
        summary: "Lista paginada de contas com saldos derivados (R1)",
        description:
          "saldoDisponivelCents = base pago; saldoProjetadoCents = pago+pendente. " +
          "`?m=` NÃO existe em /contas (SPEC-TECH II §5.5).",
        parameters: paramsDeQuery(listaContasQuerySchema, {
          page: "página (default 1)",
          pageSize: "tamanho da página (default 100, máx 100)",
          order: "ordenação canônica (default data_desc)",
        }),
        responses: { "200": ok(listaContasSchema), "401": problema("Problem401") },
      },
      post: {
        tags: ["contas"],
        summary: "Cria conta (saldo inicial = ato do usuário, INC-7)",
        requestBody: json(criarContaSchema),
        responses: {
          "201": criado(contaSchema),
          "400": problema("Problem400"),
          "401": problema("Problem401"),
          "409": problema("Problem409"),
        },
      },
    },
    "/contas/{id}": {
      // Sem GET de detalhe: a spec não define endpoint de item (só lista + PUT/DELETE).
      put: {
        tags: ["contas"],
        summary: "Substitui a conta (nome, tipo, saldo inicial)",
        parameters: [paramId],
        requestBody: json(atualizarContaSchema),
        responses: {
          "200": ok(contaSchema),
          "400": problema("Problem400"),
          "401": problema("Problem401"),
          "404": problema("Problem404"),
          "409": problema("Problem409"),
        },
      },
      delete: {
        tags: ["contas"],
        summary: "Exclui a conta",
        parameters: [paramId],
        responses: {
          "204": semCorpo("excluída"),
          "401": problema("Problem401"),
          "404": problema("Problem404"),
          "409": problema("Problem409"),
        },
      },
    },
    "/lancamentos": {
      get: {
        tags: ["lancamentos"],
        summary: "Lista paginada (LancamentoListaDTO)",
        description:
          "No P0 o front não envia `m` na lista (filtro de competência nasce no P1).",
        parameters: paramsDeQuery(listaLancamentosQuerySchema, {
          page: "página (default 1)",
          pageSize: "tamanho da página (default 100, máx 100)",
          order: "ordenação canônica (default data_desc)",
          status: "pago|pendente (derivado de pago_em; `atrasado` NUNCA é filtro)",
          m: "competência AAAA-MM (opcional; P1 na lista)",
        }),
        responses: { "200": ok(listaLancamentosSchema), "401": problema("Problem401") },
      },
      post: {
        tags: ["lancamentos"],
        summary: "Cria lançamento",
        description:
          "chave_dedup/status/pagoEm nunca são entrada (§5.6, .strict()) — servidor só.",
        requestBody: json(criarLancamentoSchema),
        responses: {
          "201": criado(lancamentoListaSchema),
          "400": problema("Problem400"),
          "401": problema("Problem401"),
          "404": problema("Problem404"),
          "409": problema("Problem409"),
        },
      },
    },
    "/lancamentos/{id}": {
      // Sem GET de detalhe: a spec não define endpoint de item (só lista + PUT/DELETE).
      put: {
        tags: ["lancamentos"],
        summary: "Substitui o lançamento",
        description: "PUT de pago → 409 lancamento-pago (desfaça o pagamento antes).",
        parameters: [paramId],
        requestBody: json(atualizarLancamentoSchema),
        responses: {
          "200": ok(lancamentoListaSchema),
          "400": problema("Problem400"),
          "401": problema("Problem401"),
          "404": problema("Problem404"),
          "409": problema("Problem409LancamentoPago"),
        },
      },
      delete: {
        tags: ["lancamentos"],
        summary: "Exclui o lançamento",
        description: "DELETE de pago → 409 lancamento-pago (R2-amend).",
        parameters: [paramId],
        responses: {
          "204": semCorpo("excluído"),
          "401": problema("Problem401"),
          "404": problema("Problem404"),
          "409": problema("Problem409LancamentoPago"),
        },
      },
    },
    "/lancamentos/{id}/pagar": {
      post: {
        tags: ["lancamentos"],
        summary: "Transição pendente → pago (comando)",
        description: "Sem body (ou sem pagoEm) usa o instante atual; pagoEm opcional YYYY-MM-DD define a data efetiva do pagamento.",
        parameters: [paramId],
        requestBody: {
          required: false,
          content: {
            "application/json": { schema: entrada(pagarLancamentoBodySchema) },
          },
        },
        responses: {
          "200": ok(lancamentoListaSchema, "lançamento pago"),
          "400": problema("Problem400"),
          "401": problema("Problem401"),
          "404": problema("Problem404"),
          "409": problema("Problem409LancamentoPago"),
        },
      },
    },
    "/lancamentos/{id}/desfazer-pagamento": {
      post: {
        tags: ["lancamentos"],
        summary: "Transição pago → pendente (pré-requisito de editar pago)",
        parameters: [paramId],
        responses: {
          "200": ok(lancamentoListaSchema, "lançamento pendente"),
          "401": problema("Problem401"),
          "404": problema("Problem404"),
          "409": problema("Problem409"),
        },
      },
    },
    "/relatorios/resumo": {
      get: {
        tags: ["relatorios"],
        summary: "Resumo do mês (shape P0)",
        description:
          "Sem `m` → mês atual pelo Clock do domínio. Saldo = R1 pago; " +
          "entradas/saídas/margem = comprometido pago+pendente; atrasadosGlobais é global.",
        parameters: paramsDeQuery(resumoQuerySchema, {
          m: "competência AAAA-MM (default = mês atual)",
        }),
        responses: { "200": ok(resumoSchema), "401": problema("Problem401") },
      },
    },
    "/cartoes": {
      get: {
        tags: ["cartoes"],
        summary: "Lista paginada de cartões de crédito com limite e fatura atual derivados",
        parameters: paramsDeQuery(listaCartoesQuerySchema, {
          page: "página (default 1)",
          pageSize: "tamanho da página (default 100, máx 100)",
          order: "ordenação canônica",
        }),
        responses: { "200": ok(listaCartoesSchema), "401": problema("Problem401") },
      },
      post: {
        tags: ["cartoes"],
        summary: "Cria cartão de crédito",
        requestBody: json(criarCartaoSchema),
        responses: {
          "201": criado(cartaoSchema),
          "400": problema("Problem400"),
          "401": problema("Problem401"),
          "404": problema("Problem404"),
          "409": problema("Problem409"),
        },
      },
    },
    "/cartoes/{id}": {
      put: {
        tags: ["cartoes"],
        summary: "Atualiza cartão de crédito",
        parameters: [paramId],
        requestBody: json(atualizarCartaoSchema),
        responses: {
          "200": ok(cartaoSchema),
          "400": problema("Problem400"),
          "401": problema("Problem401"),
          "404": problema("Problem404"),
          "409": problema("Problem409"),
        },
      },
      delete: {
        tags: ["cartoes"],
        summary: "Exclui cartão de crédito",
        parameters: [paramId],
        responses: {
          "204": semCorpo("excluído"),
          "401": problema("Problem401"),
          "404": problema("Problem404"),
          "409": problema("Problem409"),
        },
      },
    },
    "/cartoes/{id}/fatura": {
      get: {
        tags: ["cartoes"],
        summary: "Resumo e lançamentos da fatura do cartão na competência",
        parameters: [
          paramId,
          ...paramsDeQuery(faturaQuerySchema, { m: "competência AAAA-MM" }),
        ],
        responses: {
          "200": ok(faturaResumoSchema),
          "401": problema("Problem401"),
          "404": problema("Problem404"),
        },
      },
    },
    "/cartoes/{id}/faturas/{m}/pagar": {
      post: {
        tags: ["cartoes"],
        summary: "Quita todos os lançamentos pendentes da fatura",
        parameters: [
          paramId,
          {
            name: "m",
            in: "path" as const,
            required: true,
            schema: (entrada(cartaoCompetenciaParamSchema) as { properties: Record<string, unknown> })
              .properties.m as Record<string, unknown>,
          },
        ],
        requestBody: json(pagarFaturaSchema),
        responses: {
          "200": ok(faturaResumoSchema),
          "401": problema("Problem401"),
          "404": problema("Problem404"),
          "409": problema("Problem409"),
        },
      },
    },
    "/cartoes/{id}/faturas/{m}/desfazer-pagamento": {
      post: {
        tags: ["cartoes"],
        summary: "Desfaz o pagamento da fatura",
        parameters: [
          paramId,
          {
            name: "m",
            in: "path" as const,
            required: true,
            schema: (entrada(cartaoCompetenciaParamSchema) as { properties: Record<string, unknown> })
              .properties.m as Record<string, unknown>,
          },
        ],
        responses: {
          "200": ok(faturaResumoSchema),
          "401": problema("Problem401"),
          "404": problema("Problem404"),
          "409": problema("Problem409"),
        },
      },
    },
    "/cartoes/{id}/importacoes/previa": {
      post: {
        tags: ["cartoes"],
        summary: "Prévia de importação de fatura (.pdf ou .xlsx)",
        parameters: [paramId],
        responses: {
          "200": ok(previaImportacaoRespostaSchema),
          "400": problema("Problem400"),
          "401": problema("Problem401"),
          "404": problema("Problem404"),
          "422": problema("Problem400"),
        },
      },
    },
    "/cartoes/{id}/importacoes/confirmar": {
      post: {
        tags: ["cartoes"],
        summary: "Confirma e grava os itens revisados da fatura",
        parameters: [paramId],
        requestBody: json(confirmarImportacaoSchema),
        responses: {
          "201": criado(resultadoImportacaoSchema),
          "400": problema("Problem400"),
          "401": problema("Problem401"),
          "404": problema("Problem404"),
        },
      },
    },
    "/assistente/radar": {
      get: {
        tags: ["assistente"],
        summary: "Radar financeiro (atrasados, vencendo em 7 dias, faturas fechadas, importações faltantes)",
        responses: {
          "200": ok(radarRespostaSchema),
          "401": problema("Problem401"),
        },
      },
    },
    "/assistente/conversas": {
      get: {
        tags: ["assistente"],
        summary: "Lista conversas do assistente de IA do usuário",
        responses: {
          "200": ok(listaConversasSchema),
          "401": problema("Problem401"),
        },
      },
      post: {
        tags: ["assistente"],
        summary: "Cria nova conversa com o assistente de IA",
        requestBody: json(criarConversaBodySchema),
        responses: {
          "201": criado(criarConversaRespostaSchema),
          "400": problema("Problem400"),
          "401": problema("Problem401"),
          "403": problema("Problem403"),
        },
      },
    },
    "/assistente/conversas/{id}": {
      get: {
        tags: ["assistente"],
        summary: "Detalhes da conversa com mensagens e propostas HITL",
        parameters: [paramId],
        responses: {
          "200": ok(conversaDetalheSchema),
          "401": problema("Problem401"),
          "404": problema("Problem404"),
        },
      },
      delete: {
        tags: ["assistente"],
        summary: "Remove conversa do assistente de IA",
        parameters: [paramId],
        responses: {
          "204": semCorpo("conversa removida"),
          "401": problema("Problem401"),
          "403": problema("Problem403"),
          "404": problema("Problem404"),
        },
      },
    },
    "/assistente/conversas/{id}/mensagens": {
      post: {
        tags: ["assistente"],
        summary: "Envia mensagem ao assistente de IA e executa turno com tools",
        parameters: [paramId],
        requestBody: json(enviarMensagemSchema),
        responses: {
          "200": ok(turnoAssistenteRespostaSchema),
          "400": problema("Problem400"),
          "401": problema("Problem401"),
          "403": problema("Problem403"),
          "404": problema("Problem404"),
          "429": problema("Problem429"),
          "503": problema("Problem503"),
          "504": problema("Problem504"),
        },
      },
    },
    "/assistente/conversas/{id}/mensagens/stream": {
      post: {
        tags: ["assistente"],
        summary:
          "Envia mensagem e transmite o turno em NDJSON (eventos progresso/final/erro)",
        parameters: [paramId],
        requestBody: json(enviarMensagemSchema),
        responses: {
          "200": {
            description:
              "Stream NDJSON — uma linha JSON por evento (progresso, final ou erro)",
            content: {
              "application/x-ndjson": {
                schema: saida(eventoAssistenteStreamSchema),
              },
            },
          },
          "400": problema("Problem400"),
          "401": problema("Problem401"),
          "403": problema("Problem403"),
          "404": problema("Problem404"),
          "429": problema("Problem429"),
          "503": problema("Problem503"),
          "504": problema("Problem504"),
        },
      },
    },
    "/assistente/propostas/{id}/confirmar": {
      post: {
        tags: ["assistente"],
        summary:
          "Confirma e executa uma proposta HITL pendente (payload editado opcional)",
        parameters: [paramId],
        requestBody: {
          required: false,
          content: {
            "application/json": { schema: entrada(confirmarPropostaBodySchema) },
          },
        },
        responses: {
          "200": ok(confirmarPropostaRespostaSchema),
          "400": problema("Problem400"),
          "401": problema("Problem401"),
          "403": problema("Problem403"),
          "404": problema("Problem404"),
          "409": problema("Problem409"),
          "410": problema("Problem410"),
          "422": problema("Problem400"),
        },
      },
    },
    "/assistente/propostas/{id}/cancelar": {
      post: {
        tags: ["assistente"],
        summary: "Cancela uma proposta HITL pendente",
        parameters: [paramId],
        responses: {
          "200": ok(cancelarPropostaRespostaSchema),
          "401": problema("Problem401"),
          "403": problema("Problem403"),
          "404": problema("Problem404"),
          "409": problema("Problem409"),
          "410": problema("Problem410"),
        },
      },
    },
    "/investimentos/carteira": {
      get: {
        tags: ["investimentos"],
        summary: "Posição consolidada, rentabilidade e alocação da carteira",
        responses: {
          "200": ok(resumoCarteiraSchema),
          "401": problema("Problem401"),
        },
      },
    },
    "/investimentos/risco": {
      get: {
        tags: ["investimentos"],
        summary: "Análise quantitativa de risco da carteira (VaR, CVaR, Sharpe, Sortino, Drawdown, Beta, HHI, FGC, Reserva)",
        parameters: paramsDeQuery(riscoQuerySchema, {
          janela: "janela de análise (6m | 12m | 24m)",
        }),
        responses: {
          "200": ok(relatorioRiscoSchema),
          "400": problema("Problem400"),
          "401": problema("Problem401"),
        },
      },
    },
    "/investimentos/ativos": {
      get: {
        tags: ["investimentos"],
        summary: "Lista paginada de ativos cadastrados na carteira",
        parameters: paramsDeQuery(paginacaoQuerySchema, {
          page: "página (default 1)",
          pageSize: "tamanho da página (default 100, máx 100)",
          order: "ordenação canônica",
        }),
        responses: {
          "200": ok(listaAtivosSchema),
          "401": problema("Problem401"),
        },
      },
      post: {
        tags: ["investimentos"],
        summary: "Cadastra um ativo na carteira",
        requestBody: json(criarAtivoSchema),
        responses: {
          "201": criado(ativoCarteiraSchema),
          "400": problema("Problem400"),
          "401": problema("Problem401"),
          "409": problema("Problem409"),
        },
      },
    },
    "/investimentos/ativos/{id}": {
      put: {
        tags: ["investimentos"],
        summary: "Atualiza os dados de um ativo da carteira",
        parameters: [paramId],
        requestBody: json(atualizarAtivoSchema),
        responses: {
          "200": ok(ativoCarteiraSchema),
          "400": problema("Problem400"),
          "401": problema("Problem401"),
          "404": problema("Problem404"),
          "409": problema("Problem409"),
        },
      },
      delete: {
        tags: ["investimentos"],
        summary: "Remove um ativo e suas operações da carteira",
        parameters: [paramId],
        responses: {
          "204": semCorpo("ativo removido"),
          "401": problema("Problem401"),
          "404": problema("Problem404"),
        },
      },
    },
    "/investimentos/operacoes": {
      get: {
        tags: ["investimentos"],
        summary: "Lista paginada de operações de investimento",
        parameters: paramsDeQuery(listaOperacoesQuerySchema, {
          page: "página (default 1)",
          pageSize: "tamanho da página (default 100, máx 100)",
          order: "ordenação canônica (default data_desc)",
          ativoId: "filtrar por ativo",
          tipo: "filtrar por tipo de operação",
          dataInicio: "data inicial AAAA-MM-DD",
          dataFim: "data final AAAA-MM-DD",
        }),
        responses: {
          "200": ok(listaOperacoesSchema),
          "400": problema("Problem400"),
          "401": problema("Problem401"),
        },
      },
      post: {
        tags: ["investimentos"],
        summary: "Registra uma operação de investimento",
        requestBody: json(criarOperacaoSchema),
        responses: {
          "201": criado(operacaoInvestimentoSchema),
          "400": problema("Problem400"),
          "401": problema("Problem401"),
          "404": problema("Problem404"),
        },
      },
    },
    "/investimentos/operacoes/{id}": {
      delete: {
        tags: ["investimentos"],
        summary: "Remove uma operação de investimento",
        parameters: [paramId],
        responses: {
          "204": semCorpo("operação removida"),
          "401": problema("Problem401"),
          "404": problema("Problem404"),
        },
      },
    },
    "/investimentos/sincronizar": {
      post: {
        tags: ["investimentos"],
        summary: "Sincroniza séries macro (BCB/Olinda/Ibovespa) e cotações dos ativos da carteira",
        responses: {
          "200": ok(resultadoSincronizacaoSchema),
          "401": problema("Problem401"),
          "503": problema("Problem503"),
        },
      },
    },
    "/api.yaml": {
      get: {
        tags: ["infra"],
        summary: "Este documento (yaml cru)",
        security: [],
        responses: {
          "200": {
            description: "openapi.yaml",
            content: { "application/yaml": { schema: { type: "string" } } },
          },
        },
      },
    },
    "/api/docs": {
      get: {
        tags: ["infra"],
        summary: "Swagger UI",
        security: [],
        responses: {
          "200": {
            description: "HTML do Swagger UI",
            content: { "text/html": { schema: { type: "string" } } },
          },
        },
      },
    },
  },
  components: {
    securitySchemes: {
      sessao: {
        type: "apiKey",
        in: "cookie",
        name: "sessao",
        description:
          "Cookie HttpOnly + SameSite=Lax (SPEC-TECH II §9); TTL 7 dias; JWT em localStorage recusado.",
      },
    },
    schemas: {
      AuthStatus: saida(authStatusSchema),
      PrimeiroAcesso: entrada(primeiroAcessoSchema),
      Login: entrada(loginSchema),
      Sessao: saida(sessaoSchema),
      Categoria: saida(categoriaSchema),
      CriarCategoria: entrada(criarCategoriaSchema),
      AtualizarCategoria: entrada(atualizarCategoriaSchema),
      ListaCategorias: saida(listaCategoriasSchema),
      Conta: saida(contaSchema),
      CriarConta: entrada(criarContaSchema),
      AtualizarConta: entrada(atualizarContaSchema),
      ListaContas: saida(listaContasSchema),
      Lancamento: saida(lancamentoListaSchema),
      CriarLancamento: entrada(criarLancamentoSchema),
      AtualizarLancamento: entrada(atualizarLancamentoSchema),
      ListaLancamentos: saida(listaLancamentosSchema),
      Resumo: saida(resumoSchema),
      Cartao: saida(cartaoSchema),
      CriarCartao: entrada(criarCartaoSchema),
      AtualizarCartao: entrada(atualizarCartaoSchema),
      ListaCartoes: saida(listaCartoesSchema),
      FaturaResumo: saida(faturaResumoSchema),
      PagarFatura: entrada(pagarFaturaSchema),
      PreviaImportacaoResposta: saida(previaImportacaoRespostaSchema),
      ConfirmarImportacao: entrada(confirmarImportacaoSchema),
      ResultadoImportacao: saida(resultadoImportacaoSchema),
      RadarResposta: saida(radarRespostaSchema),
      CriarConversa: entrada(criarConversaBodySchema),
      ConversaResumo: saida(criarConversaRespostaSchema),
      ListaConversas: saida(listaConversasSchema),
      ConversaDetalhe: saida(conversaDetalheSchema),
      EnviarMensagem: entrada(enviarMensagemSchema),
      TurnoAssistenteResposta: saida(turnoAssistenteRespostaSchema),
      EventoAssistenteStream: saida(eventoAssistenteStreamSchema),
      PropostaHitl: saida(propostaHitlSchema),
      ConfirmarPropostaBody: entrada(confirmarPropostaBodySchema),
      ConfirmarPropostaResposta: saida(confirmarPropostaRespostaSchema),
      CancelarPropostaResposta: saida(cancelarPropostaRespostaSchema),
      AtivoCarteira: saida(ativoCarteiraSchema),
      CriarAtivo: entrada(criarAtivoSchema),
      AtualizarAtivo: entrada(atualizarAtivoSchema),
      ListaAtivos: saida(listaAtivosSchema),
      OperacaoInvestimento: saida(operacaoInvestimentoSchema),
      CriarOperacao: entrada(criarOperacaoSchema),
      ListaOperacoes: saida(listaOperacoesSchema),
      ResumoCarteira: saida(resumoCarteiraSchema),
      RelatorioRisco: saida(relatorioRiscoSchema),
      ResultadoSincronizacao: saida(resultadoSincronizacaoSchema),
      Problem: saida(problemSchema),
      CodigoProblema: saida(codigoProblemaSchema),
    },
    responses: {
      Problem400: {
        description: "Shape inválido (RFC 9457; errors[] campo-a-campo)",
        content: { "application/problem+json": { schema: saida(problemSchema) } },
      },
      Problem401: {
        description:
          "Sem sessão ou credenciais inválidas — genérico, sem enumerar usuário",
        content: { "application/problem+json": { schema: saida(problemSchema) } },
      },
      Problem403: {
        description: "Acesso proibido (ex.: validação de origem)",
        content: { "application/problem+json": { schema: saida(problemSchema) } },
      },
      Problem404: {
        description: "Recurso inexistente",
        content: { "application/problem+json": { schema: saida(problemSchema) } },
      },
      Problem409: {
        description: "Conflito de précondição (code opcional, enum fechado)",
        content: { "application/problem+json": { schema: saida(problemSchema) } },
      },
      Problem410: {
        description: "Recurso expirado (ex.: proposta HITL expirada)",
        content: { "application/problem+json": { schema: saida(problemSchema) } },
      },
      Problem429: {
        description: "Limite ou cota excedida",
        content: { "application/problem+json": { schema: saida(problemSchema) } },
      },
      Problem503: {
        description: "Serviço dependente indisponível",
        content: { "application/problem+json": { schema: saida(problemSchema) } },
      },
      Problem504: {
        description: "Tempo limite esgotado em serviço dependente",
        content: { "application/problem+json": { schema: saida(problemSchema) } },
      },
      Problem409JaConfigurado: {
        description: "Primeiro acesso já executado (corrida de dois browsers)",
        content: {
          "application/problem+json": {
            schema: {
              ...saida(problemSchema),
              properties: {
                ...(saida(problemSchema) as { properties: Record<string, unknown> })
                  .properties,
                code: { type: "string", const: "ja-configurado" },
              },
            },
          },
        },
      },
      Problem409LancamentoPago: {
        description: "Lançamento pago não pode ser editado — desfaça o pagamento",
        content: {
          "application/problem+json": {
            schema: {
              ...saida(problemSchema),
              properties: {
                ...(saida(problemSchema) as { properties: Record<string, unknown> })
                  .properties,
                code: { type: "string", const: "lancamento-pago" },
              },
            },
          },
        },
      },
    },
  },
  security: [autenticado],
};

// Prefixo `/api` global (main.ts setGlobalPrefix): só /healthz/*, /api.yaml e
// /api/docs vivem fora do prefixo — os demais paths saem já com /api, para o
// yaml bater com a rota real (D9, revisão T3).
const sobPrefixo = (path: string): boolean =>
  !path.startsWith("/healthz") &&
  !path.startsWith("/api.yaml") &&
  !path.startsWith("/api/docs");

const docComPrefixo = {
  ...doc,
  paths: Object.fromEntries(
    Object.entries(doc.paths).map(([caminhoPath, operacao]) => [
      sobPrefixo(caminhoPath) ? `/api${caminhoPath}` : caminhoPath,
      operacao,
    ]),
  ),
};

const caminho = resolve(raiz, "openapi.yaml");
writeFileSync(caminho, stringify(docComPrefixo), "utf8");
console.log(`openapi.yaml gerado em ${caminho}`);
