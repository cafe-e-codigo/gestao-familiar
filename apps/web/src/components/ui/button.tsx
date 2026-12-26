import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type"> {
  variante?: "dark" | "green" | "light";
  tipo?: "button" | "submit" | "reset";
  carregando?: boolean;
  bloqueado?: boolean;
  children?: ReactNode;
}

const CORES: Record<string, string> = {
  dark: "bg-[#1f1f23] text-white hover:bg-zinc-800",
  green: "bg-emerald-200 text-emerald-950 hover:bg-emerald-300",
  light: "bg-white text-zinc-900 hover:bg-[#f2ede1]",
};

/**
 * SPEC-UI §4.1 — `Button`.
 * `carregando` trava double-click (botão em voo) via `disabled` + `aria-busy`.
 */
export function Button({
  variante = "dark",
  tipo = "button",
  carregando = false,
  bloqueado = false,
  className,
  disabled,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={tipo}
      disabled={bloqueado || carregando || disabled}
      aria-busy={carregando ? "true" : undefined}
      className={cn(
        "nb-button inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold",
        CORES[variante],
        className,
      )}
      {...props}
    >
      {carregando && (
        <span
          className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
          aria-hidden="true"
        />
      )}
      {children}
    </button>
  );
}

/** Alias de compatibilidade para consumidores legados. */
export const UiButton = Button;
