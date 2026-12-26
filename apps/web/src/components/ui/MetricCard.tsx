import type { ReactNode } from "react";
import type { IconeComponente } from "@/app/icons";
import { cn } from "@/lib/utils";

interface Props {
  rotulo: string;
  valor?: ReactNode;
  nota?: string;
  tom?: "branco" | "verde" | "ambar" | "rose";
  icone: IconeComponente;
  children?: ReactNode;
}

const TONS: Record<string, string> = {
  branco: "bg-white",
  verde: "bg-emerald-100",
  ambar: "bg-amber-100",
  rose: "bg-rose-100",
};

/**
 * SPEC-UI §4.1 — `MetricCard` (`Home.tsx:59-61`), corrigido para A4:
 * texto secundário em `zinc-600` (nunca `zinc-500` abaixo de 18px).
 */
export function MetricCard({ rotulo, valor = "", nota, tom = "branco", icone: Icone, children }: Props) {
  return (
    <div
      className={cn(
        "nb-panel grain sketch-hachure @container min-w-0 overflow-hidden p-4 sm:p-5",
        TONS[tom],
      )}
    >
      <div className="mb-3 flex items-start justify-between gap-3 sm:mb-5">
        <p className="min-w-0 text-[11px] font-bold uppercase tracking-[.13em] text-zinc-700">
          {rotulo}
        </p>
        <span className="nb-chip shrink-0 bg-white p-2">
          <Icone className="h-4 w-4 text-zinc-900" aria-hidden="true" />
        </span>
      </div>
      <p className="font-mono-num min-w-0 text-[clamp(1.05rem,7.8cqi,1.6rem)] font-bold leading-tight tracking-tight">
        {valor}
      </p>
      {nota && <p className="mt-2 break-words text-xs font-medium text-zinc-600">{nota}</p>}
      <div className="min-w-0 break-words">{children}</div>
    </div>
  );
}
