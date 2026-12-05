import { defineStore } from "pinia";
import { ErroApi } from "@/api/http";
import { categorias } from "@/api/modules/categorias";
import type { ItemCategoria } from "@/api/modules/categorias";
import { contas } from "@/api/modules/contas";
import type { ItemConta } from "@/api/modules/contas";

/**
 * SPEC-UI §5.1 — store `catalogos`:
 * carregados só no boot PÓS-sessão (nunca com `configurado:false` — INC-7);
 * alimentam os `<select>` do form de lançamento; invalidados por INV-UI-1.
 */
export const useCatalogosStore = defineStore("catalogos", {
  state: () => ({
    categorias: [] as ItemCategoria[],
    contas: [] as ItemConta[],
    carregando: false,
    carregado: false,
    erro: null as ErroApi | null,
  }),
  getters: {
    /** Categoria default "Outros" (R2 · `Home.tsx:84`); sem lista, o select cai no fallback. */
    categoriaPadraoId: (estado): number | undefined =>
      estado.categorias.find((categoria) => categoria.nome === "Outros")?.id ??
      estado.categorias[0]?.id,
  },
  actions: {
    async carregar() {
      this.carregando = true;
      this.erro = null;
      try {
        const [listaCategorias, listaContas] = await Promise.all([
          categorias.listar(),
          contas.listar(),
        ]);
        // `ListaCategorias` / `ListaContas` — envelope paginado do §5.4
        this.categorias = listaCategorias.itens;
        this.contas = listaContas.itens;
        this.carregado = true;
      } catch (erro) {
        this.erro = erro instanceof ErroApi ? erro : new ErroApi(0, null, true);
      } finally {
        this.carregando = false;
      }
    },
    limpar() {
      this.categorias = [];
      this.contas = [];
      this.carregando = false;
      this.carregado = false;
      this.erro = null;
    },
  },
});
