import type { ReactNode } from "react";

export function UiField({
  id,
  label,
  opcional = false,
  hint,
  erro,
  erroId,
  children,
}: {
  id?: string;
  label: string;
  opcional?: boolean;
  hint?: string;
  erro?: string;
  erroId?: string;
  children?: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-xs font-bold text-zinc-900">
        {label}
        {opcional && <span className="font-normal text-zinc-600"> (opcional)</span>}
      </label>
      {children}
      {erro ? (
        <p id={erroId} className="mt-1 text-xs font-bold text-rose-700">
          {erro}
        </p>
      ) : hint ? (
        <p className="mt-1 text-[11px] text-zinc-600">{hint}</p>
      ) : null}
    </div>
  );
}
