import { useEffect, useMemo, useState } from "react";
import type {
  AtivoCarteiraDTO,
  AtualizarAtivo,
  CriarAtivo,
  CriarOperacao,
  JanelaRiscoContrato,
  OperacaoInvestimentoDTO,
  PosicaoAtivoDTO,
  RelatorioRisco,
  ResultadoSincronizacao,
  ResumoCarteira,
} from "orcamento-familiar-contracts";
import { ErroApi } from "@/api/http";
import { investimentos } from "@/api/modules/investimentos";
import { icones } from "@/app/icons";
import { useDate } from "@/composables/useDate";
import { toast } from "@/stores/toast";
import { InvestimentoAtivoModal } from "@/components/domain/InvestimentoAtivoModal";
import {
  InvestimentoOperacaoModal,
  type AtivoOpcao,
} from "@/components/domain/InvestimentoOperacaoModal";
import { PainelRiscoCarteira } from "@/components/domain/PainelRiscoCarteira";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErroEstado } from "@/components/ui/ErroEstado";
import { MetricCard } from "@/components/ui/MetricCard";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { MoneyValue } from "@/components/ui/MoneyValue";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { Button } from "@/components/ui/button";
import { UiPanel } from "@/components/ui/UiPanel";

const CLASSE_LABEL: Record<string, string> = {
  acao: "Ação",
  fii: "FII",
  etf: "ETF",
  bdr: "BDR",
  renda_fixa: "Renda Fixa",
  tesouro_direto: "Tesouro Direto",
  fundo: "Fundo",
  cripto: "Cripto",
  exterior: "Exterior",
};

const TIPO_OP_LABEL: Record<string, { rotulo: string; classe: string }> = {
  compra: { rotulo: "Compra", classe: "bg-emerald-200 text-emerald-950" },
  aporte: { rotulo: "Aporte", classe: "bg-emerald-200 text-emerald-950" },
  venda: { rotulo: "Venda", classe: "bg-rose-200 text-rose-950" },
  resgate: { rotulo: "Resgate", classe: "bg-rose-200 text-rose-950" },
  provento: { rotulo: "Provento", classe: "bg-amber-200 text-amber-950" },
};

const RESERVA_BADGE: Record<
  "critico" | "atencao" | "saudavel",
  { rotulo: string; classe: string }
> = {
  saudavel: { rotulo: "Saudável", classe: "bg-emerald-200 text-emerald-950" },
  atencao: { rotulo: "Atenção", classe: "bg-amber-200 text-amber-950" },
  critico: { rotulo: "Crítico", classe: "bg-rose-200 text-rose-950" },
};

const CORES_BARRA = ["#10b981", "#f59e0b", "#38bdf8", "#fb7185", "#a78bfa", "#fb923c", "#a1a1aa"];

function formatarPct(valor: number | null | undefined, casas = 2): string {
  if (valor === null || valor === undefined || !Number.isFinite(valor)) return "—";
  return `${valor.toLocaleString("pt-BR", {
    minimumFractionDigits: casas,
    maximumFractionDigits: casas,
  })}%`;
}

function formatarPctComSinal(valor: number | null | undefined, casas = 2): string {
  if (valor === null || valor === undefined || !Number.isFinite(valor)) return "—";
  const sinal = valor > 0 ? "+" : "";
  return `${sinal}${formatarPct(valor, casas)}`;
}

function formatarQuantidade(micro: number): string {
  return (micro / 1_000_000).toLocaleString("pt-BR", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 4,
  });
}

