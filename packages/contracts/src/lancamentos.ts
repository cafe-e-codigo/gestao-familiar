/**
 * Lançamentos — SPEC-TECH Seção II §5.4 (`LancamentoListaDTO` publicado),
 * §5.5 (`?m=`), §5.6 (`chave_dedup` servidor-só, ABSENTO da entrada),
 * §5.7 (enum `tipo` desde o P0) e §8 (CRUD + pagar/desfazer-pagamento).
 */
import { z } from "zod";
import {
  centavosSchema,
  dataSchema,
  paginacaoQuerySchema,
  paginaSchema,
  referenciaSchema,
  statusLancamentoSchema,
} from "./common.js";

export const tipoLancamentoSchema = z.enum(["entrada", "saida", "transferencia"]);
export const repeticaoLancamentoSchema = z.enum(["unico", "recorrente", "parcelado"]);
export const modoValorParceladoSchema = z.enum(["total", "parcela"]);
export const escopoSerieSchema = z.enum(["unico", "proximos"]);

const corpoLancamento = {
  tipo: tipoLancamentoSchema,
  descricao: z.string().trim().min(1, "obrigatório").max(120),
  valorCents: centavosSchema.refine((v) => v > 0, "valor deve ser maior que zero"),
  data: dataSchema,
  dataVencimento: dataSchema.optional(),
  contaId: z.number().int().positive(),
  categoriaId: z.number().int().positive(),
  /** Obrigatório e ≠ conta de origem quando `tipo = transferencia` (DDL CHECK III §2.2). */
  contaDestinoId: z.number().int().positive().nullable().optional(),
} as const;

function validarTransferencia(
  valor: { tipo: z.infer<typeof tipoLancamentoSchema>; contaId: number; contaDestinoId?: number | null },
  ctx: z.RefinementCtx,
): void {
  if (valor.tipo === "transferencia") {
    if (valor.contaDestinoId == null) {
      ctx.addIssue({
        code: "custom",
        path: ["contaDestinoId"],
        message: "obrigatório para transferência",
      });
    } else if (valor.contaDestinoId === valor.contaId) {
      ctx.addIssue({
        code: "custom",
        path: ["contaDestinoId"],
        message: "deve ser diferente da conta de origem",
      });
    }
  } else if (valor.contaDestinoId != null) {
    ctx.addIssue({
      code: "custom",
      path: ["contaDestinoId"],
      message: "só existe em transferência",
    });
  }
}

/** `POST /lancamentos` — `.strict()`: `chave_dedup`/`status`/`pagoEm` nunca são entrada (§5.6). */
export const criarLancamentoSchema = z
  .object({
    ...corpoLancamento,
    jaPago: z.boolean().optional(),
    repeticao: repeticaoLancamentoSchema.optional(),
    quantidadeRepeticoes: z.number().int().min(2, "mínimo de 2 vezes").max(120, "máximo de 120 vezes").optional(),
    modoValorParcelado: modoValorParceladoSchema.optional(),
  })
  .strict()
  .superRefine((valor, ctx) => {
    validarTransferencia(valor, ctx);
    const repeticao = valor.repeticao ?? "unico";
    if (repeticao === "unico") {
      if (valor.quantidadeRepeticoes != null) {
        ctx.addIssue({
          code: "custom",
          path: ["quantidadeRepeticoes"],
          message: "só se aplica a lançamento recorrente ou parcelado",
        });
      }
      if (valor.modoValorParcelado != null) {
        ctx.addIssue({
          code: "custom",
          path: ["modoValorParcelado"],
          message: "só se aplica a lançamento parcelado",
        });
      }
      return;
    }

    if (valor.quantidadeRepeticoes == null) {
      ctx.addIssue({
        code: "custom",
        path: ["quantidadeRepeticoes"],
        message: "informe a quantidade de vezes (2 a 120)",
      });
    }

    if (repeticao === "recorrente" && valor.modoValorParcelado != null) {
      ctx.addIssue({
        code: "custom",
        path: ["modoValorParcelado"],
        message: "só se aplica a lançamento parcelado",
      });
    }

    if (repeticao === "parcelado") {
      if (valor.tipo === "transferencia") {
        ctx.addIssue({
          code: "custom",
          path: ["repeticao"],
          message: "transferência não pode ser parcelada",
        });
      }
      const modo = valor.modoValorParcelado ?? "total";
      if (
        modo === "total" &&
        valor.quantidadeRepeticoes != null &&
        valor.valorCents < valor.quantidadeRepeticoes
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["valorCents"],
          message: "valor total deve ser de pelo menos 1 centavo por parcela",
        });
      }
    }
  });

