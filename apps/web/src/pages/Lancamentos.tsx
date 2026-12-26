import { useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ErroApi } from "@/api/http";
import { icones } from "@/app/icons";
import { cartoes as apiCartoes } from "@/api/modules/cartoes";
import type {
  EdicaoLancamento,
  EntradaLancamento,
  EscopoSerieLancamento,
  ItemLancamento,
  TipoMovimento,
} from "@/api/modules/lancamentos";
import { useCatalogosStore } from "@/stores/catalogos";
import { invalidacao } from "@/stores/invalidacao";
import { toast } from "@/stores/toast";
import { CompetenciaNav } from "@/components/domain/CompetenciaNav";
import { LancamentoForm } from "@/components/domain/LancamentoForm";
import { LancamentoLinha } from "@/components/domain/LancamentoLinha";
import { DataTable } from "@/components/ui/DataTable";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErroEstado } from "@/components/ui/ErroEstado";
import { MetricCard } from "@/components/ui/MetricCard";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { MoneyValue } from "@/components/ui/MoneyValue";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { Button } from "@/components/ui/button";
import { UiRadioGroup } from "@/components/ui/UiRadioGroup";
import { UiSkeleton } from "@/components/ui/UiSkeleton";
import { UiSwitch } from "@/components/ui/UiSwitch";
import { useLancamentos } from "@/composables/useLancamentos";
import { useCompetencia } from "@/composables/useCompetencia";
import { useResumo } from "@/composables/useResumo";
import { useDate } from "@/composables/useDate";

type AbaLancamentos = "todas" | "entrada" | "saida";
const ABAS: readonly { id: AbaLancamentos; rotulo: string }[] = [
  { id: "todas", rotulo: "Todas" },
  { id: "entrada", rotulo: "Entrada" },
  { id: "saida", rotulo: "Saída" },
];

const colunas = ["Lançamento", "Categoria", "Conta", "Vencimento", "Valor e ações"];
const opcoesEscopoExclusao = [
  { valor: "unico", rotulo: "Só este lançamento" },
  { valor: "proximos", rotulo: "Este e os próximos pendentes" },
];

/**
 * SPEC-UI §4.2-4 — /lancamentos:
 *  - 3 resumos "Já pagos / A vencer / Em dia" + % de saúde de `porStatus`;
 *  - lista `order=data_desc`, offset `pageSize=100`, "Carregar mais";
 *  - modal dirigido por rota (`?novo=1` / `?editar=<id>`);
 *  - `409 lancamento-pago` → painel inline com botão "Desfazer pagamento".
 */