export function Investimentos() {
  const { formatarBR, formatarCompetenciaBR, formatarTimestampUTC } = useDate();

  /* ---------- Estado principal ---------- */
  const [carteira, setCarteira] = useState<ResumoCarteira | null>(null);
  const [carregandoCarteira, setCarregandoCarteira] = useState(true);
  const [erroCarteira, setErroCarteira] = useState<ErroApi | null>(null);

  const [janelaRisco, setJanelaRisco] = useState<JanelaRiscoContrato>("12m");
  const [relatorioRisco, setRelatorioRisco] = useState<RelatorioRisco | null>(null);
  const [carregandoRisco, setCarregandoRisco] = useState(true);
  const [erroRisco, setErroRisco] = useState<ErroApi | null>(null);

  const [operacoes, setOperacoes] = useState<OperacaoInvestimentoDTO[]>([]);
  const [carregandoOperacoes, setCarregandoOperacoes] = useState(true);
  const [erroOperacoes, setErroOperacoes] = useState<ErroApi | null>(null);

  const [sincronizando, setSincronizando] = useState(false);
  const [ultimaSync, setUltimaSync] = useState<ResultadoSincronizacao | null>(null);

  /* Cache local de ativos criados/editados na sessão */
  const [ativosLocais, setAtivosLocais] = useState<Record<number, AtivoCarteiraDTO>>({});

  async function carregarCarteira() {
    setCarregandoCarteira(true);
    setErroCarteira(null);
    try {
      setCarteira(await investimentos.carteira());
    } catch (e) {
      setErroCarteira(e instanceof ErroApi ? e : new ErroApi(0, null, true));
    } finally {
      setCarregandoCarteira(false);
    }
  }

  async function carregarRisco(janela: JanelaRiscoContrato = janelaRisco) {
    setCarregandoRisco(true);
    setErroRisco(null);
    try {
      setRelatorioRisco(await investimentos.risco(janela));
    } catch (e) {
      setErroRisco(e instanceof ErroApi ? e : new ErroApi(0, null, true));
    } finally {
      setCarregandoRisco(false);
    }
  }

  async function carregarOperacoes() {
    setCarregandoOperacoes(true);
    setErroOperacoes(null);
    try {
      const res = await investimentos.listarOperacoes({
        page: 1,
        pageSize: 50,
        order: "data_desc",
      });
      setOperacoes(res.itens);
    } catch (e) {
      setErroOperacoes(e instanceof ErroApi ? e : new ErroApi(0, null, true));
    } finally {
      setCarregandoOperacoes(false);
    }
  }

  async function recarregarTudo(janela: JanelaRiscoContrato = janelaRisco) {
    await Promise.all([carregarCarteira(), carregarRisco(janela), carregarOperacoes()]);
  }

  useEffect(() => {
    void recarregarTudo();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function mudarJanela(nova: JanelaRiscoContrato) {
    if (janelaRisco === nova) return;
    setJanelaRisco(nova);
    void carregarRisco(nova);
  }

  async function sincronizarMercado() {
    if (sincronizando) return;
    setSincronizando(true);
    try {
      const res = await investimentos.sincronizar();
      setUltimaSync(res);
      if (res.avisos.length > 0) {
        toast.mostrar(`Sincronizado com ${res.avisos.length} aviso(s).`, "info");
      } else {
        toast.mostrar("Mercado sincronizado (BCB / B3).", "sucesso");
      }
      await recarregarTudo();
    } catch (e) {
      const msg = e instanceof ErroApi && e.detail ? e.detail : "Falha ao sincronizar mercado.";
      toast.mostrar(msg, "erro");
    } finally {
      setSincronizando(false);
    }
  }

  /* ---------- Opções de ativos para operações ---------- */
  const ativosDisponiveis = useMemo<AtivoOpcao[]>(() => {
    const mapa = new Map<number, AtivoOpcao>();
    for (const pos of carteira?.posicoes ?? []) {
      mapa.set(pos.ativoId, {
        id: pos.ativoId,
        codigo: pos.codigo,
        nome: pos.nome,
        classe: pos.classe,
      });
    }
    for (const ativo of Object.values(ativosLocais)) {
      mapa.set(ativo.id, {
        id: ativo.id,
        codigo: ativo.codigo,
        nome: ativo.nome,
        classe: ativo.classe,
      });
    }
    return [...mapa.values()].sort((a, b) => a.codigo.localeCompare(b.codigo));
  }, [carteira?.posicoes, ativosLocais]);

  /* ---------- Modal Ativo ---------- */
  const [modalAtivoAberto, setModalAtivoAberto] = useState(false);
  const [ativoEditando, setAtivoEditando] = useState<AtivoCarteiraDTO | null>(null);
  const [posicaoEditando, setPosicaoEditando] = useState<PosicaoAtivoDTO | null>(null);
  const [salvandoAtivo, setSalvandoAtivo] = useState(false);
  const [erroAtivo, setErroAtivo] = useState<ErroApi | null>(null);

  function abrirNovoAtivo() {
    setAtivoEditando(null);
    setPosicaoEditando(null);
    setErroAtivo(null);
    setModalAtivoAberto(true);
  }

  function abrirEditarPosicao(pos: PosicaoAtivoDTO) {
    const local = ativosLocais[pos.ativoId] ?? null;
    setAtivoEditando(local);
    setPosicaoEditando(local ? null : pos);
    setErroAtivo(null);
    setModalAtivoAberto(true);
  }

  async function salvarAtivo(payload: CriarAtivo | AtualizarAtivo) {
    if (salvandoAtivo) return;
    setSalvandoAtivo(true);
    setErroAtivo(null);
    try {
      const idEdicao = ativoEditando?.id ?? posicaoEditando?.ativoId;
      if (idEdicao) {
        const atualizado = await investimentos.atualizarAtivo(idEdicao, payload as AtualizarAtivo);
        setAtivosLocais((anteriores) => ({ ...anteriores, [atualizado.id]: atualizado }));
        toast.mostrar("Ativo atualizado.", "sucesso");
      } else {
        const criado = await investimentos.criarAtivo(payload as CriarAtivo);
        setAtivosLocais((anteriores) => ({ ...anteriores, [criado.id]: criado }));
        toast.mostrar("Ativo cadastrado. Registre a primeira operação!", "sucesso");
      }
      setModalAtivoAberto(false);
      await recarregarTudo();
    } catch (e) {
      setErroAtivo(e instanceof ErroApi ? e : new ErroApi(0, null, true));
    } finally {
      setSalvandoAtivo(false);
    }
  }

  /* ---------- Modal Operação ---------- */
  const [modalOperacaoAberto, setModalOperacaoAberto] = useState(false);
  const [operacaoAtivoInicialId, setOperacaoAtivoInicialId] = useState<number | null>(null);
  const [salvandoOperacao, setSalvandoOperacao] = useState(false);
  const [erroOperacao, setErroOperacao] = useState<ErroApi | null>(null);

  function abrirNovaOperacao(ativoId?: number) {
    setOperacaoAtivoInicialId(ativoId ?? null);
    setErroOperacao(null);
    setModalOperacaoAberto(true);
  }

  async function salvarOperacao(payload: CriarOperacao) {
    if (salvandoOperacao) return;
    setSalvandoOperacao(true);
    setErroOperacao(null);
    try {
      await investimentos.criarOperacao(payload);
      toast.mostrar("Operação registrada.", "sucesso");
      setModalOperacaoAberto(false);
      await recarregarTudo();
    } catch (e) {
      setErroOperacao(e instanceof ErroApi ? e : new ErroApi(0, null, true));
    } finally {
      setSalvandoOperacao(false);
    }
  }

  /* ---------- Exclusão de Ativo / Operação ---------- */
  const [confirmandoExclusaoAtivo, setConfirmandoExclusaoAtivo] = useState<PosicaoAtivoDTO | null>(
    null,
  );
  const [excluindoAtivo, setExcluindoAtivo] = useState(false);
  const [excluindoOperacaoId, setExcluindoOperacaoId] = useState<number | null>(null);

  async function confirmarExcluirAtivo() {
    const alvo = confirmandoExclusaoAtivo;
    if (!alvo || excluindoAtivo) return;
    setExcluindoAtivo(true);
    try {
      await investimentos.excluirAtivo(alvo.ativoId);
      setAtivosLocais((anteriores) => {
        const proximo = { ...anteriores };
        delete proximo[alvo.ativoId];
        return proximo;
      });
      toast.mostrar(`Ativo ${alvo.codigo} excluído.`, "sucesso");
      setConfirmandoExclusaoAtivo(null);
      await recarregarTudo();
    } catch (e) {
      const msg = e instanceof ErroApi && e.detail ? e.detail : "Não foi possível excluir o ativo.";
      toast.mostrar(msg, "erro");
    } finally {
      setExcluindoAtivo(false);
    }
  }

  async function excluirOperacao(op: OperacaoInvestimentoDTO) {
    if (excluindoOperacaoId !== null) return;
    setExcluindoOperacaoId(op.id);
    try {
      await investimentos.excluirOperacao(op.id);
      toast.mostrar("Operação removida.", "sucesso");
      await recarregarTudo();
    } catch (e) {
      const msg =
        e instanceof ErroApi && e.detail ? e.detail : "Não foi possível remover a operação.";
      toast.mostrar(msg, "erro");
    } finally {
      setExcluindoOperacaoId(null);
    }
  }

  /* ---------- Helpers de apresentação ---------- */
  const ultimoPontoSerie = (() => {
    const serie = relatorioRisco?.serieComparativa ?? [];
    return serie.length > 0 ? serie[serie.length - 1] : null;
  })();

  const ganhoRealVsIpcaPct = (() => {
    const p = ultimoPontoSerie;
    if (!p || p.ipcaBase100 <= 0) return null;
    return (p.carteiraBase100 / p.ipcaBase100 - 1) * 100;
  })();

  const excessoSobreCdiPct = ultimoPontoSerie
    ? ultimoPontoSerie.carteiraBase100 - ultimoPontoSerie.cdiBase100
    : null;

  return (
    <div className="min-w-0 space-y-4 sm:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[.18em] text-zinc-600">
            Patrimônio & Quantitativo
          </p>
          <p className="mt-0.5 text-sm font-medium text-zinc-700">
            {carteira?.posicoes.length ?? 0} ativo(s) em custódia
          </p>
        </div>
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
          <Button variante="green" className="w-full sm:w-auto" onClick={abrirNovoAtivo}>
            <icones.adicionar className="h-4 w-4" aria-hidden="true" />
            Novo Ativo
          </Button>
          <Button
            variante="dark"
            className="w-full sm:w-auto"
            bloqueado={ativosDisponiveis.length === 0}
            onClick={() => abrirNovaOperacao()}
          >
            <icones.lancamentos className="h-4 w-4" aria-hidden="true" />
            Nova Operação
          </Button>
          <Button
            variante="light"
            className="col-span-2 w-full sm:w-auto"
            carregando={sincronizando}
            onClick={() => void sincronizarMercado()}
          >
            <icones.desfazer className="h-4 w-4" aria-hidden="true" />
            Sincronizar Mercado
          </Button>
        </div>
      </div>

      {erroCarteira ? (
        <ErroEstado
          falha={erroCarteira}
          titulo="Não foi possível carregar a carteira"
          onTentar={() => void recarregarTudo()}
        />
      ) : carregandoCarteira && !carteira ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, n) => (
            <div
              key={n}
              className="nb-panel min-w-0 rounded-2xl bg-white p-4 sm:p-5"
              aria-hidden="true"
            >
              <div className="skeleton mb-6 h-4 w-28" />
              <div className="skeleton h-8 w-40" />
              <div className="skeleton mt-3 h-4 w-32" />
            </div>
          ))}
        </div>
      ) : carteira ? (
        <div className="animate-rise grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
          <MetricCard
            rotulo="Patrimônio Consolidado"
            icone={icones.saldo}
            tom="branco"
            valor={<MoneyValue centavos={carteira.valorTotalMercadoCents} />}
          >
            <p className="mt-2 text-xs font-medium text-zinc-600">
              Investido: <MoneyValue centavos={carteira.valorTotalInvestidoCents} /> · Proventos:{" "}
              <MoneyValue centavos={carteira.proventosAcumuladosCents} />
            </p>
          </MetricCard>

          <MetricCard
            rotulo="Rentabilidade & Ganho Real"
            icone={icones.margem}
            tom={carteira.rentabilidadeTotalCents >= 0 ? "verde" : "rose"}
            valor={
              <MoneyValue
                centavos={carteira.rentabilidadeTotalCents}
                tipo={carteira.rentabilidadeTotalCents >= 0 ? "entrada" : "saida"}
              />
            }
          >
            <p className="mt-2 text-xs font-medium text-zinc-700">
              Nominal:{" "}
              <strong className="font-mono-num">
                {formatarPct(carteira.rentabilidadeTotalPct)}
              </strong>
              {ganhoRealVsIpcaPct !== null ? (
                <>
                  {" "}
                  · Real (vs IPCA):{" "}
                  <strong className="font-mono-num">{formatarPct(ganhoRealVsIpcaPct)}</strong>
                </>
              ) : (
                <> · Sincronize para comparar vs CDI/IPCA</>
              )}
            </p>
          </MetricCard>

          <MetricCard
            rotulo="Reserva de Emergência"
            icone={icones.escudo}
            tom="ambar"
            valor={
              relatorioRisco?.reservaEmergencia.mesesCobertura !== null &&
              relatorioRisco?.reservaEmergencia.mesesCobertura !== undefined ? (
                `${relatorioRisco.reservaEmergencia.mesesCobertura.toFixed(1)} meses`
              ) : (
                "—"
              )
            }
          >
            {relatorioRisco ? (
              <div className="mt-2 space-y-1.5 text-xs text-zinc-700">
                <span
                  className={`inline-block rounded-lg border border-zinc-900 px-2 py-0.5 text-[11px] font-bold ${
                    RESERVA_BADGE[relatorioRisco.reservaEmergencia.status].classe
                  }`}
                >
                  {RESERVA_BADGE[relatorioRisco.reservaEmergencia.status].rotulo}
                </span>
                <p>
                  Liquidez D+0/D+1:{" "}
                  <MoneyValue centavos={relatorioRisco.reservaEmergencia.totalLiquidoCents} />
                </p>
              </div>
            ) : (
              <p className="mt-2 text-xs text-zinc-600">Calculando cobertura familiar…</p>
            )}
          </MetricCard>

          <MetricCard
            rotulo="Risco da Carteira (VaR 95%)"
            icone={icones.balanca}
            tom="branco"
            valor={
              relatorioRisco && relatorioRisco.metodoVar !== "insuficiente" ? (
                <MoneyValue centavos={relatorioRisco.varDiario95Cents} />
              ) : (
                "—"
              )
            }
          >
            <p className="mt-2 text-xs font-medium text-zinc-600">
              {relatorioRisco && relatorioRisco.metodoVar !== "insuficiente" ? (
                <>
                  Volatilidade anual:{" "}
                  <strong className="font-mono-num">
                    {formatarPct(relatorioRisco.volatilidadeAnualizadaPct)}
                  </strong>
                </>
              ) : (
                "Sincronize o mercado para calcular VaR e volatilidade."
              )}
            </p>
          </MetricCard>
        </div>
      ) : null}

      <UiPanel className="p-4 sm:p-5">
        <div className="flex flex-col gap-1.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-2">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[.18em] text-zinc-600">
              Referências Oficiais (BCB · Olinda · B3)
            </p>
            <h3 className="font-display text-lg leading-tight">Indicadores Macro & Benchmarks</h3>
          </div>
          {ultimaSync && (
            <p className="break-words text-xs font-medium text-zinc-600">
              Última sincronização: {formatarTimestampUTC(ultimaSync.atualizadoEm)} ·{" "}
              {ultimaSync.ativosAtualizados} ativo(s) atualizado(s)
            </p>
          )}
        </div>

        {ultimoPontoSerie ? (
          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
            <div className="min-w-0 rounded-xl border-2 border-zinc-900 bg-[#faf7f0] p-2.5 sm:p-3">
              <p className="text-[10px] font-bold uppercase tracking-[.12em] text-zinc-600">
                CDI ({janelaRisco})
              </p>
              <p className="font-mono-num mt-1 break-words text-sm font-bold text-zinc-950 sm:text-base">
                {formatarPct(ultimoPontoSerie.cdiBase100 - 100)}
              </p>
            </div>
            <div className="min-w-0 rounded-xl border-2 border-zinc-900 bg-[#faf7f0] p-2.5 sm:p-3">
              <p className="text-[10px] font-bold uppercase tracking-[.12em] text-zinc-600">
                IPCA ({janelaRisco})
              </p>
              <p className="font-mono-num mt-1 break-words text-sm font-bold text-zinc-950 sm:text-base">
                {formatarPct(ultimoPontoSerie.ipcaBase100 - 100)}
              </p>
            </div>
            <div className="min-w-0 rounded-xl border-2 border-zinc-900 bg-[#faf7f0] p-2.5 sm:p-3">
              <p className="text-[10px] font-bold uppercase tracking-[.12em] text-zinc-600">
                Ibovespa ({janelaRisco})
              </p>
              <p className="font-mono-num mt-1 break-words text-sm font-bold text-zinc-950 sm:text-base">
                {formatarPct(ultimoPontoSerie.ibovBase100 - 100)}
              </p>
            </div>
            <div className="min-w-0 rounded-xl border-2 border-zinc-900 bg-[#faf7f0] p-2.5 sm:p-3">
              <p className="text-[10px] font-bold uppercase tracking-[.12em] text-zinc-600">
                Alpha vs CDI ({janelaRisco})
              </p>
              <p
                className={`font-mono-num mt-1 break-words text-sm font-bold sm:text-base ${
                  (excessoSobreCdiPct ?? 0) >= 0 ? "text-emerald-700" : "text-rose-700"
                }`}
              >
                {formatarPct(excessoSobreCdiPct)}
              </p>
            </div>
          </div>
        ) : (
          <p className="mt-3 text-xs text-zinc-600">
            Nenhuma série oficial carregada ainda para esta janela. Clique em{" "}
            <strong>"Sincronizar Mercado (BCB / B3)"</strong> no topo para importar Selic, CDI,
            IPCA, IGP-M, PTAX, Boletim Focus e cotações B3.
          </p>
        )}

        <div className="mt-3 min-w-0 rounded-xl border-2 border-zinc-900 bg-white p-3 shadow-[2px_2px_0_0_#18181b] sm:p-4">
          <div className="flex flex-col gap-1 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-2">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[.12em] text-zinc-600">
                IGP-M (12m)
              </p>
              <p className="font-mono-num mt-1 break-words text-sm font-bold text-zinc-950 sm:text-base">
                {relatorioRisco ? formatarPct(relatorioRisco.igpm.acumulado12mPct) : "—"}
              </p>
            </div>
            <p className="text-[11px] font-medium text-zinc-600">
              Acumulado composto dos últimos 12 meses (FGV)
            </p>
          </div>

          {relatorioRisco && erroRisco && (
            <p
              role="status"
              className="mt-2 inline-block rounded-lg border-2 border-zinc-900 bg-amber-200 px-2 py-0.5 text-[11px] font-bold text-amber-950"
            >
              Dados desatualizados — não foi possível recarregar o IGP-M.
            </p>
          )}

          {relatorioRisco ? (
            relatorioRisco.igpm.meses.length > 0 ? (
              <details className="group mt-2">
                <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 rounded-lg border-2 border-zinc-900 bg-[#faf7f0] px-2.5 py-1 text-[11px] font-bold text-zinc-900 transition hover:bg-[#f2ede1] focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-emerald-700 [&::-webkit-details-marker]:hidden">
                  <span
                    className="font-mono-num inline-block transition-transform group-open:rotate-90"
                    aria-hidden="true"
                  >
                    ▸
                  </span>
                  Mês a mês ({relatorioRisco.igpm.meses.length})
                </summary>
                <ul className="mt-2 grid grid-cols-1 gap-x-4 sm:grid-cols-2 lg:grid-cols-3">
                  {relatorioRisco.igpm.meses.map((mes) => {
                    const positiva = mes.variacaoPct >= 0;
                    return (
                      <li
                        key={mes.competencia}
                        className="flex min-w-0 items-center justify-between gap-2 border-b border-zinc-200 py-1.5 text-xs"
                      >
                        <span className="font-medium text-zinc-700">
                          {formatarCompetenciaBR(mes.competencia) || mes.competencia}
                        </span>
                        <span
                          className={`font-mono-num shrink-0 font-bold ${
                            positiva ? "text-emerald-700" : "text-rose-700"
                          }`}
                        >
                          {formatarPctComSinal(mes.variacaoPct)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </details>
            ) : (
              <p className="mt-2 text-xs text-zinc-600">
                Sem variações mensais do IGP-M carregadas. Clique em{" "}
                <strong>"Sincronizar Mercado (BCB / B3)"</strong> no topo para carregar o IGP-M.
              </p>
            )
          ) : carregandoRisco && !erroRisco ? (
            <p className="mt-2 text-xs text-zinc-600" role="status">
              Carregando IGP-M…
            </p>
          ) : (
            <p className="mt-2 text-xs text-zinc-600">
              IGP-M indisponível no momento. Tente sincronizar o mercado novamente.
            </p>
          )}
        </div>

        {ultimaSync && ultimaSync.avisos.length > 0 && (
          <ul className="mt-3 space-y-1">
            {ultimaSync.avisos.map((aviso, idx) => (
              <li
                key={idx}
                className="rounded-lg border border-amber-400 bg-amber-100 px-3 py-1.5 text-xs font-medium text-amber-950"
              >
                {aviso}
              </li>
            ))}
          </ul>
        )}
      </UiPanel>

      {carteira && carteira.posicoes.length > 0 && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <UiPanel className="p-4 sm:p-5">
            <SectionTitle eyebrow="Distribuição" titulo="Alocação por Classe" />
            <svg
              viewBox="0 0 400 24"
              className="h-6 w-full overflow-hidden rounded-lg border-2 border-zinc-900"
              role="img"
              aria-label="Barra de alocação por classe"
            >
              {carteira.alocacaoPorClasse.map((item, idx) => (
                <rect
                  key={item.classe}
                  x={carteira.alocacaoPorClasse
                    .slice(0, idx)
                    .reduce((s, x) => s + x.pesoPct * 4, 0)}
                  y="0"
                  width={Math.max(2, item.pesoPct * 4)}
                  height="24"
                  fill={CORES_BARRA[idx % CORES_BARRA.length]}
                />
              ))}
            </svg>
            <ul className="mt-3 space-y-1.5 text-xs">
              {carteira.alocacaoPorClasse.map((item, idx) => (
                <li
                  key={item.classe}
                  className="flex min-w-0 items-center justify-between gap-2"
                >
                  <span className="inline-flex min-w-0 items-center gap-2 font-bold text-zinc-900">
                    <span
                      className="h-3 w-3 shrink-0 rounded-sm border border-zinc-900"
                      style={{ backgroundColor: CORES_BARRA[idx % CORES_BARRA.length] }}
                    />
                    <span className="truncate">{CLASSE_LABEL[item.classe] ?? item.classe}</span>
                  </span>
                  <span className="font-mono-num shrink-0 text-right text-zinc-700">
                    <MoneyValue centavos={item.valorMercadoCents} /> ·{" "}
                    {formatarPct(item.pesoPct, 1)}
                  </span>
                </li>
              ))}
            </ul>
          </UiPanel>

          <UiPanel className="p-4 sm:p-5">
            <SectionTitle eyebrow="Exposição" titulo="Alocação por Indexador" />
            <svg
              viewBox="0 0 400 24"
              className="h-6 w-full overflow-hidden rounded-lg border-2 border-zinc-900"
              role="img"
              aria-label="Barra de alocação por indexador"
            >
              {carteira.alocacaoPorIndexador.map((item, idx) => (
                <rect
                  key={item.indexador}
                  x={carteira.alocacaoPorIndexador
                    .slice(0, idx)
                    .reduce((s, x) => s + x.pesoPct * 4, 0)}
                  y="0"
                  width={Math.max(2, item.pesoPct * 4)}
                  height="24"
                  fill={CORES_BARRA[idx % CORES_BARRA.length]}
                />
              ))}
            </svg>
            <ul className="mt-3 space-y-1.5 text-xs">
              {carteira.alocacaoPorIndexador.map((item, idx) => (
                <li
                  key={item.indexador}
                  className="flex min-w-0 items-center justify-between gap-2"
                >
                  <span className="inline-flex min-w-0 items-center gap-2 font-bold text-zinc-900">
                    <span
                      className="h-3 w-3 shrink-0 rounded-sm border border-zinc-900"
                      style={{ backgroundColor: CORES_BARRA[idx % CORES_BARRA.length] }}
                    />
                    <span className="truncate">{item.indexador}</span>
                  </span>
                  <span className="font-mono-num shrink-0 text-right text-zinc-700">
                    <MoneyValue centavos={item.valorMercadoCents} /> ·{" "}
                    {formatarPct(item.pesoPct, 1)}
                  </span>
                </li>
              ))}
            </ul>
          </UiPanel>
        </div>
      )}

      <UiPanel className="p-4 sm:p-6">
        <SectionTitle eyebrow="Custódia" titulo="Posições da Carteira" />

        {!carteira || carteira.posicoes.length === 0 ? (
          <EmptyState
            titulo="Nenhum ativo com posição na carteira"
            descricao="Cadastre seu primeiro ativo (CDB, Tesouro, Ação ou FII) e registre uma operação de compra ou aporte."
            icone={icones.investimentos}
          >
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Button variante="green" onClick={abrirNovoAtivo}>
                <icones.adicionar className="h-4 w-4" aria-hidden="true" />
                Novo Ativo
              </Button>
              {ativosDisponiveis.length > 0 && (
                <Button variante="dark" onClick={() => abrirNovaOperacao()}>
                  Registrar Operação
                </Button>
              )}
            </div>
          </EmptyState>
        ) : (
          <>
            <div className="space-y-3 lg:hidden">
              {carteira.posicoes.map((pos) => (
                <article
                  key={pos.ativoId}
                  className="rounded-xl border-2 border-zinc-900 bg-white p-3.5 shadow-[2px_2px_0_0_#18181b]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="font-mono-num text-sm font-bold text-zinc-950">
                          {pos.codigo}
                        </p>
                        <span className="rounded-md border border-zinc-900 bg-[#faf7f0] px-1.5 py-0.5 text-[10px] font-bold">
                          {CLASSE_LABEL[pos.classe] ?? pos.classe} · {pos.indexador}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-zinc-600">{pos.nome}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-sm font-bold text-zinc-950">
                        <MoneyValue centavos={pos.valorMercadoCents} />
                      </p>
                      <span className="font-mono-num text-[11px] font-bold text-zinc-600">
                        {formatarPct(pos.pesoPct, 1)} da carteira
                      </span>
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg border border-zinc-200 bg-[#faf7f0] p-2.5 text-xs">
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-[.1em] text-zinc-600">
                        Investido
                      </p>
                      <p className="font-mono-num mt-0.5 font-bold text-zinc-950">
                        <MoneyValue centavos={pos.valorInvestidoCents} />
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-[.1em] text-zinc-600">
                        Rentabilidade
                      </p>
                      <p className="font-mono-num mt-0.5 font-bold">
                        <MoneyValue
                          centavos={pos.rentabilidadeCents}
                          tipo={pos.rentabilidadeCents >= 0 ? "entrada" : "saida"}
                        />
                        <span className="ml-1 text-[11px] text-zinc-600">
                          ({formatarPct(pos.rentabilidadePct)})
                        </span>
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-[.1em] text-zinc-600">
                        Quantidade
                      </p>
                      <p className="font-mono-num mt-0.5 font-bold text-zinc-950">
                        {formatarQuantidade(pos.quantidadeMicro)}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-[.1em] text-zinc-600">
                        Preço médio
                      </p>
                      <p className="font-mono-num mt-0.5 font-bold text-zinc-950">
                        <MoneyValue centavos={pos.precoMedioCents} />
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-end gap-1.5 border-t border-zinc-200 pt-2.5">
                    <button
                      type="button"
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border-2 border-zinc-900 bg-emerald-100 px-2.5 py-1.5 text-xs font-bold text-zinc-900 transition hover:bg-emerald-200"
                      aria-label={`Nova operação em ${pos.codigo}`}
                      onClick={() => abrirNovaOperacao(pos.ativoId)}
                    >
                      <icones.adicionar className="h-3.5 w-3.5" aria-hidden="true" />
                      Operar
                    </button>
                    <button
                      type="button"
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border-2 border-zinc-900 bg-white px-2.5 py-1.5 text-xs font-bold text-zinc-900 transition hover:bg-[#f2ede1]"
                      aria-label={`Editar ${pos.codigo}`}
                      onClick={() => abrirEditarPosicao(pos)}
                    >
                      <icones.editar className="h-3.5 w-3.5" aria-hidden="true" />
                      Editar
                    </button>
                    <button
                      type="button"
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border-2 border-zinc-900 bg-rose-100 px-2.5 py-1.5 text-xs font-bold text-rose-950 transition hover:bg-rose-200"
                      aria-label={`Excluir ${pos.codigo}`}
                      onClick={() => setConfirmandoExclusaoAtivo(pos)}
                    >
                      <icones.excluir className="h-3.5 w-3.5" aria-hidden="true" />
                      Excluir
                    </button>
                  </div>
                </article>
              ))}
            </div>

            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full min-w-[680px] border-collapse text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b-2 border-zinc-900 text-[11px] font-bold uppercase tracking-[.12em] text-zinc-700">
                    <th className="py-2.5 pr-3">Ativo</th>
                    <th className="px-3 py-2.5">Classe / Index.</th>
                    <th className="px-3 py-2.5 text-right">Qtd</th>
                    <th className="px-3 py-2.5 text-right">Investido</th>
                    <th className="px-3 py-2.5 text-right">Mercado</th>
                    <th className="px-3 py-2.5 text-right">Rentab.</th>
                    <th className="px-3 py-2.5 text-right">Peso</th>
                    <th className="py-2.5 pl-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200">
                  {carteira.posicoes.map((pos) => (
                    <tr key={pos.ativoId} className="hover:bg-[#faf7f0]">
                      <td className="py-3 pr-3">
                        <p className="font-mono-num font-bold text-zinc-950">{pos.codigo}</p>
                        <p className="max-w-[200px] truncate text-xs text-zinc-600">{pos.nome}</p>
                      </td>
                      <td className="px-3 py-3">
                        <span className="rounded-md border border-zinc-900 bg-white px-2 py-0.5 text-[11px] font-bold">
                          {CLASSE_LABEL[pos.classe] ?? pos.classe} · {pos.indexador}
                        </span>
                      </td>
                      <td className="font-mono-num px-3 py-3 text-right">
                        {formatarQuantidade(pos.quantidadeMicro)}
                      </td>
                      <td className="px-3 py-3 text-right">
                        <MoneyValue centavos={pos.valorInvestidoCents} />
                      </td>
                      <td className="px-3 py-3 text-right font-bold">
                        <MoneyValue centavos={pos.valorMercadoCents} />
                      </td>
                      <td className="px-3 py-3 text-right">
                        <MoneyValue
                          centavos={pos.rentabilidadeCents}
                          tipo={pos.rentabilidadeCents >= 0 ? "entrada" : "saida"}
                        />
                        <span className="font-mono-num block text-[11px] text-zinc-600">
                          {formatarPct(pos.rentabilidadePct)}
                        </span>
                      </td>
                      <td className="font-mono-num px-3 py-3 text-right font-bold">
                        {formatarPct(pos.pesoPct, 1)}
                      </td>
                      <td className="py-3 pl-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            className="rounded-lg border border-zinc-900 bg-emerald-100 p-1.5 text-zinc-900 transition hover:bg-emerald-200"
                            title="Nova operação neste ativo"
                            aria-label={`Nova operação em ${pos.codigo}`}
                            onClick={() => abrirNovaOperacao(pos.ativoId)}
                          >
                            <icones.adicionar className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="rounded-lg border border-zinc-900 bg-white p-1.5 text-zinc-900 transition hover:bg-[#f2ede1]"
                            title="Editar ativo"
                            aria-label={`Editar ${pos.codigo}`}
                            onClick={() => abrirEditarPosicao(pos)}
                          >
                            <icones.editar className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="rounded-lg border border-zinc-900 bg-rose-100 p-1.5 text-rose-950 transition hover:bg-rose-200"
                            title="Excluir ativo"
                            aria-label={`Excluir ${pos.codigo}`}
                            onClick={() => setConfirmandoExclusaoAtivo(pos)}
                          >
                            <icones.excluir className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </UiPanel>

      <PainelRiscoCarteira
        relatorio={relatorioRisco}
        janela={janelaRisco}
        carregando={carregandoRisco}
        erro={erroRisco}
        onMudarJanela={mudarJanela}
        onTentar={() => void carregarRisco()}
        onSincronizar={() => void sincronizarMercado()}
      />

      <UiPanel className="p-4 sm:p-6">
        <SectionTitle eyebrow="Extrato" titulo="Histórico de Operações" />

        {erroOperacoes ? (
          <ErroEstado
            falha={erroOperacoes}
            titulo="Não foi possível carregar as operações"
            onTentar={() => void carregarOperacoes()}
          />
        ) : !carregandoOperacoes && operacoes.length === 0 ? (
          <EmptyState
            titulo="Nenhuma operação registrada"
            descricao="Registre compras, aportes, vendas, resgates ou proventos para acompanhar sua rentabilidade."
          />
        ) : (
          <>
            <div className="space-y-2.5 lg:hidden">
              {operacoes.map((op) => (
                <article
                  key={op.id}
                  className="rounded-xl border-2 border-zinc-900 bg-white p-3 shadow-[2px_2px_0_0_#18181b]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-block rounded-lg border border-zinc-900 px-2 py-0.5 text-[11px] font-bold ${
                            TIPO_OP_LABEL[op.tipo]?.classe ?? "bg-zinc-100"
                          }`}
                        >
                          {TIPO_OP_LABEL[op.tipo]?.rotulo ?? op.tipo}
                        </span>
                        <span className="font-mono-num text-[11px] font-medium text-zinc-600">
                          {formatarBR(op.data)}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-xs font-bold text-zinc-950">
                        {op.codigoAtivo ?? `#${op.ativoId}`}
                        {op.nomeAtivo && (
                          <span className="font-normal text-zinc-600"> · {op.nomeAtivo}</span>
                        )}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-sm font-bold text-zinc-950">
                        <MoneyValue centavos={op.valorTotalCentavos} />
                      </p>
                      <p className="font-mono-num mt-0.5 text-[11px] text-zinc-600">
                        {formatarQuantidade(op.quantidadeMicro)} ×{" "}
                        <MoneyValue centavos={op.precoUnitarioCentavos} />
                      </p>
                    </div>
                  </div>

                  <div className="mt-2 flex justify-end border-t border-zinc-200 pt-2">
                    <button
                      type="button"
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border-2 border-zinc-900 bg-rose-100 px-2.5 py-1 text-xs font-bold text-rose-950 transition hover:bg-rose-200 disabled:opacity-50"
                      disabled={excluindoOperacaoId === op.id}
                      aria-label={`Remover operação ${op.id}`}
                      onClick={() => void excluirOperacao(op)}
                    >
                      <icones.excluir className="h-3.5 w-3.5" aria-hidden="true" />
                      Remover
                    </button>
                  </div>
                </article>
              ))}
            </div>

            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full min-w-[600px] border-collapse text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b-2 border-zinc-900 text-[11px] font-bold uppercase tracking-[.12em] text-zinc-700">
                    <th className="py-2.5 pr-3">Data</th>
                    <th className="px-3 py-2.5">Ativo</th>
                    <th className="px-3 py-2.5">Tipo</th>
                    <th className="px-3 py-2.5 text-right">Qtd</th>
                    <th className="px-3 py-2.5 text-right">Preço Unit.</th>
                    <th className="px-3 py-2.5 text-right">Total</th>
                    <th className="py-2.5 pl-3 text-right">Remover</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200">
                  {operacoes.map((op) => (
                    <tr key={op.id} className="hover:bg-[#faf7f0]">
                      <td className="font-mono-num py-2.5 pr-3 text-zinc-700">
                        {formatarBR(op.data)}
                      </td>
                      <td className="px-3 py-2.5 font-bold text-zinc-950">
                        {op.codigoAtivo ?? `#${op.ativoId}`}
                        {op.nomeAtivo && (
                          <span className="block text-xs font-normal text-zinc-600">
                            {op.nomeAtivo}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`inline-block rounded-lg border border-zinc-900 px-2 py-0.5 text-[11px] font-bold ${
                            TIPO_OP_LABEL[op.tipo]?.classe ?? "bg-zinc-100"
                          }`}
                        >
                          {TIPO_OP_LABEL[op.tipo]?.rotulo ?? op.tipo}
                        </span>
                      </td>
                      <td className="font-mono-num px-3 py-2.5 text-right">
                        {formatarQuantidade(op.quantidadeMicro)}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <MoneyValue centavos={op.precoUnitarioCentavos} />
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold">
                        <MoneyValue centavos={op.valorTotalCentavos} />
                      </td>
                      <td className="py-2.5 pl-3 text-right">
                        <button
                          type="button"
                          className="rounded-lg border border-zinc-900 bg-rose-100 p-1.5 text-rose-950 transition hover:bg-rose-200 disabled:opacity-50"
                          disabled={excluindoOperacaoId === op.id}
                          aria-label={`Remover operação ${op.id}`}
                          onClick={() => void excluirOperacao(op)}
                        >
                          <icones.excluir className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </UiPanel>

      <InvestimentoAtivoModal
        aberto={modalAtivoAberto}
        ativoEditando={ativoEditando}
        posicaoFallback={posicaoEditando}
        salvando={salvandoAtivo}
        erro={erroAtivo}
        onFechar={() => setModalAtivoAberto(false)}
        onSalvar={(payload) => void salvarAtivo(payload)}
      />

      <InvestimentoOperacaoModal
        aberto={modalOperacaoAberto}
        ativos={ativosDisponiveis}
        ativoInicialId={operacaoAtivoInicialId}
        salvando={salvandoOperacao}
        erro={erroOperacao}
        onFechar={() => setModalOperacaoAberto(false)}
        onSalvar={(payload) => void salvarOperacao(payload)}
      />

      <ModalDialog
        aberto={confirmandoExclusaoAtivo !== null}
        titulo="Excluir ativo"
        eyebrow="Confirmação"
        onFechar={() => setConfirmandoExclusaoAtivo(null)}
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              variante="light"
              className="w-full sm:w-auto"
              onClick={() => setConfirmandoExclusaoAtivo(null)}
            >
              Cancelar
            </Button>
            <Button
              variante="dark"
              className="w-full sm:w-auto"
              carregando={excluindoAtivo}
              onClick={() => void confirmarExcluirAtivo()}
            >
              Confirmar exclusão
            </Button>
          </div>
        }
      >
        <p className="text-sm text-zinc-700">
          Deseja excluir o ativo{" "}
          <strong>
            {confirmandoExclusaoAtivo?.codigo} — {confirmandoExclusaoAtivo?.nome}
          </strong>{" "}
          e todas as suas operações? Essa ação não pode ser desfeita.
        </p>
      </ModalDialog>
    </div>
  );
}