/** `PUT /lancamentos/:id` — PUT completo; pago entra em 409 (R2-amend, regra de domínio). */
export const atualizarLancamentoSchema = z
  .object({
    ...corpoLancamento,
    escopo: escopoSerieSchema.optional(),
  })
  .strict()
  .superRefine((valor, ctx) => {
    validarTransferencia(valor, ctx);
  });

export const excluirLancamentoQuerySchema = z.object({
  escopo: escopoSerieSchema.optional(),
});

/** `POST /lancamentos/:id/pagar` — body opcional com data efetiva do pagamento (YYYY-MM-DD). */
export const pagarLancamentoBodySchema = z
  .object({
    pagoEm: dataSchema.optional(),
  })
  .strict();

/**
 * `GET /lancamentos` — §5.4/§5.5: `page, pageSize, status, order, m`.
 * No P0 o front NÃO envia `m` na lista (veredito do Lex, rodada3:53 — filtro nasce no P1).
 */
export const listaLancamentosQuerySchema = paginacaoQuerySchema.extend({
  status: statusLancamentoSchema.optional(),
  tipo: tipoLancamentoSchema.optional(),
  m: z
    .string()
    .regex(/^(20\d{2})-(0[1-9]|1[0-2])$/, "competência no formato AAAA-MM")
    .optional(),
  contaId: z.coerce.number().int().positive().optional(),
  incluirItensCartao: z.enum(["true", "false"]).optional(),
});

export const faturaAgrupadaSchema = z.object({
  cartaoId: z.number().int().positive(),
  cartaoNome: z.string(),
  competencia: z.string(),
  quantidadeItens: z.number().int().positive(),
});

/**
 * `LancamentoListaDTO` — shape publicado em SPEC-TECH §5.4 (review-tech C2).
 * `status` derivado no servidor (`pago_em IS NULL`); `contaDestino` ≠ null só em transferência.
 */
export const lancamentoListaSchema = z.object({
  id: z.number().int(),
  tipo: tipoLancamentoSchema,
  descricao: z.string(),
  valorCents: centavosSchema,
  data: dataSchema,
  dataVencimento: dataSchema.nullable().optional(),
  status: statusLancamentoSchema,
  pagoEm: z.iso.datetime().nullable(),
  conta: referenciaSchema,
  contaDestino: referenciaSchema.nullable(),
  categoria: referenciaSchema,
  recorrente: z.boolean().optional(),
  parcelaAtual: z.number().int().positive().nullable().optional(),
  parcelaTotal: z.number().int().positive().nullable().optional(),
  serieId: z.string().nullable().optional(),
  faturaAgrupada: faturaAgrupadaSchema.nullable().optional(),
});

export const listaLancamentosSchema = paginaSchema(lancamentoListaSchema);

export type TipoLancamento = z.infer<typeof tipoLancamentoSchema>;
export type RepeticaoLancamento = z.infer<typeof repeticaoLancamentoSchema>;
export type ModoValorParcelado = z.infer<typeof modoValorParceladoSchema>;
export type EscopoSerie = z.infer<typeof escopoSerieSchema>;
export type CriarLancamento = z.infer<typeof criarLancamentoSchema>;
export type AtualizarLancamento = z.infer<typeof atualizarLancamentoSchema>;
export type ExcluirLancamentoQuery = z.infer<typeof excluirLancamentoQuerySchema>;
export type PagarLancamentoBody = z.infer<typeof pagarLancamentoBodySchema>;
export type ListaLancamentosQuery = z.infer<typeof listaLancamentosQuerySchema>;
export type FaturaAgrupada = z.infer<typeof faturaAgrupadaSchema>;
export type LancamentoLista = z.infer<typeof lancamentoListaSchema>;
export type ListaLancamentos = z.infer<typeof listaLancamentosSchema>;
