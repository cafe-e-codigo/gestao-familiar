import { useState, type FormEvent } from "react";
import { ErroApi } from "@/api/http";
import { corCategoria, iconeCategoria, icones } from "@/app/icons";
import {
  categorias as apiCategorias,
  type EntradaCategoria,
  type ItemCategoria,
} from "@/api/modules/categorias";
import { useCatalogosStore } from "@/stores/catalogos";
import { invalidacao } from "@/stores/invalidacao";
import { toast } from "@/stores/toast";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErroEstado } from "@/components/ui/ErroEstado";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { Button } from "@/components/ui/button";
import { UiField } from "@/components/ui/UiField";
import { UiInput } from "@/components/ui/UiInput";
import { UiSkeleton } from "@/components/ui/UiSkeleton";

/**
 * SPEC-UI §4.2-7 — /categorias: CRUD completo.
 * Ícone e cor são propriedade de APRESENTAÇÃO do front (§2.5).
 */
export function Categorias() {
  const catalogos = useCatalogosStore();

  const [modo, setModo] = useState<"novo" | "editar" | null>(null);
  const [editando, setEditando] = useState<ItemCategoria | null>(null);
  const [nome, setNome] = useState("");
  const [errosCampo, setErrosCampo] = useState<Record<string, string>>({});
  const [falhaForm, setFalhaForm] = useState<ErroApi | null>(null);
  const [salvando, setSalvando] = useState(false);

  const [confirmandoExclusao, setConfirmandoExclusao] = useState<ItemCategoria | null>(null);
  const [excluindo, setExcluindo] = useState(false);
  const [falhaExclusao, setFalhaExclusao] = useState<ErroApi | null>(null);

  function abrirNovo() {
    setModo("novo");
    setEditando(null);
    setNome("");
    setErrosCampo({});
    setFalhaForm(null);
    setFalhaExclusao(null);
  }

  function abrirEdicao(categoria: ItemCategoria) {
    setModo("editar");
    setEditando(categoria);
    setNome(categoria.nome);
    setErrosCampo({});
    setFalhaForm(null);
    setFalhaExclusao(null);
  }

  function fecharModal() {
    setModo(null);
    setEditando(null);
    setFalhaForm(null);
    setErrosCampo({});
  }

  async function salvar(evento?: FormEvent) {
    evento?.preventDefault();
    if (salvando) return;
    setErrosCampo({});
    setFalhaForm(null);

    if (!nome.trim()) {
      setErrosCampo({ nome: "Informe o nome da categoria." });
      return;
    }

    const entrada: EntradaCategoria = { nome: nome.trim() };
    setSalvando(true);
    try {
      if (modo === "novo") {
        await apiCategorias.criar(entrada);
        toast.mostrar("Categoria criada.", "sucesso");
      } else if (editando) {
        await apiCategorias.atualizar(editando.id, entrada);
        toast.mostrar("Categoria atualizada.", "sucesso");
      }
      invalidacao.invalidar();
      fecharModal();
    } catch (falha) {
      const erroApi = falha instanceof ErroApi ? falha : new ErroApi(0, null, true);
      setFalhaForm(erroApi);
      if (erroApi.ehValidacao) {
        const mapa: Record<string, string> = {};
        for (const campo of erroApi.errosCampo) mapa[campo.field] = campo.message;
        setErrosCampo(mapa);
      }
    } finally {
      setSalvando(false);
    }
  }

  async function confirmarExclusao() {
    const alvo = confirmandoExclusao;
    if (!alvo || excluindo) return;
    setExcluindo(true);
    setFalhaExclusao(null);
    try {
      await apiCategorias.excluir(alvo.id);
      invalidacao.invalidar();
      setConfirmandoExclusao(null);
      toast.mostrar("Categoria excluída.", "sucesso");
    } catch (falha) {
      const erroApi = falha instanceof ErroApi ? falha : new ErroApi(0, null, true);
      setConfirmandoExclusao(null);
      setFalhaExclusao(erroApi);
      if (erroApi.ehRede || erroApi.status >= 500) {
        toast.mostrar("Falha do servidor. Tente novamente em instantes.", "erro");
      }
    } finally {
      setExcluindo(false);
    }
  }

  return (
    <div className="space-y-6">
      {falhaExclusao && confirmandoExclusao === null && (
        <div className="nb-panel rounded-xl bg-rose-50 px-4 py-3" role="alert">
          <p className="text-sm font-bold text-rose-950">
            {falhaExclusao.ehRede || falhaExclusao.status >= 500
              ? "Falha do servidor. Tente novamente em instantes."
              : (falhaExclusao.detail ?? "Não foi possível excluir a categoria.")}
          </p>
          <button
            type="button"
            className="mt-1 rounded-md text-xs font-bold underline underline-offset-4"
            onClick={() => setFalhaExclusao(null)}
          >
            Dispensar aviso
          </button>
        </div>
      )}

      <section aria-labelledby="titulo-categorias">
        <SectionTitle
          id="titulo-categorias"
          eyebrow="Organização"
          titulo="Suas categorias"
          acao={
            <Button variante="dark" onClick={abrirNovo}>
              <icones.adicionar className="h-4 w-4" aria-hidden="true" />
              Nova categoria
            </Button>
          }
        />

        {catalogos.carregando && catalogos.categorias.length === 0 ? (
          <UiSkeleton linhas={4} />
        ) : catalogos.erro && catalogos.categorias.length === 0 ? (
          <ErroEstado
            falha={catalogos.erro}
            titulo="Não foi possível carregar as categorias"
            onTentar={() => void catalogos.carregar()}
          />
        ) : catalogos.categorias.length === 0 ? (
          <EmptyState
            titulo="Nenhuma categoria cadastrada."
            descricao="Crie a primeira para organizar seus lançamentos."
            icone={icones.categorias}
          >
            <div className="mt-4">
              <Button variante="dark" onClick={abrirNovo}>
                Nova categoria
              </Button>
            </div>
          </EmptyState>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {catalogos.categorias.map((categoria) => {
              const Icone = iconeCategoria(categoria.nome);
              return (
                <article
                  key={categoria.id}
                  className="nb-chip flex items-center gap-3 rounded-xl bg-white p-3"
                >
                  <span
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border-2 border-zinc-900"
                    style={{ backgroundColor: corCategoria(categoria.id) }}
                  >
                    <Icone className="h-4 w-4 text-zinc-900" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold">{categoria.nome}</p>
                    <p className="text-[10px] font-medium uppercase tracking-wider text-zinc-600">
                      {categoria.padrao ? "Padrão" : "Personalizada"}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <button
                      type="button"
                      className="rounded-md border-2 border-zinc-900 bg-white p-2 transition hover:bg-amber-100"
                      aria-label={`Editar categoria: ${categoria.nome}`}
                      title="Editar categoria"
                      onClick={() => abrirEdicao(categoria)}
                    >
                      <icones.editar className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="rounded-md border-2 border-zinc-900 bg-white p-2 transition hover:bg-rose-100"
                      aria-label={`Excluir categoria: ${categoria.nome}`}
                      title="Excluir categoria"
                      onClick={() => setConfirmandoExclusao(categoria)}
                    >
                      <icones.excluir className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <ModalDialog
        aberto={modo !== null}
        titulo={modo === "editar" ? "Editar categoria" : "Nova categoria"}
        eyebrow="Ação rápida"
        onFechar={fecharModal}
        footer={
          <div className="flex flex-wrap justify-end gap-3">
            <Button variante="light" onClick={fecharModal}>
              Cancelar
            </Button>
            <Button
              variante="dark"
              tipo="submit"
              form="form-categoria"
              carregando={salvando}
            >
              {modo === "editar" ? "Salvar alterações" : "Criar categoria"}
            </Button>
          </div>
        }
      >
        <form id="form-categoria" noValidate className="space-y-4" onSubmit={salvar}>
          <UiField
            id="categoria-nome"
            label="Nome"
            erro={errosCampo.nome}
            erroId="erro-nome-categoria"
          >
            <UiInput
              id="categoria-nome"
              value={nome}
              onChange={(v) => setNome(String(v))}
              type="text"
              autoComplete="off"
              required
              erro={errosCampo.nome}
              erroId="erro-nome-categoria"
            />
          </UiField>

          {falhaForm && Object.keys(errosCampo).length === 0 && (
            <p
              className="rounded-xl border-2 border-rose-500 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-900"
              role="alert"
            >
              {falhaForm.ehRede || falhaForm.status >= 500
                ? "Falha do servidor. Tente novamente em instantes."
                : (falhaForm.detail ?? "Não foi possível salvar.")}
            </p>
          )}
        </form>
      </ModalDialog>

      <ModalDialog
        aberto={confirmandoExclusao !== null}
        titulo="Excluir categoria?"
        eyebrow="Confirmar"
        onFechar={() => setConfirmandoExclusao(null)}
        footer={
          <div className="flex flex-wrap justify-end gap-3">
            <Button variante="light" onClick={() => setConfirmandoExclusao(null)}>
              Cancelar
            </Button>
            <Button variante="dark" carregando={excluindo} onClick={() => void confirmarExclusao()}>
              Excluir categoria
            </Button>
          </div>
        }
      >
        <p className="text-sm text-zinc-700">
          A categoria <strong>{confirmandoExclusao?.nome}</strong> será removida. Categorias que
          possuem lançamentos vinculados não podem ser excluídas antes da remoção desses
          lançamentos.
        </p>
      </ModalDialog>
    </div>
  );
}
