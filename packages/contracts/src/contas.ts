/**
 * Contas — SPEC-TECH Seção II §8 (`GET/POST /contas`, `PUT/DELETE /contas/:id`)
 * + R1/PROD: saldo derivado por conta (`saldoDisponivelCents` = base pago;
 * `saldoProjetadoCents` = pago+pendente).
 */
import { z } from "zod";
import {
  centavosSchema,
  dataSchema,
  paginacaoQuerySchema,
  paginaSchema,
  statusLancamentoSchema,
} from "./common.js";
import { faturaAgrupadaSchema, tipoLancamentoSchema } from "./lancamentos.js";

/** Tipo de conta (domínio Zod — DDL III §2.2: corrente|poupanca|cartao|dinheiro, sem CHECK). */
export const tipoContaSchema = z.enum(["corrente", "poupanca", "cartao", "dinheiro"]);

const nomeSchema = z.string().trim().min(1, "obrigatório").max(60);

/** `POST /contas` — aceita saldo inicial (§8); chave não declarada rejeitada (§6.1). */
export const criarContaSchema = z
  .object({
    nome: nomeSchema,
    tipo: tipoContaSchema,
    saldoInicialCents: centavosSchema.default(0),
    principal: z.boolean().optional(),
  })
  .strict();

/** `PUT /contas/:id` — substituição completa (PUT). */
export const atualizarContaSchema = z
  .object({
    nome: nomeSchema,
    tipo: tipoContaSchema,
    saldoInicialCents: centavosSchema,
    principal: z.boolean().optional(),
  })
  .strict();

/** Item de conta (listas e detalhe — os 2 saldos derivados vêm do servidor, R1). */
export const contaSchema = z.object({
  id: z.number().int(),
  nome: z.string(),
  tipo: tipoContaSchema,
  saldoInicialCents: centavosSchema,
  saldoDisponivelCents: centavosSchema,
  saldoProjetadoCents: centavosSchema,
  principal: z.boolean(),
});

/** `GET /contas` — lista paginada (§5.4); `?m=` NÃO existe em `/contas` (§5.5). */
export const listaContasQuerySchema = paginacaoQuerySchema;
export const listaContasSchema = paginaSchema(contaSchema);

export const statusExtratoSchema = z.enum(["todos", "pago", "pendente"]);
export const formatoExportacaoExtratoSchema = z.enum(["ofx", "xlsx", "csv", "pdf"]);

const camposExtratoQuery = {
  m: z
    .string()
    .regex(/^(20\d{2})-(0[1-9]|1[0-2])$/, "competência no formato AAAA-MM")
    .optional(),
  dataInicio: dataSchema.optional(),
  dataFim: dataSchema.optional(),
  status: statusExtratoSchema.default("todos"),
  tipo: tipoLancamentoSchema.optional(),
} as const;

function validarQueryExtrato(
  valor: { m?: string; dataInicio?: string; dataFim?: string },
  ctx: z.RefinementCtx,
): void {
  const temPeriodo = valor.dataInicio !== undefined || valor.dataFim !== undefined;
  if (valor.m !== undefined && temPeriodo) {
    ctx.addIssue({
      code: "custom",
      path: ["m"],
      message: "informe competência (m) ou período (dataInicio/dataFim), não ambos",
    });
    return;
  }
  if ((valor.dataInicio === undefined) !== (valor.dataFim === undefined)) {
    ctx.addIssue({
      code: "custom",
      path: [valor.dataInicio === undefined ? "dataInicio" : "dataFim"],
      message: "informe dataInicio e dataFim juntos",
    });
    return;
  }
  if (valor.dataInicio !== undefined && valor.dataFim !== undefined) {
    if (valor.dataInicio > valor.dataFim) {
      ctx.addIssue({
        code: "custom",
        path: ["dataFim"],
        message: "dataFim deve ser maior ou igual a dataInicio",
      });
      return;
    }
    const msInicio = Date.parse(`${valor.dataInicio}T00:00:00Z`);
    const msFim = Date.parse(`${valor.dataFim}T00:00:00Z`);
    const dias = Math.round((msFim - msInicio) / 86_400_000);
    if (dias > 1827) {
      ctx.addIssue({
        code: "custom",
        path: ["dataFim"],
        message: "período máximo permitido é de 5 anos",
      });
    }
  }
}

export const extratoContaQuerySchema = z.object(camposExtratoQuery).superRefine(validarQueryExtrato);

export const exportarExtratoQuerySchema = z
  .object({
    ...camposExtratoQuery,
    formato: formatoExportacaoExtratoSchema,
  })
  .superRefine(validarQueryExtrato);

export const movimentoExtratoSchema = z.object({
  id: z.number().int(),
  data: dataSchema,
  dataEfetiva: dataSchema,
  dataVencimento: dataSchema.nullable(),
  tipo: tipoLancamentoSchema,
  descricao: z.string(),
  categoriaNome: z.string(),
  status: statusLancamentoSchema,
  pagoEm: z.iso.datetime().nullable(),
  valorCents: centavosSchema,
  valorAssinadoCents: centavosSchema,
  saldoAposCents: centavosSchema,
  contaContraparteNome: z.string().nullable(),
  recorrente: z.boolean(),
  parcelaAtual: z.number().int().positive().nullable(),
  parcelaTotal: z.number().int().positive().nullable(),
  faturaAgrupada: faturaAgrupadaSchema.nullable().optional(),
});

