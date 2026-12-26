import { Link } from "react-router-dom";
import { icones } from "@/app/icons";
import type { ItemConta } from "@/api/modules/contas";
import { MoneyValue } from "@/components/ui/MoneyValue";
import { cn } from "@/lib/utils";

const TONS: Record<string, string> = {
  coral: "bg-rose-100",
  lilac: "bg-violet-100",
  mint: "bg-emerald-100",
};

const TIPOS: Record<string, string> = {
  corrente: "Conta corrente",
  poupanca: "Poupança",
  cartao: "Cartão",
  dinheiro: "Dinheiro físico",
};

/**
 * SPEC-UI §4.1 / §2.5 — `ContaCard`: tons coral/lilac/mint do referencial,
 * saldo DISPONÍVEL e PROJETADO lado a lado (§2.1: bases nunca se misturam).
 */
export function ContaCard({
  conta,
  tom = "mint",
  onEditar,
  onExcluir,
}: {
  conta: ItemConta;
  tom?: "coral" | "lilac" | "mint";
  onEditar: () => void;
  onExcluir: () => void;
}) {
  const rotuloTipo = TIPOS[conta.tipo] ?? conta.tipo;
  const deslocamento = conta.saldoProjetadoCents - conta.saldoDisponivelCents;

  return (
    <article className={cn("nb-panel grain sketch-hachure p-5", TONS[tom])}>
      <div className="mb-5 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate font-display text-2xl leading-tight">{conta.nome}</p>
            {conta.principal && (
              <span className="rounded-md border border-zinc-950 bg-[#fde68a] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-[.12em] text-zinc-950">
                Principal
              </span>
            )}
          </div>
          <p className="mt-0.5 text-[11px] font-bold uppercase tracking-[.13em] text-zinc-600">
            {rotuloTipo}
          </p>
        </div>
        <div className="flex shrink-0 gap-1">
          <button
            type="button"
            className="rounded-md border-2 border-zinc-950 bg-white p-2 transition hover:bg-amber-100"
            aria-label={`Editar conta: ${conta.nome}`}
            title="Editar conta"
            onClick={onEditar}
          >
            <icones.editar className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            className="rounded-md border-2 border-zinc-950 bg-white p-2 transition hover:bg-rose-100"
            aria-label={`Excluir conta: ${conta.nome}`}
            title="Excluir conta"
            onClick={onExcluir}
          >
            <icones.excluir className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <p className="text-[11px] font-bold uppercase tracking-[.13em] text-zinc-600">
        Disponível (só pago)
      </p>
      <p className="mt-1 font-mono-num text-2xl font-bold">
        <MoneyValue centavos={conta.saldoDisponivelCents} />
      </p>

      <p className="mt-4 text-[11px] font-bold uppercase tracking-[.13em] text-zinc-600">
        Projetado (pago + pendente)
      </p>
      <p className="mt-1 font-mono-num text-base font-bold">
        <MoneyValue centavos={conta.saldoProjetadoCents} />
      </p>

      <div className="mt-3 flex flex-wrap items-end justify-between gap-2 border-t border-zinc-950/20 pt-3">
        <div className="space-y-1 text-[11px] font-medium text-zinc-600">
          <p>
            A vencer (pendente): <MoneyValue centavos={deslocamento} />
          </p>
          <p>
            Saldo inicial: <MoneyValue centavos={conta.saldoInicialCents} />
          </p>
        </div>
        <Link
          to={`/contas/${conta.id}/extrato`}
          className="inline-flex items-center gap-1.5 rounded-lg border-2 border-zinc-950 bg-white px-2.5 py-1.5 text-xs font-bold text-zinc-950 shadow-[2px_2px_0_#1f1f23] transition hover:bg-[#fde68a]"
        >
          <icones.extrato className="h-3.5 w-3.5" aria-hidden="true" />
          Ver extrato
        </Link>
      </div>
    </article>
  );
}
