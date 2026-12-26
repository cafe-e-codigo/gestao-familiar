/**
 * Categorias — SPEC-TECH Seção II §8 (CRUD) + INC-7 (seed nasce no primeiro-acesso).
 * Ícone/cor são apresentação do front, não campo do contrato (SPEC-UI §2.5 `/categorias`).
 */
import { z } from "zod";
import { paginacaoQuerySchema, paginaSchema } from "./common.js";

const nomeSchema = z.string().trim().min(1, "obrigatório").max(60);

/** `POST /categorias`. */
export const criarCategoriaSchema = z
  .object({
    nome: nomeSchema,
  })
  .strict();

/** `PUT /categorias/:id`. */
export const atualizarCategoriaSchema = z
  .object({
    nome: nomeSchema,
  })
  .strict();

/** Item de categoria (`padrao` = seed do primeiro-acesso — INC-7). */
export const categoriaSchema = z.object({
  id: z.number().int(),
  nome: z.string(),
  padrao: z.boolean(),
});

/** `GET /categorias` — lista paginada (§5.4). */
export const listaCategoriasQuerySchema = paginacaoQuerySchema;
export const listaCategoriasSchema = paginaSchema(categoriaSchema);

export type ListaCategoriasQuery = z.infer<typeof listaCategoriasQuerySchema>;

export type CriarCategoria = z.infer<typeof criarCategoriaSchema>;
export type AtualizarCategoria = z.infer<typeof atualizarCategoriaSchema>;
export type Categoria = z.infer<typeof categoriaSchema>;
export type ListaCategorias = z.infer<typeof listaCategoriasSchema>;
