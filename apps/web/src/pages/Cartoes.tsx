import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import type { FaturaResumo } from "orcamento-familiar-contracts";
import { ErroApi } from "@/api/http";
import { icones } from "@/app/icons";
import { cartoes as apiCartoes, type EntradaCartao, type ItemCartao } from "@/api/modules/cartoes";
import { useCartoes } from "@/composables/useCartoes";
import { competenciaVigenteCartao } from "@/composables/useCicloCartao";
import { useCompetencia } from "@/composables/useCompetencia";
import { useContas } from "@/composables/useContas";
import { useDate } from "@/composables/useDate";
import {
  ehParcelado,
  projetarParcelasFuturas,
  resumirParcelamentoFatura,
} from "@/composables/useParcelasCartao";
import { useCatalogosStore } from "@/stores/catalogos";
import { invalidacao, useInvalidacaoStore } from "@/stores/invalidacao";
import { toast } from "@/stores/toast";
import { CartaoCard } from "@/components/domain/CartaoCard";
import { CartaoForm } from "@/components/domain/CartaoForm";
import { CompetenciaNav } from "@/components/domain/CompetenciaNav";
import { ImportarFaturaModal } from "@/components/domain/ImportarFaturaModal";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErroEstado } from "@/components/ui/ErroEstado";
import { MetricCard } from "@/components/ui/MetricCard";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { MoneyValue } from "@/components/ui/MoneyValue";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Button } from "@/components/ui/button";
import { UiPanel } from "@/components/ui/UiPanel";
import { UiSkeleton } from "@/components/ui/UiSkeleton";

const TONS: Array<"coral" | "lilac" | "mint"> = ["lilac", "coral", "mint"];

