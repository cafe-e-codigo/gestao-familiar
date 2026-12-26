import { useEffect, useMemo, useState } from "react";
import type { JanelaRiscoContrato, RelatorioRisco } from "orcamento-familiar-contracts";
import type { ErroApi } from "@/api/http";
import { icones } from "@/app/icons";
import { useDate } from "@/composables/useDate";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErroEstado } from "@/components/ui/ErroEstado";
import { MoneyValue } from "@/components/ui/MoneyValue";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { Button } from "@/components/ui/button";
import { UiPanel } from "@/components/ui/UiPanel";

const JANELAS: Array<{ valor: JanelaRiscoContrato; rotulo: string }> = [
  { valor: "6m", rotulo: "6m" },
  { valor: "12m", rotulo: "12m" },
  { valor: "24m", rotulo: "24m" },
];

const METODO_VAR_LABEL: Record<RelatorioRisco["metodoVar"], string> = {
  historico: "Histórico",
  parametrico: "Paramétrico",
  insuficiente: "Insuficiente",
};

const HHI_BADGE: Record<
  RelatorioRisco["nivelConcentracaoHhi"],
  { rotulo: string; classe: string }
> = {
  baixo: { rotulo: "Baixa concentração", classe: "bg-emerald-200 text-emerald-950" },
  moderado: { rotulo: "Concentração moderada", classe: "bg-amber-200 text-amber-950" },
  alto: { rotulo: "Alta concentração", classe: "bg-rose-200 text-rose-950" },
};

const LARGURA_SVG = 640;
const ALTURA_SVG = 220;
const PAD_X = 16;
const PAD_Y = 16;

interface Props {
  relatorio: RelatorioRisco | null;
  janela: JanelaRiscoContrato;
  carregando: boolean;
  erro: ErroApi | null;
  onMudarJanela: (janela: JanelaRiscoContrato) => void;
  onTentar: () => void;
  onSincronizar: () => void;
}

