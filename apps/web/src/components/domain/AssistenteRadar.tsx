import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { RadarResposta } from "orcamento-familiar-contracts";
import { icones } from "@/app/icons";
import { useDate } from "@/composables/useDate";
import { useMoney } from "@/composables/useMoney";

interface Props {
  radar: RadarResposta | null;
  carregando: boolean;
  erro: string | null;
  totalPendencias: number;
  onAtualizar: () => void;
  onPerguntar: (texto: string) => void;
  onNavegar: () => void;
}

export function AssistenteRadar({
  radar,
  carregando,
  erro,
  totalPendencias,
  onAtualizar,
  onPerguntar,
  onNavegar,
}: Props) {
  const navigate = useNavigate();
  const { formatar } = useMoney();
  const { formatarBR, formatarCompetenciaBR } = useDate();

  const [expandido, setExpandido] = useState(false);
  const [inicializado, setInicializado] = useState(false);

  const temItens = totalPendencias > 0;

  useEffect(() => {
    if (radar && !inicializado) {
      setExpandido(totalPendencias > 0);
      setInicializado(true);
    }
  }, [radar, totalPendencias, inicializado]);

  function irPara(caminho: string) {
    onNavegar();
    void navigate(caminho);
  }

  const IconeExpandir = expandido ? icones.abrirLista : icones.avancar;

  return (
    <section
      aria-label="Radar financeiro"
      className="rounded-xl border-2 border-[#1f1f23] bg-white shadow-[2px_2px_0_0_#1f1f23]"
    >
      <div className="flex items-center justify-between gap-2 px-3 py-2">
        <button
          type="button"
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
          aria-expanded={expandido}
          onClick={() => setExpandido((v) => !v)}
        >
          <span className="text-xs font-bold uppercase tracking-wider text-zinc-900">
            Radar financeiro
          </span>
          {totalPendencias > 0 ? (
            <span className="inline-flex min-w-[20px] items-center justify-center rounded-full border border-zinc-900 bg-amber-200 px-1.5 py-0.5 text-[10px] font-bold text-zinc-950">
              {totalPendencias}
            </span>
          ) : radar && !carregando ? (
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-900">
              Em dia
            </span>
          ) : null}
          <IconeExpandir className="h-3.5 w-3.5 shrink-0 text-zinc-600" aria-hidden="true" />
        </button>

        <button
          type="button"
          className="rounded-lg border border-zinc-900/30 bg-[#faf7f0] p-1 text-zinc-800 transition hover:bg-[#f2ede1] disabled:opacity-50"
          disabled={carregando}
          aria-label="Atualizar radar"
          title="Atualizar radar"
          onClick={onAtualizar}
        >
          <icones.desfazer
            className={`h-3.5 w-3.5 ${carregando ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
        </button>
      </div>

      {expandido && (
        <div className="border-t-2 border-dashed border-zinc-900/20 px-3 py-2.5">
          {erro ? (
            <p className="text-xs font-medium text-rose-700" role="alert">
              {erro}
            </p>
          ) : carregando && !radar ? (
            <p className="text-xs text-zinc-600">Verificando pendências...</p>
          ) : radar && !temItens ? (
            <p className="text-xs font-medium text-emerald-800">
              Tudo em dia! Nenhuma pendência encontrada no radar.
            </p>
          ) : radar ? (
            <div className="max-h-52 space-y-2.5 overflow-y-auto pr-0.5 text-xs">
              {radar.atrasados.length > 0 && (
                <div className="space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-rose-800">
                    Atrasados ({radar.atrasados.length})
                  </p>
                  {radar.atrasados.map((item) => (
                    <div
                      key={`atr-${item.id}`}
                      className="flex items-center justify-between gap-2 rounded-lg border border-rose-300 bg-rose-50 px-2 py-1.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-bold text-zinc-900">{item.descricao}</p>
                        <p className="truncate text-[11px] text-zinc-600">
                          {formatarBR(item.dataEfetiva)} · {formatar(item.valorCents)}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          className="rounded-md border border-zinc-900 bg-white px-1.5 py-0.5 text-[10px] font-bold text-zinc-900 hover:bg-[#fde68a]"
                          onClick={() =>
                            onPerguntar(
                              `Quero pagar o lançamento atrasado "${item.descricao}" (${formatar(item.valorCents)})`,
                            )
                          }
                        >
                          Perguntar
                        </button>
                        <button
                          type="button"
                          className="rounded-md border border-zinc-900/40 bg-white px-1.5 py-0.5 text-[10px] font-bold text-zinc-700 hover:bg-zinc-100"
                          onClick={() => irPara("/lancamentos")}
                        >
                          Abrir
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {radar.vencendoEm7Dias.length > 0 && (
                <div className="space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-amber-800">
                    Vencendo em 7 dias ({radar.vencendoEm7Dias.length})
                  </p>
                  {radar.vencendoEm7Dias.map((item) => (
                    <div
                      key={`v7-${item.id}`}
                      className="flex items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-2 py-1.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-bold text-zinc-900">{item.descricao}</p>
                        <p className="truncate text-[11px] text-zinc-600">
                          {formatarBR(item.dataEfetiva)} · {formatar(item.valorCents)}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          className="rounded-md border border-zinc-900 bg-white px-1.5 py-0.5 text-[10px] font-bold text-zinc-900 hover:bg-[#fde68a]"
                          onClick={() =>
                            onPerguntar(
                              `Me ajude com o lançamento "${item.descricao}" que vence em ${formatarBR(item.dataEfetiva)}`,
                            )
                          }
                        >
                          Perguntar
                        </button>
                        <button
                          type="button"
                          className="rounded-md border border-zinc-900/40 bg-white px-1.5 py-0.5 text-[10px] font-bold text-zinc-700 hover:bg-zinc-100"
                          onClick={() => irPara("/lancamentos")}
                        >
                          Abrir
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {radar.faturasFechadasNaoPagas.length > 0 && (
                <div className="space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-purple-900">
                    Faturas fechadas não pagas ({radar.faturasFechadasNaoPagas.length})
                  </p>
                  {radar.faturasFechadasNaoPagas.map((fatura) => (
                    <div
                      key={`fat-${fatura.cartaoId}-${fatura.competencia}`}
                      className="flex items-center justify-between gap-2 rounded-lg border border-purple-300 bg-purple-50 px-2 py-1.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-bold text-zinc-900">
                          {fatura.cartaoNome} · {formatarCompetenciaBR(fatura.competencia)}
                        </p>
                        <p className="truncate text-[11px] text-zinc-600">
                          {formatar(fatura.pendenteCents)} ({fatura.qtdItensPendentes}{" "}
                          {fatura.qtdItensPendentes === 1 ? "item" : "itens"})
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          className="rounded-md border border-zinc-900 bg-white px-1.5 py-0.5 text-[10px] font-bold text-zinc-900 hover:bg-[#fde68a]"
                          onClick={() =>
                            onPerguntar(
                              `Quero pagar a fatura fechada do cartão ${fatura.cartaoNome} (${formatarCompetenciaBR(fatura.competencia)})`,
                            )
                          }
                        >
                          Pagar
                        </button>
                        <button
                          type="button"
                          className="rounded-md border border-zinc-900/40 bg-white px-1.5 py-0.5 text-[10px] font-bold text-zinc-700 hover:bg-zinc-100"
                          onClick={() => irPara("/cartoes")}
                        >
                          Abrir
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {radar.importacoesFaltantes.length > 0 && (
                <div className="space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-zinc-700">
                    Importações faltantes ({radar.importacoesFaltantes.length})
                  </p>
                  {radar.importacoesFaltantes.map((imp) => (
                    <div
                      key={`imp-${imp.origemTipo}-${imp.origemId}-${imp.competencia}`}
                      className="flex items-center justify-between gap-2 rounded-lg border border-zinc-300 bg-[#faf7f0] px-2 py-1.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-bold text-zinc-900">{imp.origemNome}</p>
                        <p className="truncate text-[11px] text-zinc-600">
                          {imp.origemTipo === "cartao" ? "Fatura" : "Extrato"} ·{" "}
                          {formatarCompetenciaBR(imp.competencia)}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          className="rounded-md border border-zinc-900/40 bg-white px-1.5 py-0.5 text-[10px] font-bold text-zinc-800 hover:bg-zinc-100"
                          onClick={() =>
                            irPara(
                              imp.origemTipo === "cartao"
                                ? "/cartoes"
                                : `/contas/${imp.origemId}/extrato`,
                            )
                          }
                        >
                          Importar
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}
