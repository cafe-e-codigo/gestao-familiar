import { icones } from "@/app/icons";
import type { ItemCartao } from "@/api/modules/cartoes";
import { useDate } from "@/composables/useDate";
import { MoneyValue } from "@/components/ui/MoneyValue";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const TONS: Record<string, string> = {
  coral: "bg-rose-100",
  lilac: "bg-violet-100",
  mint: "bg-emerald-100",
};

const BANDEIRAS: Record<string, string> = {
  visa: "Visa",
  mastercard: "Mastercard",
  elo: "Elo",
  amex: "Amex",
  hipercard: "Hipercard",
  loja: "Cartão de loja",
  outro: "Outro",
};

export function CartaoCard({
  cartao,
  selecionado = false,
  tom = "lilac",
  onSelecionar,
  onImportar,
  onEditar,
  onExcluir,
}: {
  cartao: ItemCartao;
  selecionado?: boolean;
  tom?: "coral" | "lilac" | "mint";
  onSelecionar: () => void;
  onImportar: () => void;
  onEditar: () => void;
  onExcluir: () => void;
}) {
  const { formatarCompetenciaBR } = useDate();
  const rotuloFatura = cartao.faturaAtualCompetencia
    ? `Fatura · ${formatarCompetenciaBR(cartao.faturaAtualCompetencia)}`
    : "Fatura atual";

  function badgeFatura(): { texto: string; classes: string } {
    switch (cartao.faturaAtualStatus) {
      case "paga":
        return { texto: "Fatura paga", classes: "bg-[#a7f3d0] text-emerald-950" };
      case "fechada":
        return { texto: "Fatura fechada", classes: "bg-[#fde68a] text-amber-950" };
      case "aberta":
        return { texto: "Fatura aberta", classes: "bg-sky-100 text-sky-950" };
      case "vazia":
        return { texto: "Sem fatura", classes: "bg-white text-zinc-700" };
      default:
        return (cartao.faturaAtualCents ?? 0) > 0
          ? { texto: "Fatura atual", classes: "bg-sky-100 text-sky-950" }
          : { texto: "Sem fatura", classes: "bg-white text-zinc-700" };
    }
  }

  const badge = badgeFatura();
  const valorFaturaExibido =
    cartao.faturaAtualStatus === "paga"
      ? (cartao.faturaAtualCents ?? 0)
      : (cartao.faturaAtualPendenteCents ?? cartao.faturaAtualCents ?? 0);
  const percentualUso =
    cartao.limiteCents <= 0
      ? 0
      : Math.min(
          100,
          Math.max(0, Math.round((cartao.limiteUtilizadoCents / cartao.limiteCents) * 100)),
        );

  return (
    <article
      className={cn(
        "nb-panel grain sketch-hachure p-5 transition",
        TONS[tom],
        selecionado ? "ring-3 ring-emerald-700 ring-offset-2" : "",
      )}
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[.16em] text-zinc-700">
            {BANDEIRAS[cartao.bandeira] ?? cartao.bandeira} · •••• {cartao.ultimosDigitos}
          </p>
          <p className="mt-0.5 truncate font-display text-2xl leading-tight">{cartao.nome}</p>
        </div>
        <div className="flex shrink-0 gap-1">
          <button
            type="button"
            className="rounded-md border-2 border-zinc-900 bg-white p-2 transition hover:bg-amber-100"
            aria-label={`Editar cartão: ${cartao.nome}`}
            title="Editar cartão"
            onClick={onEditar}
          >
            <icones.editar className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            className="rounded-md border-2 border-zinc-900 bg-white p-2 transition hover:bg-rose-100"
            aria-label={`Excluir cartão: ${cartao.nome}`}
            title="Excluir cartão"
            onClick={onExcluir}
          >
            <icones.excluir className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-bold uppercase tracking-[.13em] text-zinc-600">
          {rotuloFatura}
        </p>
        <span className={cn("nb-chip px-2 py-0.5 text-[10px] font-bold", badge.classes)}>
          {badge.texto}
        </span>
      </div>
      <div className="mt-1 flex items-baseline gap-2">
        <p className="font-mono-num text-2xl font-bold">
          <MoneyValue centavos={valorFaturaExibido} />
        </p>
        {cartao.faturaAtualStatus === "paga" && (
          <span className="text-[11px] font-bold text-emerald-800">Quitada</span>
        )}
      </div>

      <div className="mt-4">
        <div className="mb-1 flex items-center justify-between text-[11px] font-bold text-zinc-700">
          <span>Limite utilizado ({percentualUso}%)</span>
          <span className="font-mono-num">
            <MoneyValue centavos={cartao.limiteCents} />
          </span>
        </div>
        <div className="h-3 w-full overflow-hidden rounded-lg border-2 border-zinc-900 bg-white">
          <div
            className={cn("h-full transition-all", percentualUso >= 85 ? "bg-rose-400" : "bg-emerald-300")}
            style={{ width: `${percentualUso}%` }}
          />
        </div>
        <p className="mt-1.5 text-[11px] font-medium text-zinc-700">
          Disponível: <MoneyValue centavos={cartao.limiteDisponivelCents} /> · Fecha dia{" "}
          {String(cartao.diaFechamento).padStart(2, "0")}
        </p>
        <p className="mt-0.5 text-[10px] font-medium text-zinc-600">
          Conta padrão: {cartao.contaPagamentoNome}
        </p>
      </div>

      <div className="mt-4 flex flex-wrap gap-2 border-t border-zinc-900/20 pt-3">
        <Button variante="dark" className="flex-1 text-xs" onClick={onImportar}>
          Importar fatura
        </Button>
        <Button variante="light" className="text-xs" onClick={onSelecionar}>
          {selecionado ? "Selecionado" : "Ver fatura"}
        </Button>
      </div>
    </article>
  );
}