export function PainelRiscoCarteira({
  relatorio,
  janela,
  carregando,
  erro,
  onMudarJanela,
  onTentar,
  onSincronizar,
}: Props) {
  const { formatarBR } = useDate();

  const semSerieSuficiente =
    !relatorio ||
    relatorio.valorTotalCarteiraCents === 0 ||
    relatorio.amostraDias < 2 ||
    relatorio.metodoVar === "insuficiente";

  const [indiceFoco, setIndiceFoco] = useState<number | null>(null);
  const serie = relatorio?.serieComparativa ?? [];

  useEffect(() => {
    if (!serie || serie.length === 0) {
      setIndiceFoco(null);
      return;
    }
    setIndiceFoco(serie.length - 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [relatorio?.serieComparativa]);

  const boundsSerie = useMemo(() => {
    if (serie.length === 0) return { min: 90, max: 110 };
    let min = Infinity;
    let max = -Infinity;
    for (const p of serie) {
      for (const v of [p.carteiraBase100, p.cdiBase100, p.ipcaBase100, p.ibovBase100]) {
        if (v < min) min = v;
        if (v > max) max = v;
      }
    }
    if (!Number.isFinite(min) || !Number.isFinite(max)) return { min: 90, max: 110 };
    if (Math.abs(max - min) < 1) return { min: min - 5, max: max + 5 };
    const pad = (max - min) * 0.08;
    return { min: min - pad, max: max + pad };
  }, [serie]);

  function mapearX(idx: number, total: number): number {
    if (total <= 1) return PAD_X;
    return PAD_X + (idx / (total - 1)) * (LARGURA_SVG - PAD_X * 2);
  }

  function mapearY(valor: number): number {
    const { min, max } = boundsSerie;
    const frac = (valor - min) / (max - min);
    return ALTURA_SVG - PAD_Y - frac * (ALTURA_SVG - PAD_Y * 2);
  }

  function gerarPolyline(
    chave: "carteiraBase100" | "cdiBase100" | "ipcaBase100" | "ibovBase100",
  ): string {
    if (serie.length < 2) return "";
    return serie
      .map((p, i) => `${mapearX(i, serie.length).toFixed(1)},${mapearY(p[chave]).toFixed(1)}`)
      .join(" ");
  }

  const linhaCarteira = gerarPolyline("carteiraBase100");
  const linhaCdi = gerarPolyline("cdiBase100");
  const linhaIpca = gerarPolyline("ipcaBase100");
  const linhaIbov = gerarPolyline("ibovBase100");
  const yBase100 = mapearY(100);

  const pontoSelecionado = indiceFoco === null ? null : (serie[indiceFoco] ?? null);

  function formatarNum(valor: number | null, casas = 2): string {
    if (valor === null || !Number.isFinite(valor)) return "—";
    return valor.toLocaleString("pt-BR", {
      minimumFractionDigits: casas,
      maximumFractionDigits: casas,
    });
  }

  return (
    <UiPanel className="p-4 sm:p-6">
      <SectionTitle
        eyebrow="Análise quantitativa"
        titulo="Risco & Benchmarks"
        acao={
          <div
            className="grid w-full grid-cols-3 gap-1 rounded-xl border-2 border-zinc-900 bg-white p-1 shadow-[2px_2px_0_0_#18181b] sm:inline-flex sm:w-auto"
            role="group"
            aria-label="Janela de cálculo de risco"
          >
            {JANELAS.map((item) => (
              <button
                key={item.valor}
                type="button"
                className={`min-h-[36px] rounded-lg px-3 py-1.5 text-center text-xs font-bold transition ${
                  janela === item.valor
                    ? "bg-amber-200 text-zinc-950"
                    : "text-zinc-700 hover:bg-[#f2ede1]"
                }`}
                aria-pressed={janela === item.valor}
                onClick={() => onMudarJanela(item.valor)}
              >
                {item.rotulo}
              </button>
            ))}
          </div>
        }
      />

      {erro ? (
        <ErroEstado
          falha={erro}
          titulo="Não foi possível calcular o risco da carteira"
          onTentar={onTentar}
        />
      ) : carregando ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {Array.from({ length: 4 }, (_, n) => (
              <div key={n} className="skeleton h-20 rounded-xl" />
            ))}
          </div>
          <div className="skeleton h-56 rounded-xl" />
        </div>
      ) : semSerieSuficiente ? (
        <EmptyState
          titulo="Série histórica insuficiente para análise quantitativa"
          descricao="Cadastre posições e clique em Sincronizar Mercado (BCB / B3) para baixar cotações históricas de CDI, Selic, IPCA e Ibovespa."
          icone={icones.investimentos}
        >
          <div className="mt-4">
            <Button variante="green" className="w-full sm:w-auto" onClick={onSincronizar}>
              <icones.desfazer className="h-4 w-4" aria-hidden="true" />
              Sincronizar Mercado (BCB / B3)
            </Button>
          </div>
        </EmptyState>
      ) : relatorio ? (
        <div className="space-y-6">
          {/* Métricas Quantitativas */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="min-w-0 rounded-xl border-2 border-zinc-900 bg-[#faf7f0] p-3.5 shadow-[2px_2px_0_0_#18181b]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-bold uppercase tracking-[.12em] text-zinc-700">
                  VaR 95% Diário
                </p>
                <span className="shrink-0 rounded-md border border-zinc-900 bg-white px-1.5 py-0.5 text-[10px] font-bold">
                  {METODO_VAR_LABEL[relatorio.metodoVar]}
                </span>
              </div>
              <p className="font-mono-num mt-2 flex flex-wrap items-baseline gap-1 text-lg font-bold text-zinc-950">
                <MoneyValue centavos={relatorio.varDiario95Cents} />
                <span className="text-xs font-medium text-zinc-600">
                  ({formatarNum(relatorio.varDiario95Pct)}%)
                </span>
              </p>
              <p className="mt-1 break-words text-[11px] text-zinc-600">
                CVaR 95%: <MoneyValue centavos={relatorio.cvarDiario95Cents} /> · VaR 99%:{" "}
                {formatarNum(relatorio.varDiario99Pct)}%
              </p>
            </div>

            <div className="min-w-0 rounded-xl border-2 border-zinc-900 bg-[#faf7f0] p-3.5 shadow-[2px_2px_0_0_#18181b]">
              <p className="text-[11px] font-bold uppercase tracking-[.12em] text-zinc-700">
                Sharpe / Sortino
              </p>
              <p className="font-mono-num mt-2 text-lg font-bold text-zinc-950">
                {formatarNum(relatorio.sharpe)}
                <span className="text-sm font-medium text-zinc-500">/</span>
                {formatarNum(relatorio.sortino)}
              </p>
              <p className="mt-1 break-words text-[11px] text-zinc-600">
                Volatilidade anual: {formatarNum(relatorio.volatilidadeAnualizadaPct)}% · Amostra:{" "}
                {relatorio.amostraDias}d
              </p>
            </div>

            <div className="min-w-0 rounded-xl border-2 border-zinc-900 bg-[#faf7f0] p-3.5 shadow-[2px_2px_0_0_#18181b]">
              <p className="text-[11px] font-bold uppercase tracking-[.12em] text-zinc-700">
                Max Drawdown & Beta IBOV
              </p>
              <p className="font-mono-num mt-2 flex flex-wrap items-baseline gap-1 text-lg font-bold text-rose-700">
                -{formatarNum(relatorio.maxDrawdownPct)}%
                <span className="text-xs font-bold text-zinc-800">
                  · β {formatarNum(relatorio.betaIbovespa)}
                </span>
              </p>
              <p className="mt-1 break-words text-[11px] text-zinc-600">
                Correlação IBOV: {formatarNum(relatorio.correlacaoIbovespa)}
                {relatorio.diasRecuperacaoMaxDrawdown !== null && (
                  <> · Recup.: {relatorio.diasRecuperacaoMaxDrawdown}d</>
                )}
              </p>
            </div>

            <div className="min-w-0 rounded-xl border-2 border-zinc-900 bg-[#faf7f0] p-3.5 shadow-[2px_2px_0_0_#18181b]">
              <p className="text-[11px] font-bold uppercase tracking-[.12em] text-zinc-700">
                Diversificação & Juros +1%
              </p>
              <p className="font-mono-num mt-2 text-lg font-bold text-emerald-700">
                +{formatarNum(relatorio.beneficioDiversificacaoPct)}%
              </p>
              <p className="mt-1 break-words text-[11px] text-zinc-600">
                Choque +100 bps: <MoneyValue centavos={relatorio.choqueJurosMais100BpsCents} />
              </p>
            </div>
          </div>

          {/* Gráfico SVG Base 100 */}
          <div className="min-w-0 rounded-xl border-2 border-zinc-900 bg-white p-3.5 shadow-[2px_2px_0_0_#18181b] sm:p-4">
            <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-[.12em] text-zinc-700">
                  Retorno Comparativo Base 100 ({janela})
                </p>
                {pontoSelecionado && (
                  <p className="mt-0.5 text-xs text-zinc-600">
                    Data:{" "}
                    <strong className="font-mono-num">
                      {formatarBR(pontoSelecionado.data)}
                    </strong>
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs font-bold sm:flex sm:flex-wrap sm:items-center sm:gap-3">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-600" />
                  Carteira
                  {pontoSelecionado && (
                    <span className="font-mono-num text-emerald-700">
                      {formatarNum(pontoSelecionado.carteiraBase100, 1)}
                    </span>
                  )}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-amber-600" />
                  CDI
                  {pontoSelecionado && (
                    <span className="font-mono-num text-amber-700">
                      {formatarNum(pontoSelecionado.cdiBase100, 1)}
                    </span>
                  )}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-blue-600" />
                  IPCA
                  {pontoSelecionado && (
                    <span className="font-mono-num text-blue-700">
                      {formatarNum(pontoSelecionado.ipcaBase100, 1)}
                    </span>
                  )}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-rose-600" />
                  Ibovespa
                  {pontoSelecionado && (
                    <span className="font-mono-num text-rose-700">
                      {formatarNum(pontoSelecionado.ibovBase100, 1)}
                    </span>
                  )}
                </span>
              </div>
            </div>

            {serie.length < 2 ? (
              <EmptyState
                titulo="Sem série comparativa suficiente"
                descricao="Sincronize o mercado para comparar sua carteira contra CDI, IPCA e Ibovespa."
              />
            ) : (
              <div className="w-full">
                <svg
                  viewBox={`0 0 ${LARGURA_SVG} ${ALTURA_SVG}`}
                  className="h-44 w-full touch-pan-y sm:h-56"
                  role="img"
                  aria-label="Gráfico comparativo Base 100 entre Carteira, CDI, IPCA e Ibovespa"
                >
                  <line
                    x1={PAD_X}
                    x2={LARGURA_SVG - PAD_X}
                    y1={yBase100}
                    y2={yBase100}
                    stroke="#d4d4d8"
                    strokeDasharray="4 4"
                    strokeWidth="1.5"
                  />
                  <polyline
                    fill="none"
                    stroke="#e11d48"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={linhaIbov}
                  />
                  <polyline
                    fill="none"
                    stroke="#2563eb"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={linhaIpca}
                  />
                  <polyline
                    fill="none"
                    stroke="#d97706"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={linhaCdi}
                  />
                  <polyline
                    fill="none"
                    stroke="#059669"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={linhaCarteira}
                  />
                  {serie.map((p, idx) => (
                    <rect
                      key={p.data}
                      x={mapearX(idx, serie.length) - LARGURA_SVG / serie.length / 2}
                      y="0"
                      width={Math.max(4, LARGURA_SVG / serie.length)}
                      height={ALTURA_SVG}
                      fill="transparent"
                      className="cursor-crosshair"
                      onMouseEnter={() => setIndiceFoco(idx)}
                      onFocus={() => setIndiceFoco(idx)}
                      onClick={() => setIndiceFoco(idx)}
                      onTouchStart={() => setIndiceFoco(idx)}
                    />
                  ))}
                  {indiceFoco !== null && (
                    <line
                      x1={mapearX(indiceFoco, serie.length)}
                      x2={mapearX(indiceFoco, serie.length)}
                      y1={PAD_Y}
                      y2={ALTURA_SVG - PAD_Y}
                      stroke="#18181b"
                      strokeWidth="1"
                      strokeDasharray="2 2"
                    />
                  )}
                </svg>
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 text-[10px] font-medium text-zinc-600 sm:text-[11px]">
                  <span className="font-mono-num">{formatarBR(serie[0]?.data)}</span>
                  <span className="font-mono-num">
                    Mín {formatarNum(boundsSerie.min, 1)} · Máx {formatarNum(boundsSerie.max, 1)}
                  </span>
                  <span className="font-mono-num">
                    {formatarBR(serie[serie.length - 1]?.data)}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* FGC e Concentração HHI */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="min-w-0 rounded-xl border-2 border-zinc-900 bg-white p-3.5 shadow-[2px_2px_0_0_#18181b] sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-[.12em] text-zinc-700">
                  Exposição FGC (R$ 250k / R$ 1M)
                </p>
                <span
                  className={`shrink-0 rounded-lg border border-zinc-900 px-2 py-0.5 text-[11px] font-bold ${
                    relatorio.exposicaoFgc.excedeuGlobal
                      ? "bg-rose-200 text-rose-950"
                      : "bg-emerald-200 text-emerald-950"
                  }`}
                >
                  {relatorio.exposicaoFgc.excedeuGlobal
                    ? "Excedeu teto global"
                    : "Dentro do teto global"}
                </span>
              </div>
              <p className="mt-2 text-xs text-zinc-600">
                Total coberto:{" "}
                <strong className="font-mono-num text-zinc-950">
                  <MoneyValue centavos={relatorio.exposicaoFgc.totalCobertoCents} />
                </strong>
                {relatorio.exposicaoFgc.excessoGlobalCents > 0 && (
                  <span className="text-rose-700">
                    {" "}
                    · Excesso global:{" "}
                    <MoneyValue centavos={relatorio.exposicaoFgc.excessoGlobalCents} />
                  </span>
                )}
              </p>

              {relatorio.exposicaoFgc.instituicoes.length > 0 ? (
                <ul className="mt-3 space-y-2">
                  {relatorio.exposicaoFgc.instituicoes.map((inst) => (
                    <li
                      key={inst.instituicao}
                      className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-zinc-200 px-3 py-2 text-xs"
                    >
                      <span className="min-w-0 truncate font-bold text-zinc-900">
                        {inst.instituicao}
                      </span>
                      <span className="shrink-0 font-mono-num">
                        <MoneyValue centavos={inst.totalCents} />
                        {inst.excedeu && (
                          <span className="ml-1.5 rounded bg-rose-200 px-1.5 py-0.5 text-[10px] font-bold text-rose-950">
                            +R$ 250k
                          </span>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-xs text-zinc-600">
                  Nenhum ativo elegível ao FGC cadastrado.
                </p>
              )}
            </div>

            <div className="min-w-0 rounded-xl border-2 border-zinc-900 bg-white p-3.5 shadow-[2px_2px_0_0_#18181b] sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-[.12em] text-zinc-700">
                  Concentração HHI ({relatorio.indiceConcentracaoHhi})
                </p>
                <span
                  className={`shrink-0 rounded-lg border border-zinc-900 px-2 py-0.5 text-[11px] font-bold ${
                    HHI_BADGE[relatorio.nivelConcentracaoHhi].classe
                  }`}
                >
                  {HHI_BADGE[relatorio.nivelConcentracaoHhi].rotulo}
                </span>
              </div>

              {relatorio.topConcentrados.length > 0 && (
                <ul className="mt-3 space-y-2">
                  {relatorio.topConcentrados.map((item) => (
                    <li key={item.ativoId} className="space-y-1 text-xs">
                      <div className="flex min-w-0 items-center justify-between gap-2">
                        <span className="min-w-0 truncate font-bold text-zinc-900">
                          {item.codigo} · {item.nome}
                        </span>
                        <span className="font-mono-num shrink-0 font-bold">
                          {formatarNum(item.pesoPct, 1)}%
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full border border-zinc-900 bg-zinc-100">
                        <div
                          className="h-full bg-amber-300"
                          style={{ width: `${Math.min(100, Math.max(2, item.pesoPct))}%` }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </UiPanel>
  );
}
