import { useMoney } from "@/composables/useMoney";
import { cn } from "@/lib/utils";

interface Props {
  centavos: number;
  tipo?: "entrada" | "saida" | "neutro";
  negativo?: boolean;
  className?: string;
}

/**
 * SPEC-UI §4.1 — `MoneyValue`: `font-mono-num tabular-nums` + sinal.
 * NUNCA calcula: só apresenta centavos inteiros vindos do contrato (INV-A.4).
 */
export function MoneyValue({ centavos, tipo = "neutro", negativo = false, className }: Props) {
  const { formatarAbsoluto } = useMoney();
  const ehNegativo = negativo || centavos < 0;
  const texto = formatarAbsoluto(centavos);

  const sinal = ehNegativo || tipo === "saida" ? "− " : tipo === "entrada" ? "+ " : "";
  const classe =
    tipo === "entrada" && !ehNegativo
      ? "text-emerald-700"
      : ehNegativo
        ? "text-rose-700"
        : "text-zinc-950";

  return (
    <span className={cn("font-mono-num whitespace-nowrap tabular-nums", classe, className)}>
      <span aria-hidden="true">{sinal}</span>
      <span className="sr-only">{sinal.trim()}</span>
      {texto}
    </span>
  );
}