export function Cartoes() {
  const {
    itens,
    carregando,
    erro,
    carregar,
    criar,
    editar,
    excluir,
    limiteTotal,
    limiteDisponivelTotal,
    faturasAtuaisTotal,
  } = useCartoes();

  const { itens: contasLista } = useContas();
  const catalogos = useCatalogosStore();
  const { token } = useInvalidacaoStore();
  const { m, explicito } = useCompetencia();
  const { formatarBR, formatarCompetenciaBR, hojeCalendario } = useDate();

  const location = useLocation();
  const navigate = useNavigate();
  const params = new URLSearchParams(location.search);

  const [selecionadoId, setSelecionadoId] = useState<number | null>(null);

  useEffect(() => {
    const valor = new URLSearchParams(location.search).get("cartaoId");
    const id = typeof valor === "string" ? Number(valor) : NaN;
    if (Number.isInteger(id) && id > 0) setSelecionadoId(id);
  }, [location.search]);

  const cartaoSelecionado: ItemCartao | null =
    itens.find((c) => c.id === selecionadoId) ?? itens[0] ?? null;

  useEffect(() => {
    if (!cartaoSelecionado || explicito) return;
    const compAlvo =
      cartaoSelecionado.faturaAtualCompetencia ??
      competenciaVigenteCartao(hojeCalendario(), cartaoSelecionado.diaFechamento);
    if (compAlvo !== m) {
      const novos = new URLSearchParams(location.search);
      novos.set("m", compAlvo);
      void navigate({ pathname: location.pathname, search: `?${novos.toString()}` }, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartaoSelecionado, explicito, m]);

  function selecionarCartao(cartao: ItemCartao) {
    setSelecionadoId(cartao.id);
    const compAlvo =
      cartao.faturaAtualCompetencia ??
      competenciaVigenteCartao(hojeCalendario(), cartao.diaFechamento);
    if (compAlvo !== m || params.get("cartaoId") !== String(cartao.id)) {
      const novos = new URLSearchParams(location.search);
      novos.set("cartaoId", String(cartao.id));
      novos.set("m", compAlvo);
      void navigate({ pathname: location.pathname, search: `?${novos.toString()}` }, { replace: true });
    }
  }

  const [fatura, setFatura] = useState<FaturaResumo | null>(null);
  const [carregandoFatura, setCarregandoFatura] = useState(false);
  const [processandoFatura, setProcessandoFatura] = useState(false);
  const [filtroTipoCartao, setFiltroTipoCartao] = useState<string>("todos");
  const [mesExpandido, setMesExpandido] = useState<string | null>(null);

  const tiposCartaoDisponiveis = useMemo(() => {
    const unicos = new Set<string>();
    for (const item of fatura?.itens ?? []) {
      if (item.cartaoTipo) unicos.add(item.cartaoTipo);
    }
    return [...unicos];
  }, [fatura?.itens]);

  const resumoParcelas = useMemo(
    () => resumirParcelamentoFatura(fatura?.itens ?? []),
    [fatura?.itens],
  );
  const projecaoFutura = useMemo(
    () => projetarParcelasFuturas(m, fatura?.itens ?? []),
    [m, fatura?.itens],
  );

  const itensFaturaFiltrados = useMemo(() => {
    const todos = fatura?.itens ?? [];
    if (filtroTipoCartao === "todos") return todos;
    if (filtroTipoCartao === "parcelados") return todos.filter((i) => ehParcelado(i));
    return todos.filter((i) => i.cartaoTipo === filtroTipoCartao);
  }, [fatura?.itens, filtroTipoCartao]);

  useEffect(() => {
    setFiltroTipoCartao("todos");
    setMesExpandido(null);
  }, [cartaoSelecionado?.id, m]);

  useEffect(() => {
    let cancelado = false;
    const alvo = cartaoSelecionado;
    if (!alvo) {
      setFatura(null);
      return;
    }
    setCarregandoFatura(true);
    apiCartoes
      .fatura(alvo.id, m)
      .then((resposta) => {
        if (!cancelado) setFatura(resposta);
      })
      .catch(() => {
        if (!cancelado) setFatura(null);
      })
      .finally(() => {
        if (!cancelado) setCarregandoFatura(false);
      });
    return () => {
      cancelado = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartaoSelecionado?.id, m, token]);

  /* ---------- CRUD cartão ---------- */
  const [modo, setModo] = useState<"novo" | "editar" | null>(null);
  const [cartaoEditando, setCartaoEditando] = useState<ItemCartao | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [falhaForm, setFalhaForm] = useState<ErroApi | null>(null);
  const [confirmandoExclusao, setConfirmandoExclusao] = useState<ItemCartao | null>(null);
  const [excluindo, setExcluindo] = useState(false);
  const [falhaExclusao, setFalhaExclusao] = useState<string | null>(null);

  /* ---------- Wizard de importação ---------- */
  const [cartaoImportando, setCartaoImportando] = useState<ItemCartao | null>(null);

  function abrirNovo() {
    setModo("novo");
    setCartaoEditando(null);
    setFalhaForm(null);
  }

  function abrirEdicao(cartao: ItemCartao) {
    setModo("editar");
    setCartaoEditando(cartao);
    setFalhaForm(null);
  }

  function fecharForm() {
    setModo(null);
    setCartaoEditando(null);
    setFalhaForm(null);
  }

  async function salvarCartao(entrada: EntradaCartao) {
    if (salvando) return;
    setSalvando(true);
    setFalhaForm(null);
    try {
      if (modo === "novo") {
        await criar(entrada);
        toast.mostrar("Cartão criado.", "sucesso");
      } else if (cartaoEditando) {
        await editar(cartaoEditando.id, entrada);
        toast.mostrar("Cartão atualizado.", "sucesso");
      }
      fecharForm();
    } catch (falha) {
      setFalhaForm(falha instanceof ErroApi ? falha : new ErroApi(0, null, true));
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
      await excluir(alvo.id);
      setConfirmandoExclusao(null);
    } catch (falha) {
      setConfirmandoExclusao(null);
      setFalhaExclusao(
        falha instanceof ErroApi ? (falha.detail ?? "Não foi possível excluir.") : "Erro ao excluir.",
      );
    } finally {
      setExcluindo(false);
    }
  }

  async function pagarFatura() {
    if (!cartaoSelecionado || processandoFatura) return;
    setProcessandoFatura(true);
    try {
      await apiCartoes.pagarFatura(cartaoSelecionado.id, m);
      invalidacao.invalidar();
      toast.mostrar("Fatura paga com sucesso.", "sucesso");
    } catch (falha) {
      toast.mostrar(
        falha instanceof ErroApi
          ? (falha.detail ?? "Não foi possível pagar a fatura.")
          : "Falha ao pagar.",
        "erro",
      );
    } finally {
      setProcessandoFatura(false);
    }
  }

  async function desfazerPagamento() {
    if (!cartaoSelecionado || processandoFatura) return;
    setProcessandoFatura(true);
    try {
      await apiCartoes.desfazerPagamentoFatura(cartaoSelecionado.id, m);
      invalidacao.invalidar();
      toast.mostrar("Pagamento da fatura desfeito.", "sucesso");
    } catch (falha) {
      toast.mostrar(
        falha instanceof ErroApi
          ? (falha.detail ?? "Não foi possível desfazer.")
          : "Falha ao desfazer.",
        "erro",
      );
    } finally {
      setProcessandoFatura(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <MetricCard
          rotulo="Limite total"
          icone={icones.cartao}
          valor={<MoneyValue centavos={limiteTotal} />}
        >
          <p className="mt-2 text-xs font-medium text-zinc-600">Soma dos limites cadastrados</p>
        </MetricCard>

        <MetricCard
          rotulo="Faturas a pagar"
          icone={icones.saidas}
          tom="rose"
          valor={<MoneyValue centavos={faturasAtuaisTotal} />}
        >
          <p className="mt-2 text-xs font-medium text-zinc-600">Total pendente nos cartões</p>
        </MetricCard>

        <MetricCard
          rotulo="Limite disponível"
          icone={icones.saldo}
          tom="verde"
          valor={<MoneyValue centavos={limiteDisponivelTotal} />}
        >
          <p className="mt-2 text-xs font-medium text-zinc-600">Livre após compras em aberto</p>
        </MetricCard>
      </div>

      {falhaExclusao && (
        <div
          className="nb-panel rounded-xl bg-rose-50 px-4 py-3 text-sm font-bold text-rose-950"
          role="alert"
        >
          {falhaExclusao}
          <button type="button" className="ml-3 text-xs underline" onClick={() => setFalhaExclusao(null)}>
            Dispensar
          </button>
        </div>
      )}

      <section aria-labelledby="titulo-cartoes">
        <SectionTitle
          id="titulo-cartoes"
          eyebrow="Seus cartões"
          titulo="Cartões de crédito"
          acao={
            <Button variante="dark" onClick={abrirNovo}>
              <icones.adicionar className="h-4 w-4" aria-hidden="true" />
              Novo cartão
            </Button>
          }
        />

        {carregando && itens.length === 0 ? (
          <UiSkeleton linhas={3} />
        ) : erro && itens.length === 0 ? (
          <ErroEstado falha={erro} onTentar={() => void carregar()} />
        ) : itens.length === 0 ? (
          <EmptyState
            titulo="Nenhum cartão cadastrado."
            descricao="Cadastre seu primeiro cartão de crédito para importar faturas PDF, Excel ou CSV."
            icone={icones.cartao}
          >
            <div className="mt-4">
              <Button variante="dark" onClick={abrirNovo}>
                Novo cartão
              </Button>
            </div>
          </EmptyState>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {itens.map((cartao, idx) => (
              <CartaoCard
                key={cartao.id}
                cartao={cartao}
                selecionado={cartaoSelecionado?.id === cartao.id}
                tom={TONS[idx % TONS.length]}
                onSelecionar={() => selecionarCartao(cartao)}
                onImportar={() => setCartaoImportando(cartao)}
                onEditar={() => abrirEdicao(cartao)}
                onExcluir={() => setConfirmandoExclusao(cartao)}
              />
            ))}
          </div>
        )}
      </section>

      {cartaoSelecionado && (
        <UiPanel className="p-5 sm:p-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[.18em] text-zinc-600">
                Fatura · {formatarCompetenciaBR(m)}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-2xl leading-tight">{cartaoSelecionado.nome}</h3>
                {fatura && (
                  <span
                    className={`nb-chip px-2.5 py-0.5 text-[11px] font-bold ${
                      fatura.status === "paga"
                        ? "bg-[#a7f3d0] text-emerald-950"
                        : fatura.fechada
                          ? "bg-[#fde68a] text-amber-950"
                          : "bg-white text-zinc-900"
                    }`}
                  >
                    {fatura.status === "paga"
                      ? "Fatura paga"
                      : fatura.fechada
                        ? "Fatura fechada"
                        : "Fatura aberta"}
                  </span>
                )}
              </div>
              {fatura && (
                <p className="mt-1 text-xs font-medium text-zinc-600">
                  {fatura.fechada ? "Fechou em" : "Fecha em"}{" "}
                  <span className="font-mono-num font-bold">
                    {formatarBR(fatura.dataFechamento)}
                  </span>
                  {fatura.dataVencimento && (
                    <>
                      {" "}
                      · Vence em{" "}
                      <span className="font-mono-num font-bold">
                        {formatarBR(fatura.dataVencimento)}
                      </span>
                    </>
                  )}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <CompetenciaNav m={m} />
              {fatura && fatura.itens.length > 0 && (
                <Button variante="light" onClick={() => setCartaoImportando(cartaoSelecionado)}>
                  Atualizar fatura
                </Button>
              )}
              {fatura?.status === "aberta" || fatura?.status === "fechada" ? (
                <Button
                  variante="green"
                  carregando={processandoFatura}
                  onClick={() => void pagarFatura()}
                >
                  Pagar fatura (<MoneyValue centavos={fatura.pendenteCents} />)
                </Button>
              ) : fatura?.status === "paga" ? (
                <Button
                  variante="light"
                  carregando={processandoFatura}
                  onClick={() => void desfazerPagamento()}
                >
                  Desfazer pagamento
                </Button>
              ) : null}
            </div>
          </div>

          {carregandoFatura ? (
            <UiSkeleton linhas={4} />
          ) : !fatura || fatura.itens.length === 0 ? (
            <EmptyState
              titulo="Nenhuma compra nesta fatura."
              descricao="Importe um arquivo .pdf, .xlsx ou .csv para lançar os itens desta competência."
            >
              <div className="mt-4">
                <Button variante="dark" onClick={() => setCartaoImportando(cartaoSelecionado)}>
                  Importar fatura
                </Button>
              </div>
            </EmptyState>
          ) : (
            <div className="space-y-4">
              {resumoParcelas.qtdParcelados > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-zinc-900 bg-[#faf7f0] px-3.5 py-2.5 text-xs">
                  <div>
                    <span className="font-semibold text-zinc-600">À vista: </span>
                    <span className="font-bold text-zinc-900">
                      {resumoParcelas.qtdAVista} compra(s) ·{" "}
                      <MoneyValue centavos={resumoParcelas.totalAVistaCents} />
                    </span>
                  </div>
                  <div>
                    <span className="font-semibold text-zinc-600">Parcelado nesta fatura: </span>
                    <span className="font-bold text-purple-950">
                      {resumoParcelas.qtdParcelados} compra(s) ·{" "}
                      <MoneyValue centavos={resumoParcelas.totalParceladosCents} />
                    </span>
                  </div>
                </div>
              )}

              {(tiposCartaoDisponiveis.length > 0 || resumoParcelas.qtdParcelados > 0) && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    className={`nb-chip px-2.5 py-1 text-xs font-bold transition ${
                      filtroTipoCartao === "todos"
                        ? "bg-[#1f1f23] text-white"
                        : "bg-white text-zinc-800"
                    }`}
                    onClick={() => setFiltroTipoCartao("todos")}
                  >
                    Todos ({fatura.itens.length})
                  </button>
                  {resumoParcelas.qtdParcelados > 0 && (
                    <button
                      type="button"
                      className={`nb-chip px-2.5 py-1 text-xs font-bold transition ${
                        filtroTipoCartao === "parcelados"
                          ? "bg-[#e9d5ff] text-purple-950"
                          : "bg-white text-zinc-800"
                      }`}
                      onClick={() => setFiltroTipoCartao("parcelados")}
                    >
                      Parcelados ({resumoParcelas.qtdParcelados})
                    </button>
                  )}
                  {tiposCartaoDisponiveis.map((tipoItem) => (
                    <button
                      key={tipoItem}
                      type="button"
                      className={`nb-chip px-2.5 py-1 text-xs font-bold transition ${
                        filtroTipoCartao === tipoItem
                          ? "bg-[#fde68a] text-amber-950"
                          : "bg-white text-zinc-800"
                      }`}
                      onClick={() => setFiltroTipoCartao(tipoItem)}
                    >
                      {tipoItem}
                    </button>
                  ))}
                </div>
              )}

              <div className="space-y-2">
                {itensFaturaFiltrados.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 py-3 last:border-0"
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <p className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-sm font-bold leading-snug">
                        <span className="min-w-0 max-w-full break-words">{item.descricao}</span>
                        {item.parcelaAtual && item.parcelaTotal && (
                          <span
                            className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-md border border-zinc-900/50 px-1.5 py-0.5 text-[10px] font-bold leading-tight ${
                              item.parcelaAtual === item.parcelaTotal
                                ? "bg-[#a7f3d0] text-emerald-950"
                                : "bg-[#e9d5ff] text-purple-950"
                            }`}
                          >
                            Parcela {item.parcelaAtual}/{item.parcelaTotal}
                            {item.parcelaAtual === item.parcelaTotal
                              ? " · última"
                              : ` · faltam ${item.parcelaTotal - item.parcelaAtual}`}
                          </span>
                        )}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1.5 text-[11px] leading-snug text-zinc-600">
                        <span className="min-w-0">
                          {item.categoria.nome} · {formatarBR(item.data)}
                        </span>
                        {(item.cartaoTipo || item.cartaoFinal) && (
                          <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded border border-zinc-900/40 bg-[#faf7f0] px-1.5 py-0.5 font-semibold text-zinc-800">
                            {[item.cartaoTipo, item.cartaoFinal ? `••${item.cartaoFinal}` : null]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-3">
                      <StatusBadge status={item.status} />
                      <MoneyValue centavos={item.valorCents} tipo="saida" className="text-sm font-bold" />
                    </div>
                  </div>
                ))}
              </div>

              {projecaoFutura.length > 0 && (
                <div className="rounded-xl border-2 border-zinc-900 bg-[#faf7f0] p-4">
                  <div className="mb-3">
                    <p className="text-xs font-bold uppercase tracking-[.12em] text-zinc-700">
                      Próximas faturas já comprometidas
                    </p>
                    <p className="text-[11px] text-zinc-600">
                      Projeção calculada das parcelas restantes (sem gerar lançamentos duplicados).
                    </p>
                  </div>
                  <div className="space-y-2">
                    {projecaoFutura.map((mes) => (
                      <div key={mes.competencia} className="rounded-lg border border-zinc-900/40 bg-white">
                        <button
                          type="button"
                          className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-bold hover:bg-zinc-50"
                          onClick={() =>
                            setMesExpandido((atual) =>
                              atual === mes.competencia ? null : mes.competencia,
                            )
                          }
                        >
                          <span>
                            {formatarCompetenciaBR(mes.competencia)}
                            <span className="ml-1.5 font-medium text-zinc-600">
                              ({mes.qtdParcelas} {mes.qtdParcelas === 1 ? "parcela" : "parcelas"})
                            </span>
                          </span>
                          <span className="flex items-center gap-2">
                            <MoneyValue centavos={mes.totalCents} tipo="saida" />
                            <span className="text-[10px] text-zinc-500">
                              {mesExpandido === mes.competencia ? "▲" : "▼"}
                            </span>
                          </span>
                        </button>
                        {mesExpandido === mes.competencia && (
                          <div className="space-y-1.5 border-t border-zinc-200 px-3 py-2 text-xs">
                            {mes.itens.map((it) => (
                              <div
                                key={`${mes.competencia}-${it.id}`}
                                className="flex items-center justify-between gap-2"
                              >
                                <span className="truncate text-zinc-800">
                                  {it.descricao}
                                  <span className="ml-1 text-[10px] font-bold text-purple-900">
                                    (Parcela {it.parcelaFutura}/{it.parcelaTotal})
                                  </span>
                                </span>
                                <MoneyValue
                                  centavos={it.valorCents}
                                  className="shrink-0 font-mono-num font-bold"
                                />
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </UiPanel>
      )}

      <ModalDialog
        aberto={modo !== null}
        titulo={modo === "editar" ? "Editar cartão" : "Novo cartão"}
        eyebrow="Cartão de crédito"
        onFechar={fecharForm}
        footer={
          modo !== null ? (
            <div className="flex flex-wrap justify-end gap-3">
              <Button variante="light" onClick={fecharForm}>
                Cancelar
              </Button>
              <Button variante="dark" tipo="submit" form="form-cartao" carregando={salvando}>
                {modo === "editar" ? "Salvar alterações" : "Criar cartão"}
              </Button>
            </div>
          ) : null
        }
      >
        {modo !== null && (
          <CartaoForm
            modo={modo}
            cartao={cartaoEditando}
            contas={contasLista}
            falha={falhaForm}
            salvando={salvando}
            formId="form-cartao"
            ocultarAcoes
            onSalvar={(entrada) => void salvarCartao(entrada)}
            onCancelar={fecharForm}
          />
        )}
      </ModalDialog>

      <ModalDialog
        aberto={confirmandoExclusao !== null}
        titulo="Excluir cartão?"
        eyebrow="Confirmar"
        onFechar={() => setConfirmandoExclusao(null)}
        footer={
          <div className="flex justify-end gap-3">
            <Button variante="light" onClick={() => setConfirmandoExclusao(null)}>
              Cancelar
            </Button>
            <Button variante="dark" carregando={excluindo} onClick={() => void confirmarExclusao()}>
              Excluir cartão
            </Button>
          </div>
        }
      >
        <p className="text-sm text-zinc-700">
          O cartão <strong>{confirmandoExclusao?.nome}</strong> será removido. Cartões com
          lançamentos vinculados não podem ser excluídos.
        </p>
      </ModalDialog>

      <ImportarFaturaModal
        aberto={cartaoImportando !== null}
        cartao={cartaoImportando}
        competenciaInicial={m}
        categorias={catalogos.categorias}
        onFechar={() => setCartaoImportando(null)}
      />
    </div>
  );
}
