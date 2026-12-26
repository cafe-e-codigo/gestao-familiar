import { useEffect, useState } from "react";
import type { AcaoPropostaHitl, PropostaHitl, StatusPropostaHitl } from "orcamento-familiar-contracts";
import { icones } from "@/app/icons";

const ROTULO_ACAO: Record<AcaoPropostaHitl, string> = {
  criar_lancamento: "Criar lançamento",
  pagar_lancamento: "Pagar lançamento",
  pagar_fatura: "Pagar fatura",
};

const ROTULO_STATUS: Record<StatusPropostaHitl, string> = {
  pendente: "Aguardando confirmação",
  confirmada: "Confirmada",
  cancelada: "Cancelada",
  expirada: "Expirada",
  falhou: "Falhou",
};

export function AssistenteCartaoHitl({
  proposta,
  processando,
  onConfirmar,
  onCancelar,
}: {
  proposta: PropostaHitl;
  processando: boolean;
  onConfirmar: (id: number) => void;
  onCancelar: (id: number) => void;
}) {
  const [agoraMs, setAgoraMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setAgoraMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const expiraMs = Date.parse(proposta.expiraEm);
  const segundosRestantes = Number.isFinite(expiraMs)
    ? Math.max(0, Math.floor((expiraMs - agoraMs) / 1000))
    : 0;
  const expiradaLocal =
    proposta.status === "expirada" ||
    (proposta.status === "pendente" && segundosRestantes <= 0);
  const contadorFormatado = `${String(Math.floor(segundosRestantes / 60)).padStart(2, "0")}:${String(
    segundosRestantes % 60,
  ).padStart(2, "0")}`;
  const podeAgir = proposta.status === "pendente" && !expiradaLocal;

  return (
    <article
      className={`rounded-xl border-2 p-3 shadow-[2px_2px_0_0_#18181b] ${
        proposta.destaqueAtencao ? "border-amber-900 bg-amber-50" : "border-zinc-900 bg-white"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span
            className={`rounded-md border border-zinc-900 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
              proposta.destaqueAtencao
                ? "bg-amber-300 text-zinc-950"
                : "bg-[#e9d5ff] text-purple-950"
            }`}
          >
            {ROTULO_ACAO[proposta.acao]}
          </span>
          {proposta.destaqueAtencao && (
            <span className="inline-flex items-center gap-1 rounded-md bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-900">
              <icones.alerta className="h-3 w-3" aria-hidden="true" />
              Atenção reforçada
            </span>
          )}
        </div>

        {podeAgir ? (
          <span
            className={`inline-flex items-center gap-1 font-mono-num text-[11px] font-bold ${
              segundosRestantes <= 60 ? "text-rose-700" : "text-zinc-700"
            }`}
            title="Tempo restante para confirmar"
          >
            <icones.relogio className="h-3.5 w-3.5" aria-hidden="true" />
            {contadorFormatado}
          </span>
        ) : (
          <span
            className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
              proposta.status === "confirmada"
                ? "bg-emerald-100 text-emerald-900"
                : proposta.status === "cancelada"
                  ? "bg-zinc-200 text-zinc-700"
                  : "bg-rose-100 text-rose-900"
            }`}
          >
            {expiradaLocal ? "Expirada" : ROTULO_STATUS[proposta.status]}
          </span>
        )}
      </div>

      <p className="mt-2 whitespace-pre-line text-xs font-semibold leading-relaxed text-zinc-900">
        {proposta.resumoLegivel}
      </p>

      {podeAgir && (
        <div className="mt-3 flex items-center gap-2">
          <button
            type="button"
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border-2 border-zinc-900 bg-[#a7f3d0] px-3 py-1.5 text-xs font-bold text-emerald-950 shadow-[2px_2px_0_0_#18181b] transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={processando}
            onClick={() => onConfirmar(proposta.id)}
          >
            <icones.confirmar className="h-3.5 w-3.5" aria-hidden="true" />
            {processando ? "Confirmando..." : "Confirmar"}
          </button>
          <button
            type="button"
            className="inline-flex items-center justify-center rounded-lg border-2 border-zinc-900 bg-white px-3 py-1.5 text-xs font-bold text-zinc-800 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={processando}
            onClick={() => onCancelar(proposta.id)}
          >
            Cancelar
          </button>
        </div>
      )}
    </article>
  );
}
