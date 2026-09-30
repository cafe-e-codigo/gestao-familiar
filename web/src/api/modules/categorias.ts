import type {
  AtualizarCategoria,
  Categoria,
  CriarCategoria,
  ListaCategorias,
} from "@orcamento-familiar/contracts";
import { consulta, requisitar } from "../http";

/** `Categoria` do contrato — icone/cor são apresentação do front (SPEC-UI §2.5). */
export type ItemCategoria = Categoria;
export type EntradaCategoria = CriarCategoria;
export type EdicaoCategoria = AtualizarCategoria;

export const categorias = {
  listar: (parametros: { page?: number; pageSize?: number } = { pageSize: 100 }) =>
    requisitar<ListaCategorias>(
      `/api/categorias${consulta({ page: parametros.page, pageSize: parametros.pageSize })}`,
    ),

  criar: (corpo: EntradaCategoria) =>
    requisitar<Categoria>("/api/categorias", { metodo: "POST", corpo }),

  atualizar: (id: number, corpo: EdicaoCategoria) =>
    requisitar<Categoria>(`/api/categorias/${id}`, { metodo: "PUT", corpo }),

  excluir: (id: number) => requisitar<void>(`/api/categorias/${id}`, { metodo: "DELETE" }),
};
