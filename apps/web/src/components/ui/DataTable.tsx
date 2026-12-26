import type { ReactNode } from "react";

/**
 * SPEC-UI §4.1 — `DataTable`: tabela de 5 colunas só em desktop.
 * Tabela semântica (`<table>`) — cabeçalho lido por tecnologia assistiva.
 */
const LARGURAS = ["27%", "15%", "15%", "13%", "30%"];

export function DataTable({
  colunas,
  resumo,
  children,
  className,
}: {
  colunas: string[];
  resumo: string;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`nb-panel hidden overflow-hidden bg-white lg:block ${className ?? ""}`}>
      <table className="w-full table-fixed border-collapse">
        <colgroup>
          {colunas.map((coluna, indice) => (
            <col key={coluna} style={{ width: LARGURAS[indice] }} />
          ))}
        </colgroup>
        <caption className="sr-only">{resumo}</caption>
        <thead>
          <tr className="border-b-2 border-dashed border-zinc-900/40 bg-[#f2ede1] text-[10px] font-bold uppercase tracking-wider text-zinc-700">
            {colunas.map((coluna, indice) => (
              <th
                key={coluna}
                scope="col"
                className={`px-5 py-3 text-left ${indice === colunas.length - 1 ? "text-right" : ""}`}
              >
                {coluna}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
