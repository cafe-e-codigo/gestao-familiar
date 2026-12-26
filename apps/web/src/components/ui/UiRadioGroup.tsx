import type { KeyboardEvent } from "react";

export interface OpcaoRadio {
  valor: string | number;
  rotulo: string;
  descricao?: string;
  tom?: "mint" | "rose" | "amber" | "ink";
}

interface Props {
  value: string | number;
  onChange: (valor: string | number) => void;
  opcoes: OpcaoRadio[];
  variante?: "pills" | "classic";
  colunas?: 2 | 3;
  ariaLabel?: string;
}

function classeTomAtivo(tom: OpcaoRadio["tom"]): string {
  switch (tom) {
    case "rose":
      return "bg-rose-200 text-rose-950";
    case "amber":
      return "bg-[#fde68a] text-amber-950";
    case "ink":
      return "bg-[#1f1f23] text-white";
    default:
      return "bg-[#a7f3d0] text-emerald-950";
  }
}

export function UiRadioGroup({
  value,
  onChange,
  opcoes,
  variante = "pills",
  colunas = 2,
  ariaLabel,
}: Props) {
  function aoTeclar(evento: KeyboardEvent, idxAtual: number) {
    if (
      evento.key !== "ArrowRight" &&
      evento.key !== "ArrowDown" &&
      evento.key !== "ArrowLeft" &&
      evento.key !== "ArrowUp"
    ) {
      return;
    }
    evento.preventDefault();
    const delta = evento.key === "ArrowRight" || evento.key === "ArrowDown" ? 1 : -1;
    const proximo = (idxAtual + delta + opcoes.length) % opcoes.length;
    const alvo = opcoes[proximo];
    if (alvo) onChange(alvo.valor);
  }

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={
        variante === "pills"
          ? `grid gap-2 ${colunas === 3 ? "grid-cols-3" : "grid-cols-2"}`
          : "space-y-2"
      }
    >
      {variante === "pills"
        ? opcoes.map((opcao, idx) => (
            <button
              key={String(opcao.valor)}
              type="button"
              role="radio"
              aria-checked={value === opcao.valor}
              className={`nb-chip min-w-0 py-2.5 text-center text-xs font-bold leading-snug transition sm:px-3 sm:py-3 sm:text-sm ${
                colunas === 3 ? "px-1.5 break-words whitespace-normal" : "px-2 break-words"
              } ${
                value === opcao.valor
                  ? classeTomAtivo(opcao.tom)
                  : "bg-white text-zinc-700 opacity-80 hover:opacity-100"
              }`}
              onClick={() => onChange(opcao.valor)}
              onKeyDown={(evento) => aoTeclar(evento, idx)}
            >
              {opcao.rotulo}
            </button>
          ))
        : opcoes.map((opcao, idx) => (
            <button
              key={String(opcao.valor)}
              type="button"
              role="radio"
              aria-checked={value === opcao.valor}
              className={`flex w-full items-center gap-3 rounded-xl border-2 px-3 py-2.5 text-left transition ${
                value === opcao.valor
                  ? "border-[#1f1f23] bg-[#faf7f0] shadow-[2px_2px_0_#1f1f23]"
                  : "border-zinc-300 bg-white hover:border-[#1f1f23]"
              }`}
              onClick={() => onChange(opcao.valor)}
              onKeyDown={(evento) => aoTeclar(evento, idx)}
            >
              <span
                className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 border-[#1f1f23] bg-white"
                aria-hidden="true"
              >
                {value === opcao.valor && (
                  <span className="h-2.5 w-2.5 rounded-full bg-[#1f1f23]" />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold text-zinc-950">{opcao.rotulo}</span>
                {opcao.descricao && (
                  <span className="block text-xs text-zinc-600">{opcao.descricao}</span>
                )}
              </span>
            </button>
          ))}
    </div>
  );
}
