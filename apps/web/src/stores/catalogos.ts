import { ErroApi } from "@/api/http";
import { categorias as apiCategorias } from "@/api/modules/categorias";
import type { ItemCategoria } from "@/api/modules/categorias";
import { contas as apiContas } from "@/api/modules/contas";
import type { ItemConta } from "@/api/modules/contas";
import { createStore } from "./createStore";

export interface CatalogosEstado {
  categorias: ItemCategoria[];
  contas: ItemConta[];
  carregando: boolean;
  carregado: boolean;
  erro: ErroApi | null;
}

/**
 * SPEC-UI §5.1 — store `catalogos`:
 * carregados só no boot PÓS-sessão (nunca com `configurado:false`);
 * alimentam os `<select>` do form de lançamento; invalidados por INV-UI-1.
 */
export const catalogosStore = createStore<CatalogosEstado>({
  categorias: [],
  contas: [],
  carregando: false,
  carregado: false,
  erro: null,
});

export const catalogos = {
  async carregar() {
    catalogosStore.setState({ carregando: true, erro: null });
    try {
      const [listaCategorias, listaContas] = await Promise.all([
        apiCategorias.listar(),
        apiContas.listar(),
      ]);
      catalogosStore.setState({
        categorias: listaCategorias.itens,
        contas: listaContas.itens,
        carregado: true,
      });
    } catch (erro) {
      catalogosStore.setState({
        erro: erro instanceof ErroApi ? erro : new ErroApi(0, null, true),
      });
    } finally {
      catalogosStore.setState({ carregando: false });
    }
  },
  limpar() {
    catalogosStore.setState({
      categorias: [],
      contas: [],
      carregando: false,
      carregado: false,
      erro: null,
    });
  },
};

export function useCatalogosStore() {
  const estado = catalogosStore.useStore();
  return { ...catalogos, ...estado };
}

export function categoriaPadraoId(estado: CatalogosEstado): number | undefined {
  return (
    estado.categorias.find((categoria) => categoria.nome === "Outros")?.id ??
    estado.categorias[0]?.id
  );
}
