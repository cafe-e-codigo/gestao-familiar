import { icones } from "@/app/icons";

/**
 * SPEC-UI §4.1 — `StatusBadge` (`Home.tsx:69-70`): texto SEMPRE visível,
 * nunca só cor (WCAG 1.4.1).
 */
const CONFIG = {
  pago: { rotulo: "Pago", classes: "bg-emerald-200 text-emerald-950", icone: icones.confirmar },
  pendente: { rotulo: "Pendente", classes: "bg-amber-200 text-amber-950", icone: icones.calendario },
  atrasado: { rotulo: "Atrasado", classes: "bg-rose-200 text-rose-950", icone: icones.alerta },
} as const;

export function StatusBadge({
  status,
  tipo = "saida",
}: {
  status: "pago" | "pendente" | "atrasado";
  tipo?: "entrada" | "saida" | "transferencia";
}) {
  const atual = CONFIG[status];
  const rotuloExibido = status === "pago" && tipo === "entrada" ? "Recebido" : atual.rotulo;
  const Icone = atual.icone;
  return (
    <span
      className={`nb-chip inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-bold ${atual.classes}`}
    >
      <Icone className="h-3 w-3" aria-hidden="true" />
      {rotuloExibido}
    </span>
  );
}
