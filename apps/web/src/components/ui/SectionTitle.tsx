import type { ReactNode } from "react";

/** SPEC-UI §4.1 — eyebrow + h2 + ação à direita (`Home.tsx:59`). */
export function SectionTitle({
  id,
  eyebrow,
  titulo,
  acao,
}: {
  id?: string;
  eyebrow?: string;
  titulo: string;
  acao?: ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-col items-start gap-2.5 sm:mb-5 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
      <div className="min-w-0">
        {eyebrow && (
          <p className="mb-1 text-[10px] font-bold uppercase tracking-[.18em] text-zinc-600">
            {eyebrow}
          </p>
        )}
        <h2 id={id} className="font-display text-2xl leading-tight tracking-tight sm:text-3xl">
          {titulo}
        </h2>
      </div>
      {acao && <div className="w-full min-w-0 sm:w-auto sm:shrink-0">{acao}</div>}
    </div>
  );
}
