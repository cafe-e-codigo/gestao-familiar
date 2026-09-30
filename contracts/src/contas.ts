/**
 * Contas — SPEC-TECH Seção II §8 (`GET/POST /contas`, `PUT/DELETE /contas/:id`)
 * + R1/PROD: saldo derivado por conta (`saldoDisponivelCents` = base pago;
 * `saldoProjetadoCents` = pago+pendente).
 */
import { z } from "zod";
import { centavosSchema, paginacaoQuerySchema, paginaSchema } from "./common";

/** Tipo de conta (domínio Zod — DDL III §2.2: corrente|poupanca|cartao|dinheiro, sem CHECK). */
export const tipoContaSchema = z.enum(["corrente", "poupanca", "cartao", "dinheiro"]);

const nomeSchema = z.string().trim().min(1, "obrigatório").max(60);

/** `POST /contas` — aceita saldo inicial (§8); chave não declarada rejeitada (§6.1). */
export const criarContaSchema = z
  .object({
    nome: nomeSchema,
    tipo: tipoContaSchema,
    saldoInicialCents: centavosSchema.default(0),
  })
  .strict();

/** `PUT /contas/:id` — substituição completa (PUT). */
export const atualizarContaSchema = z
  .object({
    nome: nomeSchema,
    tipo: tipoContaSchema,
    saldoInicialCents: centavosSchema,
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
});

/** `GET /contas` — lista paginada (§5.4); `?m=` NÃO existe em `/contas` (§5.5). */
export const listaContasQuerySchema = paginacaoQuerySchema;
export const listaContasSchema = paginaSchema(contaSchema);

export type ListaContasQuery = z.infer<typeof listaContasQuerySchema>;

export type TipoConta = z.infer<typeof tipoContaSchema>;
export type CriarConta = z.infer<typeof criarContaSchema>;
export type AtualizarConta = z.infer<typeof atualizarContaSchema>;
export type Conta = z.infer<typeof contaSchema>;
export type ListaContas = z.infer<typeof listaContasSchema>;