export const extratoContaSchema = z.object({
  conta: contaSchema,
  periodo: z.object({
    modo: z.enum(["mes", "periodo"]),
    m: z.string().nullable(),
    dataInicio: dataSchema,
    dataFim: dataSchema,
  }),
  filtros: z.object({
    status: statusExtratoSchema,
    tipo: tipoLancamentoSchema.nullable(),
  }),
  resumo: z.object({
    saldoAnteriorCents: centavosSchema,
    totalEntradasCents: centavosSchema,
    totalSaidasCents: centavosSchema,
    resultadoPeriodoCents: centavosSchema,
    saldoFinalCents: centavosSchema,
    quantidadeMovimentos: z.number().int().nonnegative(),
  }),
  movimentos: z.array(movimentoExtratoSchema),
});

export const fonteImportacaoExtratoSchema = z.enum(["ofx", "csv", "xlsx"]);

export const classificacaoPreviaExtratoSchema = z.enum([
  "novo",
  "duplicado",
  "possivel_duplicata_manual",
  "pagamento_fatura",
]);

export const matchLancamentoExtratoSchema = z.object({
  id: z.number().int().positive(),
  descricao: z.string(),
  data: dataSchema,
  valorCents: centavosSchema,
  status: z.enum(["pago", "pendente"]),
});

export const matchFaturaExtratoSchema = z.object({
  cartaoId: z.number().int().positive(),
  cartaoNome: z.string(),
  competencia: z.string(),
  valorCents: centavosSchema,
  paga: z.boolean(),
});

export const itemPreviaExtratoSchema = z.object({
  chaveDedup: z.string(),
  data: dataSchema,
  tipo: z.enum(["entrada", "saida"]),
  descricao: z.string(),
  valorCents: centavosSchema,
  categoriaSugeridaId: z.number().int().positive(),
  duplicado: z.boolean(),
  classificacao: classificacaoPreviaExtratoSchema,
  matchExistente: matchLancamentoExtratoSchema.nullable().optional(),
  matchFatura: matchFaturaExtratoSchema.nullable().optional(),
});

export const previaImportacaoExtratoSchema = z.object({
  arquivoHash: z.string(),
  arquivoNome: z.string(),
  fonte: fonteImportacaoExtratoSchema,
  totalLidos: z.number().int().nonnegative(),
  totalDuplicados: z.number().int().nonnegative(),
  totalConciliaveis: z.number().int().nonnegative().optional(),
  totalFaturasCartao: z.number().int().nonnegative().optional(),
  saldoExtratoCents: centavosSchema.nullable(),
  itens: z.array(itemPreviaExtratoSchema),
});

export const confirmarImportacaoExtratoSchema = z
  .object({
    arquivoHash: z.string().min(1),
    arquivoNome: z.string().min(1),
    fonte: fonteImportacaoExtratoSchema,
    jaPago: z.boolean().default(true),
    itens: z
      .array(
        z.object({
          chaveDedup: z.string().min(1),
          data: dataSchema,
          tipo: z.enum(["entrada", "saida"]),
          descricao: z.string().trim().min(1).max(120),
          valorCents: centavosSchema.refine((v) => v > 0, "valor deve ser maior que zero"),
          categoriaId: z.number().int().positive(),
          conciliarComId: z.number().int().positive().optional(),
        }),
      )
      .min(1, "selecione ao menos 1 lançamento para importar"),
  })
  .strict();

export const resultadoImportacaoExtratoSchema = z.object({
  importados: z.number().int().nonnegative(),
  conciliados: z.number().int().nonnegative().optional(),
  ignoradosDuplicados: z.number().int().nonnegative(),
  totalEntradasCents: centavosSchema,
  totalSaidasCents: centavosSchema,
});

export type ListaContasQuery = z.infer<typeof listaContasQuerySchema>;

export type TipoConta = z.infer<typeof tipoContaSchema>;
export type CriarConta = z.infer<typeof criarContaSchema>;
export type AtualizarConta = z.infer<typeof atualizarContaSchema>;
export type Conta = z.infer<typeof contaSchema>;
export type ListaContas = z.infer<typeof listaContasSchema>;
export type StatusExtrato = z.infer<typeof statusExtratoSchema>;
export type FormatoExportacaoExtrato = z.infer<typeof formatoExportacaoExtratoSchema>;
export type ExtratoContaQuery = z.infer<typeof extratoContaQuerySchema>;
export type ExportarExtratoQuery = z.infer<typeof exportarExtratoQuerySchema>;
export type MovimentoExtrato = z.infer<typeof movimentoExtratoSchema>;
export type ExtratoConta = z.infer<typeof extratoContaSchema>;
export type FonteImportacaoExtrato = z.infer<typeof fonteImportacaoExtratoSchema>;
export type ClassificacaoPreviaExtrato = z.infer<typeof classificacaoPreviaExtratoSchema>;
export type MatchLancamentoExtrato = z.infer<typeof matchLancamentoExtratoSchema>;
export type MatchFaturaExtrato = z.infer<typeof matchFaturaExtratoSchema>;
export type ItemPreviaExtrato = z.infer<typeof itemPreviaExtratoSchema>;
export type PreviaImportacaoExtrato = z.infer<typeof previaImportacaoExtratoSchema>;
export type ConfirmarImportacaoExtrato = z.infer<typeof confirmarImportacaoExtratoSchema>;
export type ResultadoImportacaoExtrato = z.infer<typeof resultadoImportacaoExtratoSchema>;