export function Lancamentos() {
  const location = useLocation();
  const navigate = useNavigate();
  const catalogos = useCatalogosStore();
  const { formatarCompetenciaBR } = useDate();

  const [mostrarComprasCartao, setMostrarComprasCartao] = useState(false);
  const [mostrarTodosMeses, setMostrarTodosMeses] = useState(false);
  const [aba, setAba] = useState<AbaLancamentos>("todas");

  const tipoFiltro: TipoMovimento | undefined =
    aba === "entrada" ? "entrada" : aba === "saida" ? "saida" : undefined;

  const tituloVazioAba =
    aba === "entrada"
      ? "Nenhuma entrada encontrada."
      : aba === "saida"
        ? "Nenhuma saída encontrada."
        : "Nenhum lançamento encontrado.";

  const { m } = useCompetencia();
  const competenciaLista = mostrarTodosMeses ? undefined : m;

  const {
    dados: resumo,
    carregando: carregandoResumo,
    erro: erroResumo,
    carregar: recarregarResumo,
  } = useResumo(m);

  const {
    itens,
    total,
    carregando,
    carregandoMais,
    erro,
    temMais,
    carregar,
    carregarMais,
    criar,
    editar,
    excluir,
    pagar,
    desfazerPagamento,
  } = useLancamentos({
    pageSize: 100,
    tipo: tipoFiltro,
    m: competenciaLista,
    incluirItensCartao: mostrarComprasCartao,
  });

  const porStatus = resumo?.porStatus ?? null;

  const saudePercentual = (() => {
    if (!porStatus) return 0;
    const totalItens = porStatus.qtdPago + porStatus.qtdPendente;
    return totalItens === 0 ? 0 : Math.round((porStatus.qtdPago / totalItens) * 100);
  })();

  const pendentesEmDia = porStatus ? Math.max(0, porStatus.qtdPendente - porStatus.qtdAtrasado) : 0;

  const notaEmDia = (() => {
    if (!porStatus) return "";
    const atrasadas =
      porStatus.qtdAtrasado > 0
        ? `${porStatus.qtdAtrasado} conta(s) atrasada(s)`
        : "nenhuma atrasada";
    return `${pendentesEmDia} pendente(s) em dia · ${atrasadas}`;
  })();

  /* ---------- modal dirigido por rota ---------- */
  const params = new URLSearchParams(location.search);
  const idEdicao = (() => {
    const valor = params.get("editar");
    if (typeof valor !== "string") return null;
    const id = Number(valor);
    return Number.isInteger(id) && id > 0 ? id : null;
  })();
  const abertoNovo = params.get("novo") === "1";
  const modalAberto = abertoNovo || idEdicao !== null;
  const itemEditando = useMemo(
    () => itens.find((item) => item.id === idEdicao) ?? null,
    [itens, idEdicao],
  );

  const [salvando, setSalvando] = useState(false);
  const [falhaForm, setFalhaForm] = useState<ErroApi | null>(null);
  const [ocupadoId, setOcupadoId] = useState<number | null>(null);
  const [conflito, setConflito] = useState<{ falha: ErroApi; item: ItemLancamento | null } | null>(
    null,
  );
  const [excluindo, setExcluindo] = useState(false);
  const [confirmandoExclusao, setConfirmandoExclusao] = useState<ItemLancamento | null>(null);
  const [escopoExclusao, setEscopoExclusao] = useState<EscopoSerieLancamento>("unico");

  const mAtual = params.get("m");

  function abrirNovo() {
    setFalhaForm(null);
    setConflito(null);
    const query: Record<string, string> = { novo: "1" };
    if (mAtual) query.m = mAtual;
    void navigate({ pathname: "/lancamentos", search: `?${new URLSearchParams(query).toString()}` });
  }

  function abrirEdicao(item: ItemLancamento) {
    setFalhaForm(null);
    setConflito(null);
    const query: Record<string, string> = { editar: String(item.id) };
    if (mAtual) query.m = mAtual;
    void navigate({ pathname: "/lancamentos", search: `?${new URLSearchParams(query).toString()}` });
  }

  function fecharModal() {
    setFalhaForm(null);
    const query: Record<string, string> = mAtual ? { m: mAtual } : {};
    void navigate(
      { pathname: "/lancamentos", search: `?${new URLSearchParams(query).toString()}` },
      { replace: true },
    );
  }

  async function aoSalvar(entrada: EntradaLancamento | EdicaoLancamento) {
    setSalvando(true);
    setFalhaForm(null);
    try {
      if (abertoNovo) {
        await criar(entrada as EntradaLancamento);
        toast.mostrar("Lançamento salvo.", "sucesso");
      } else if (itemEditando) {
        await editar(itemEditando.id, entrada as EdicaoLancamento);
        toast.mostrar("Lançamento atualizado.", "sucesso");
      }
      fecharModal();
    } catch (falha) {
      const erroApi = falha instanceof ErroApi ? falha : new ErroApi(0, null, true);
      setFalhaForm(erroApi);
      if (erroApi.code === "lancamento-pago") {
        setConflito({ falha: erroApi, item: itemEditando });
      }
    } finally {
      setSalvando(false);
    }
  }

  async function alternarPagamento(item: ItemLancamento) {
    if (ocupadoId !== null) return;
    setOcupadoId(item.id);
    setConflito(null);
    try {
      if (item.faturaAgrupada) {
        if (item.status === "pago") {
          await apiCartoes.desfazerPagamentoFatura(
            item.faturaAgrupada.cartaoId,
            item.faturaAgrupada.competencia,
          );
          toast.mostrar("Pagamento da fatura desfeito.", "sucesso");
        } else {
          await apiCartoes.pagarFatura(item.faturaAgrupada.cartaoId, item.faturaAgrupada.competencia);
          toast.mostrar("Fatura marcada como paga.", "sucesso");
        }
        invalidacao.invalidar();
      } else if (item.status === "pago") {
        await desfazerPagamento(item);
      } else {
        await pagar(item);
      }
    } catch {
      if (item.faturaAgrupada) {
        toast.mostrar("Não foi possível atualizar o pagamento da fatura.", "erro");
      }
    } finally {
      setOcupadoId(null);
    }
  }

  function pedirExclusao(item: ItemLancamento) {
    setConflito(null);
    setEscopoExclusao("unico");
    setConfirmandoExclusao(item);
  }

  async function confirmarExclusao() {
    const item = confirmandoExclusao;
    if (!item || excluindo) return;
    setExcluindo(true);
    try {
      await excluir(item.id, item.serieId ? escopoExclusao : undefined);
      setConfirmandoExclusao(null);
    } catch (falha) {
      const erroApi = falha instanceof ErroApi ? falha : new ErroApi(0, null, true);
      setConfirmandoExclusao(null);
      if (erroApi.code === "lancamento-pago") {
        setConflito({ falha: erroApi, item });
      } else {
        toast.mostrar(
          erroApi.ehRede || erroApi.status >= 500
            ? "Falha do servidor. Tente novamente em instantes."
            : (erroApi.detail ?? "Não foi possível excluir."),
          "erro",
        );
      }
    } finally {
      setExcluindo(false);
    }
  }

  async function desfazerPagamentoDoConflito() {
    const alvo = conflito?.item;
    if (!alvo || ocupadoId !== null) return;
    setOcupadoId(alvo.id);
    try {
      await desfazerPagamento(alvo);
      setConflito(null);
      setFalhaForm(null);
    } catch {
      toast.mostrar("Não foi possível desfazer o pagamento.", "erro");
    } finally {
      setOcupadoId(null);
    }
  }

  const resumoDaTabela = `${total} lançamentos`;
  const conflitoAcao = conflito?.item?.tipo === "entrada" ? "Desfazer recebimento" : "Desfazer pagamento";
  const conflitoTexto =
    conflito?.falha.detail ??
    "Lançamento pago não pode ser alterado — desfaça o pagamento primeiro.";

  return (
    <div className="space-y-6">
      <section aria-labelledby="titulo-status-mes">
        <SectionTitle
          id="titulo-status-mes"
          eyebrow="Competência"
          titulo={formatarCompetenciaBR(m)}
          acao={<CompetenciaNav m={m} />}
        />

        {erroResumo ? (
          <div>
            <ErroEstado
              falha={erroResumo}
              titulo="Não foi possível carregar o resumo"
              onTentar={() => void recarregarResumo()}
            />
          </div>
        ) : carregandoResumo || !porStatus ? (
          <div className="grid gap-4 sm:grid-cols-3">
            {Array.from({ length: 3 }, (_, n) => (
              <div key={n} className="nb-panel rounded-2xl bg-white p-4" aria-hidden="true">
                <div className="skeleton mb-5 h-4 w-24" />
                <div className="skeleton h-7 w-32" />
                <div className="skeleton mt-3 h-4 w-36" />
              </div>
            ))}
            {carregandoResumo && (
              <span className="sr-only" role="status">
                Carregando resumo…
              </span>
            )}
          </div>
        ) : (
          <div className="animate-rise grid gap-4 sm:grid-cols-3">
            <MetricCard
              rotulo="Já pagos"
              icone={icones.confirmar}
              valor={<MoneyValue centavos={porStatus.pagoCents} />}
            >
              <p className="mt-2 text-xs font-medium text-zinc-600">
                {porStatus.qtdPago} lançamentos liquidados
              </p>
            </MetricCard>

            <MetricCard
              rotulo="A vencer"
              icone={icones.calendario}
              tom="ambar"
              valor={<MoneyValue centavos={porStatus.pendenteCents} />}
            >
              <p className="mt-2 text-xs font-medium text-zinc-600">
                {porStatus.qtdPendente} contas pendentes
              </p>
            </MetricCard>

            <MetricCard
              rotulo="Em dia"
              icone={icones.margem}
              tom="verde"
              valor={`${saudePercentual}%`}
            >
              <p className="mt-2 text-xs font-medium text-zinc-600">{notaEmDia}</p>
            </MetricCard>
          </div>
        )}
      </section>

      <section aria-labelledby="titulo-lista">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="mb-1 text-[10px] font-bold uppercase tracking-[.18em] text-zinc-600">
              Movimentação
            </p>
            <h2 id="titulo-lista" className="font-display text-3xl leading-tight tracking-tight">
              Lançamentos
            </h2>
            <p className="mt-1 text-xs font-medium text-zinc-600" role="status">
              <span className="font-mono-num font-bold">{total}</span>{" "}
              {total === 1 ? "lançamento" : "lançamentos"} ·{" "}
              {mostrarTodosMeses ? "em todos os meses" : `em ${formatarCompetenciaBR(m)}`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <UiSwitch
              id="toggle-todos-meses"
              checked={mostrarTodosMeses}
              onChange={setMostrarTodosMeses}
              label="Todos os meses"
            />
            {aba !== "entrada" && (
              <UiSwitch
                id="toggle-compras-cartao"
                checked={mostrarComprasCartao}
                onChange={setMostrarComprasCartao}
                label="Mostrar compras do cartão"
              />
            )}
            <Button variante="dark" onClick={abrirNovo}>
              <icones.adicionar className="h-4 w-4" aria-hidden="true" />
              Novo lançamento
            </Button>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Filtrar lançamentos por tipo"
          className="mb-5 grid grid-cols-3 gap-1.5 rounded-2xl border-2 border-zinc-900 bg-[#f2ede1] p-1.5 sm:inline-flex sm:w-auto"
        >
          {ABAS.map((itemAba) => (
            <button
              key={itemAba.id}
              type="button"
              role="tab"
              aria-selected={aba === itemAba.id}
              className={`rounded-xl border-2 px-3 py-2 text-center text-xs font-bold transition sm:px-4 ${
                aba === itemAba.id
                  ? "border-zinc-900 bg-[#a7f3d0] text-zinc-950 shadow-[2px_2px_0_#1f1f23]"
                  : "border-transparent text-zinc-700 hover:bg-white/70"
              }`}
              onClick={() => setAba(itemAba.id)}
            >
              {itemAba.rotulo}
            </button>
          ))}
        </div>

        {conflito && !modalAberto && (
          <div
            className="nb-panel mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-100 px-4 py-3"
            role="alert"
          >
            <p className="text-sm font-bold text-amber-950">{conflitoTexto}</p>
            <Button
              variante="light"
              carregando={ocupadoId !== null}
              onClick={() => void desfazerPagamentoDoConflito()}
            >
              {conflitoAcao}
            </Button>
          </div>
        )}

        {carregando && itens.length === 0 ? (
          <UiSkeleton linhas={6} />
        ) : erro && itens.length === 0 ? (
          <ErroEstado falha={erro} onTentar={() => void carregar()} />
        ) : itens.length === 0 ? (
          <EmptyState
            titulo={tituloVazioAba}
            descricao="Assim que você registrar o primeiro, ele aparece aqui."
          />
        ) : (
          <>
            <DataTable colunas={colunas} resumo={resumoDaTabela} className="hidden lg:block">
              {itens.map((item) => (
                <LancamentoLinha
                  key={item.id}
                  item={item}
                  variante="linha"
                  ocupado={ocupadoId === item.id}
                  onPagar={() => void alternarPagamento(item)}
                  onDesfazer={() => void alternarPagamento(item)}
                  onEditar={() => abrirEdicao(item)}
                  onExcluir={() => pedirExclusao(item)}
                />
              ))}
            </DataTable>

            <div className="space-y-3 lg:hidden">
              {itens.map((item) => (
                <LancamentoLinha
                  key={`mobile-${item.id}`}
                  item={item}
                  variante="cartao"
                  ocupado={ocupadoId === item.id}
                  onPagar={() => void alternarPagamento(item)}
                  onDesfazer={() => void alternarPagamento(item)}
                  onEditar={() => abrirEdicao(item)}
                  onExcluir={() => pedirExclusao(item)}
                />
              ))}
            </div>

            <div className="mt-5 flex flex-col items-center gap-3">
              <p className="text-xs text-zinc-600">
                Mostrando <span className="font-mono-num font-bold">{itens.length}</span> de{" "}
                <span className="font-mono-num font-bold">{total}</span>
              </p>
              {temMais ? (
                <Button
                  variante="light"
                  carregando={carregandoMais}
                  onClick={() => void carregarMais()}
                >
                  Carregar mais
                </Button>
              ) : (
                <p className="text-[11px] font-medium text-zinc-600">Fim da lista.</p>
              )}
            </div>

            {erro && (
              <div className="mt-4">
                <ErroEstado
                  falha={erro}
                  titulo="Falha ao carregar mais"
                  onTentar={() => void carregarMais()}
                />
              </div>
            )}
          </>
        )}
      </section>

      <ModalDialog
        aberto={modalAberto}
        titulo={abertoNovo ? "Novo lançamento" : "Editar lançamento"}
        eyebrow="Ação rápida"
        onFechar={fecharModal}
        footer={
          abertoNovo || itemEditando ? (
            <div className="flex flex-wrap justify-end gap-3">
              <Button variante="light" tipo="button" onClick={fecharModal}>
                Cancelar
              </Button>
              <Button
                variante="dark"
                tipo="submit"
                form="form-lancamento"
                carregando={salvando}
              >
                {abertoNovo ? "Salvar lançamento" : "Salvar alterações"}
              </Button>
            </div>
          ) : null
        }
      >
        {conflito && modalAberto && (
          <div
            className="nb-panel mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-100 px-4 py-3"
            role="alert"
          >
            <p className="text-sm font-bold text-amber-950">{conflitoTexto}</p>
            <Button
              variante="light"
              carregando={ocupadoId !== null}
              onClick={() => void desfazerPagamentoDoConflito()}
            >
              {conflitoAcao}
            </Button>
          </div>
        )}

        {!abertoNovo && idEdicao !== null && !itemEditando && carregando ? (
          <UiSkeleton linhas={4} />
        ) : !abertoNovo && idEdicao !== null && !itemEditando ? (
          <div className="space-y-4 text-center">
            <p className="text-sm font-medium text-zinc-700">
              Lançamento não encontrado ou não carregado na listagem atual.
            </p>
            <Button variante="light" onClick={fecharModal}>
              Fechar
            </Button>
          </div>
        ) : modalAberto ? (
          <LancamentoForm
            modo={abertoNovo ? "novo" : "editar"}
            item={itemEditando}
            categorias={catalogos.categorias}
            contas={catalogos.contas}
            falha={conflito ? null : falhaForm}
            salvando={salvando}
            formId="form-lancamento"
            ocultarAcoes
            onSalvar={(entrada) => void aoSalvar(entrada)}
            onCancelar={fecharModal}
          />
        ) : null}

        {falhaForm?.code === "registro-duplicado" && (
          <p
            className="mt-4 rounded-xl border-2 border-amber-400 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900"
            role="alert"
          >
            {falhaForm.detail ?? "Este lançamento já foi registrado."}
          </p>
        )}
      </ModalDialog>

      <ModalDialog
        aberto={confirmandoExclusao !== null}
        titulo="Excluir lançamento?"
        eyebrow="Confirmar"
        onFechar={() => setConfirmandoExclusao(null)}
        footer={
          <div className="flex flex-wrap justify-end gap-3">
            <Button variante="light" onClick={() => setConfirmandoExclusao(null)}>
              Cancelar
            </Button>
            <Button variante="dark" carregando={excluindo} onClick={() => void confirmarExclusao()}>
              Excluir lançamento
            </Button>
          </div>
        }
      >
        <p className="text-sm text-zinc-700">
          O lançamento <strong>{confirmandoExclusao?.descricao}</strong> será removido. Esta ação
          não pode ser desfeita.
        </p>
        {confirmandoExclusao?.serieId && (
          <div className="mt-4 space-y-2 rounded-xl border-2 border-zinc-200 bg-zinc-50 p-3">
            <p className="text-xs font-bold text-zinc-800">
              Este lançamento faz parte de uma série:
            </p>
            <UiRadioGroup
              value={escopoExclusao}
              onChange={(v) => setEscopoExclusao(v as EscopoSerieLancamento)}
              opcoes={opcoesEscopoExclusao}
              variante="pills"
              colunas={2}
              ariaLabel="Escopo da exclusão na série"
            />
            <p className="text-[11px] font-medium text-zinc-600">
              Lançamentos já pagos nunca são excluídos.
            </p>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
