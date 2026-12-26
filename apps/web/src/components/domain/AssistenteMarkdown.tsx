import { useMemo, type ReactNode } from "react";
import { parseMarkdown, type MarkdownInline } from "@/composables/assistenteMarkdown";

function renderInline(nos: MarkdownInline[], chaveBase: string): ReactNode[] {
  return nos.map((no, indice) => {
    const chave = `${chaveBase}-${indice}`;
    switch (no.tipo) {
      case "texto":
        return <span key={chave}>{no.valor}</span>;
      case "codigo":
        return (
          <code
            key={chave}
            className="rounded border border-zinc-300 bg-zinc-100 px-1 py-0.5 font-mono-num text-[11px] text-zinc-900"
          >
            {no.valor}
          </code>
        );
      case "negrito":
        return (
          <strong key={chave} className="font-bold text-zinc-950">
            {renderInline(no.filhos, chave)}
          </strong>
        );
      case "italico":
        return (
          <em key={chave} className="italic">
            {renderInline(no.filhos, chave)}
          </em>
        );
      case "link":
        return (
          <a
            key={chave}
            href={no.href}
            target="_blank"
            rel="noopener noreferrer"
            className="font-bold text-emerald-800 underline underline-offset-2 hover:text-emerald-950"
          >
            {renderInline(no.filhos, chave)}
          </a>
        );
      case "quebra":
        return <br key={chave} />;
    }
  });
}

function TagTitulo({ nivel, children }: { nivel: number; children: ReactNode }) {
  if (nivel <= 2) {
    return <h3 className="mt-1 font-display text-base leading-tight text-zinc-950">{children}</h3>;
  }
  if (nivel <= 4) {
    return <h4 className="mt-1 text-[13px] font-bold text-zinc-950">{children}</h4>;
  }
  return <h5 className="mt-1 text-xs font-bold uppercase tracking-wide text-zinc-800">{children}</h5>;
}

export function AssistenteMarkdown({ conteudo }: { conteudo: string }) {
  const blocos = useMemo(() => parseMarkdown(conteudo), [conteudo]);

  return (
    <div className="space-y-2 break-words text-xs leading-relaxed text-zinc-900">
      {blocos.map((bloco, indice) => {
        const chave = `bloco-${indice}`;
        switch (bloco.tipo) {
          case "paragrafo":
            return (
              <p key={chave} className="break-words">
                {renderInline(bloco.filhos, chave)}
              </p>
            );
          case "titulo":
            return (
              <TagTitulo key={chave} nivel={bloco.nivel}>
                {renderInline(bloco.filhos, chave)}
              </TagTitulo>
            );
          case "lista": {
            const classe = bloco.ordenada
              ? "list-decimal space-y-0.5 pl-5"
              : "list-disc space-y-0.5 pl-5";
            if (bloco.ordenada) {
              return (
                <ol key={chave} className={classe}>
                  {bloco.itens.map((item, idxItem) => (
                    <li key={`${chave}-item-${idxItem}`} className="break-words">
                      {renderInline(item, `${chave}-item-${idxItem}`)}
                    </li>
                  ))}
                </ol>
              );
            }
            return (
              <ul key={chave} className={classe}>
                {bloco.itens.map((item, idxItem) => (
                  <li key={`${chave}-item-${idxItem}`} className="break-words">
                    {renderInline(item, `${chave}-item-${idxItem}`)}
                  </li>
                ))}
              </ul>
            );
          }
          case "codigo":
            return (
              <pre
                key={chave}
                className="overflow-x-auto rounded-lg border-2 border-zinc-900 bg-[#faf7f0] p-2.5 font-mono-num text-[11px] leading-relaxed text-zinc-900"
                aria-label={bloco.linguagem ? `Bloco de código ${bloco.linguagem}` : "Bloco de código"}
                tabIndex={0}
              >
                <code>{bloco.conteudo}</code>
              </pre>
            );
          case "tabela":
            return (
              <div
                key={chave}
                className="max-w-full overflow-x-auto rounded-lg border-2 border-zinc-900 bg-white"
                tabIndex={0}
                role="region"
                aria-label="Tabela com rolagem horizontal"
              >
                <table className="w-full min-w-max border-collapse text-left text-[11px]">
                  <thead className="bg-[#fde68a] text-zinc-950">
                    <tr>
                      {bloco.cabecalho.map((celula, idx) => (
                        <th
                          key={`${chave}-th-${idx}`}
                          scope="col"
                          className="border-b-2 border-zinc-900 px-2.5 py-1.5 font-bold"
                        >
                          {renderInline(celula, `${chave}-th-${idx}`)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {bloco.linhas.map((linha, idxLinha) => (
                      <tr key={`${chave}-tr-${idxLinha}`} className="border-b border-zinc-200 last:border-0">
                        {linha.map((celula, idxCelula) => (
                          <td
                            key={`${chave}-td-${idxLinha}-${idxCelula}`}
                            className="px-2.5 py-1.5 align-top"
                          >
                            {renderInline(celula, `${chave}-td-${idxLinha}-${idxCelula}`)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case "citacao":
            return (
              <blockquote
                key={chave}
                className="border-l-4 border-zinc-400 bg-[#faf7f0] py-1 pl-2.5 italic text-zinc-700"
              >
                {renderInline(bloco.filhos, chave)}
              </blockquote>
            );
          case "linha":
            return <hr key={chave} className="border-t-2 border-dashed border-zinc-300" />;
        }
      })}
    </div>
  );
}
