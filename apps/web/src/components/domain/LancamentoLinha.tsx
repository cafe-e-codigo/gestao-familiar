import { Link } from "react-router-dom";
import { icones } from "@/app/icons";
import type { ItemLancamento } from "@/api/modules/lancamentos";
import { useDate } from "@/composables/useDate";
import { MoneyValue } from "@/components/ui/MoneyValue";
import { StatusBadge } from "@/components/ui/StatusBadge";

interface Props {
  item: ItemLancamento;
  variante?: "compacta" | "cartao" | "linha";
  ocupado?: boolean;
  onPagar?: () => void;
  onDesfazer?: () => void;
  onEditar?: () => void;
  onExcluir?: () => void;
}

/**
 * SPEC-UI §4.1 — `LancamentoLinha`: linha da tabela (desktop), card (mobile)
 * e linha compacta (Visão geral).
 */
export function LancamentoLinha({
  item,
  variante = "cartao",
  ocupado = false,
  onPagar,
  onDesfazer,
  onEditar,
  onExcluir,
}: Props) {
  const { formatarBR, estaAtrasado } = useDate();

  const ehEntrada = item.tipo === "entrada";
  const ehTransferencia = item.tipo === "transferencia";
  const fatura = item.faturaAgrupada ?? null;
  const ehFaturaAgrupada = fatura !== null;
  const etiquetaSerie =
    !item.parcelaAtual || !item.parcelaTotal
      ? null
      : item.recorrente
        ? `Recorrente ${item.parcelaAtual}/${item.parcelaTotal}`
        : `Parcela ${item.parcelaAtual}/${item.parcelaTotal}`;

  const dataVencimento = item.dataVencimento ?? item.data;
  const datasDiferentes = item.data !== dataVencimento;

  const statusVisivel: "pago" | "pendente" | "atrasado" =
    item.status === "pago" ? "pago" : estaAtrasado(dataVencimento, item.status) ? "atrasado" : "pendente";

  const IconeTipo = ehFaturaAgrupada
    ? icones.cartao
    : item.tipo === "transferencia"
      ? icones.desfazer
      : ehEntrada
        ? icones.entradas
        : icones.saidas;

  const rotaDetalheFatura = fatura
    ? {
        pathname: "/cartoes",
        search: `?cartaoId=${fatura.cartaoId}&m=${encodeURIComponent(fatura.competencia)}`,
      }
    : "/cartoes";

  const meta = [
    item.categoria?.nome,
    item.conta?.nome,
    `Venc. ${formatarBR(dataVencimento)}`,
    datasDiferentes ? `Lanç. ${formatarBR(item.data)}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const rotuloAcaoPagamento = ehEntrada
    ? item.status === "pago"
      ? "Desfazer recebimento"
      : "Marcar como recebido"
    : item.status === "pago"
      ? "Desfazer pagamento"
      : "Marcar como pago";

  const textoBotaoPagamento =
    item.status === "pago" ? "Desfazer" : ehEntrada ? "Recebido" : "Pago";

  function aoClicarPagamento() {
    if (item.status === "pago") onDesfazer?.();
    else onPagar?.();
  }

  const IconePagamento = item.status === "pago" ? icones.desfazer : icones.confirmar;

  if (variante === "linha") {
    return (
      <tr className="border-b border-zinc-200 last:border-0">
        <td className="px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <span
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                ehFaturaAgrupada ? "bg-[#fde68a]" : ehEntrada ? "bg-emerald-200" : "bg-zinc-100"
              }`}
            >
              <IconeTipo className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="truncate text-sm font-bold">{item.descricao}</p>
                {fatura ? (
                  <span className="rounded-md border border-zinc-900 bg-[#fde68a] px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-zinc-950">
                    {fatura.quantidadeItens} itens
                  </span>
                ) : etiquetaSerie ? (
                  <span className="rounded-md border border-zinc-900 bg-zinc-100 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-zinc-800">
                    {etiquetaSerie}
                  </span>
                ) : null}
              </div>
            </div>
          </div>
        </td>
        <td className="px-5 py-4 text-xs font-bold">{item.categoria?.nome}</td>
        <td className="px-5 py-4 text-xs font-medium text-zinc-600">{item.conta?.nome}</td>
        <td className="px-5 py-4">
          <p className="font-mono-num text-xs font-bold">Venc. {formatarBR(dataVencimento)}</p>
          {datasDiferentes && (
            <p className="mt-0.5 font-mono-num text-[10px] font-medium text-zinc-500">
              Lanç. {formatarBR(item.data)}
            </p>
          )}
        </td>
        <td className="px-5 py-4">
          <div className="flex flex-col items-end gap-1">
            <MoneyValue
              centavos={item.valorCents}
              tipo={item.tipo === "transferencia" ? "neutro" : item.tipo}
            />
            <div className="flex items-center justify-end gap-1">
              <StatusBadge status={statusVisivel} tipo={item.tipo} />
              <button
                type="button"
                className="inline-flex items-center gap-1 rounded-md border-2 border-zinc-900 bg-white px-2 py-1.5 text-xs font-bold transition hover:bg-emerald-100 disabled:opacity-50"
                aria-label={`${rotuloAcaoPagamento}: ${item.descricao}`}
                title={rotuloAcaoPagamento}
                disabled={ocupado}
                onClick={aoClicarPagamento}
              >
                <IconePagamento className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{textoBotaoPagamento}</span>
              </button>
              {ehFaturaAgrupada ? (
                <Link
                  to={rotaDetalheFatura}
                  className="inline-flex items-center gap-1 rounded-md border-2 border-zinc-900 bg-white px-2.5 py-1.5 text-xs font-bold transition hover:bg-[#fde68a]"
                  aria-label={`Detalhar fatura: ${item.descricao}`}
                >
                  Detalhar
                </Link>
              ) : (
                <>
                  {!ehTransferencia && (
                    <button
                      type="button"
                      className="rounded-md border-2 border-zinc-900 bg-white p-2 transition hover:bg-amber-100 disabled:opacity-50"
                      aria-label={`Editar lançamento: ${item.descricao}`}
                      title="Editar lançamento"
                      disabled={ocupado}
                      onClick={onEditar}
                    >
                      <icones.editar className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                  <button
                    type="button"
                    className="rounded-md border-2 border-zinc-900 bg-white p-2 transition hover:bg-rose-100 disabled:opacity-50"
                    aria-label={`Excluir lançamento: ${item.descricao}`}
                    title="Excluir lançamento"
                    disabled={ocupado}
                    onClick={onExcluir}
                  >
                    <icones.excluir className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </>
              )}
            </div>
          </div>
        </td>
      </tr>
    );
  }

  if (variante === "cartao") {
    return (
      <div className={`nb-chip rounded-xl bg-white p-3 ${ocupado ? "opacity-70" : ""}`}>
        <div className="flex items-center gap-3">
          <span
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
              ehFaturaAgrupada ? "bg-[#fde68a]" : ehEntrada ? "bg-emerald-200" : "bg-zinc-100"
            }`}
          >
            <IconeTipo className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <p className="truncate text-xs font-bold">{item.descricao}</p>
              {fatura ? (
                <span className="rounded border border-zinc-900 bg-[#fde68a] px-1 py-0.5 font-mono-num text-[9px] font-bold text-zinc-950">
                  {fatura.quantidadeItens} itens
                </span>
              ) : etiquetaSerie ? (
                <span className="rounded border border-zinc-900 bg-zinc-100 px-1 py-0.5 font-mono-num text-[9px] font-bold text-zinc-800">
                  {etiquetaSerie}
                </span>
              ) : null}
            </div>
            <p className="mt-0.5 truncate text-[10px] font-medium text-zinc-600">{meta}</p>
          </div>
          <div className="shrink-0 text-right">
            <MoneyValue
              centavos={item.valorCents}
              tipo={item.tipo === "transferencia" ? "neutro" : item.tipo}
              className="text-xs font-bold"
            />
            <div className="mt-1">
              <StatusBadge status={statusVisivel} tipo={item.tipo} />
            </div>
          </div>
        </div>
        <div className="mt-2 flex justify-end gap-1 border-t border-zinc-200 pt-2">
          <button
            type="button"
            className="inline-flex items-center gap-1 rounded-md border-2 border-zinc-900 bg-white px-2 py-1.5 text-xs font-bold transition hover:bg-emerald-100 disabled:opacity-50"
            aria-label={`${rotuloAcaoPagamento}: ${item.descricao}`}
            title={rotuloAcaoPagamento}
            disabled={ocupado}
            onClick={aoClicarPagamento}
          >
            <IconePagamento className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{textoBotaoPagamento}</span>
          </button>
          {ehFaturaAgrupada ? (
            <Link
              to={rotaDetalheFatura}
              className="inline-flex items-center gap-1 rounded-md border-2 border-zinc-900 bg-white px-2.5 py-1.5 text-xs font-bold transition hover:bg-[#fde68a]"
              aria-label={`Detalhar fatura: ${item.descricao}`}
            >
              Detalhar
            </Link>
          ) : (
            <>
              {!ehTransferencia && (
                <button
                  type="button"
                  className="rounded-md border-2 border-zinc-900 bg-white p-2 transition hover:bg-amber-100 disabled:opacity-50"
                  aria-label={`Editar lançamento: ${item.descricao}`}
                  title="Editar lançamento"
                  disabled={ocupado}
                  onClick={onEditar}
                >
                  <icones.editar className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                className="rounded-md border-2 border-zinc-900 bg-white p-2 transition hover:bg-rose-100 disabled:opacity-50"
                aria-label={`Excluir lançamento: ${item.descricao}`}
                title="Excluir lançamento"
                disabled={ocupado}
                onClick={onExcluir}
              >
                <icones.excluir className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2.5 border-b border-zinc-200 py-3 last:border-0 sm:gap-3">
      <span
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
          ehFaturaAgrupada ? "bg-[#fde68a]" : ehEntrada ? "bg-emerald-200" : "bg-zinc-100"
        }`}
      >
        <IconeTipo className="h-4 w-4" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
          <p className="min-w-0 truncate text-xs font-bold">{item.descricao}</p>
          {fatura && (
            <Link
              to={rotaDetalheFatura}
              className="shrink-0 rounded border border-zinc-900 bg-[#fde68a] px-1.5 py-0.5 text-[10px] font-bold text-zinc-950 hover:bg-amber-300"
            >
              {fatura.quantidadeItens} itens · Detalhar
            </Link>
          )}
        </div>
        <p className="mt-0.5 truncate text-[10px] font-medium text-zinc-600">{meta}</p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <MoneyValue
          centavos={item.valorCents}
          tipo={item.tipo === "transferencia" ? "neutro" : item.tipo}
          className="text-xs font-bold"
        />
        <StatusBadge status={statusVisivel} tipo={item.tipo} />
      </div>
    </div>
  );
}
