import type { ReactNode } from "react";
import { icones, type IconeComponente } from "@/app/icons";

/**
 * SPEC-UI §4.2-3 — estado vazio por lista, SEM CTA morto.
 */
export function EmptyState({
  titulo,
  descricao,
  icone: Icone = icones.buscar,
  children,
}: {
  titulo: string;
  descricao?: string;
  icone?: IconeComponente;
  children?: ReactNode;
}) {
  return (
    <div className="p-6 text-center sm:p-10">
      <Icone className="mx-auto h-6 w-6 text-zinc-500" aria-hidden="true" />
      <p className="mt-3 text-sm font-bold">{titulo}</p>
      {descricao && <p className="mt-1 text-xs text-zinc-600">{descricao}</p>}
      {children}
    </div>
  );
}
