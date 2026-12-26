import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { icones } from "@/app/icons";
import type {
  FormatoExportacaoExtrato,
  MovimentoExtratoDto,
  StatusExtrato,
  TipoLancamento,
} from "@/api/modules/contas";
import { useCatalogosStore } from "@/stores/catalogos";
import { useContas } from "@/composables/useContas";
import { useDate } from "@/composables/useDate";
import { useExtratoConta } from "@/composables/useExtratoConta";
import { ImportarExtratoModal } from "@/components/domain/ImportarExtratoModal";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErroEstado } from "@/components/ui/ErroEstado";
import { MetricCard } from "@/components/ui/MetricCard";
import { MoneyValue } from "@/components/ui/MoneyValue";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Button } from "@/components/ui/button";
import { UiField } from "@/components/ui/UiField";
import { UiInput } from "@/components/ui/UiInput";
import { UiPanel } from "@/components/ui/UiPanel";
import { UiSelect } from "@/components/ui/UiSelect";
import { UiSkeleton } from "@/components/ui/UiSkeleton";

const FORMATOS: readonly {
  id: FormatoExportacaoExtrato;
  rotulo: string;
  detalhe: string;
  destaque?: boolean;
}[] = [
  { id: "ofx", rotulo: "OFX (.ofx)", detalhe: "Padrão bancário recomendado", destaque: true },
  { id: "xlsx", rotulo: "Excel (.xlsx)", detalhe: "Planilha formatada" },
  { id: "csv", rotulo: "CSV (.csv)", detalhe: "Texto separado por ;" },
  { id: "pdf", rotulo: "PDF (.pdf)", detalhe: "Pronto para imprimir" },
];

const OPCOES_STATUS: readonly { id: StatusExtrato; rotulo: string }[] = [
  { id: "todos", rotulo: "Todos" },
  { id: "pago", rotulo: "Efetivados" },
  { id: "pendente", rotulo: "Pendentes" },
];

const OPCOES_TIPO: readonly { id: TipoLancamento | ""; rotulo: string }[] = [
  { id: "", rotulo: "Todos" },
  { id: "entrada", rotulo: "Entradas" },
  { id: "saida", rotulo: "Saídas" },
];

export function ExtratoConta() {
  const params = useParams();
  const navigate = useNavigate();
  const catalogos = useCatalogosStore();
  const { formatarBR, formatarCompetenciaBR } = useDate();
  const { itens: listaContas } = useContas();

  const contaId = (() => {
    const id = Number(params.id);
    return Number.isInteger(id) && id > 0 ? id : 0;
  })();

  const contaAtual = listaContas.find((c) => c.id === contaId) ?? null;

  const {
    modo,
    setModo,
    m,
    dataInicio,
    setDataInicio,
    dataFim,
    setDataFim,
    status,
    setStatus,
    tipo,
    setTipo,
    dados,
    carregando,
    erro,
    periodoValido,
    exportandoFormato,
    carregar,
    exportar,
    deslocarMes,
    aplicarAtalhoDias,
    aplicarAnoAtual,
  } = useExtratoConta(contaId);

  const opcoesContas = listaContas.map((c) => ({ valor: c.id, rotulo: c.nome }));

  function trocarConta(novoId: string | number) {
    const id = Number(novoId);
    if (!Number.isInteger(id) || id <= 0 || id === contaId) return;
    void navigate(`/contas/${id}/extrato`);
  }

  const [menuExportarAberto, setMenuExportarAberto] = useState(false);
  const [modalImportarAberto, setModalImportarAberto] = useState(false);

  const gruposPorDia = useMemo(() => {
    const lista = dados?.movimentos ?? [];
    const mapa = new Map<string, MovimentoExtratoDto[]>();
    for (const mov of lista) {
      const bucket = mapa.get(mov.dataEfetiva);
      if (bucket) bucket.push(mov);
      else mapa.set(mov.dataEfetiva, [mov]);
    }
    return Array.from(mapa.entries()).map(([data, movimentos]) => ({ data, movimentos }));
  }, [dados?.movimentos]);

  function estiloIcone(mov: MovimentoExtratoDto) {
    if (mov.faturaAgrupada) return { icone: icones.cartao, bg: "bg-[#fde68a]" };
    if (mov.tipo === "transferencia") return { icone: icones.desfazer, bg: "bg-sky-100" };
    if (mov.tipo === "entrada") return { icone: icones.entradas, bg: "bg-emerald-100" };
    return { icone: icones.saidas, bg: "bg-rose-100" };
  }

  function escolherExportacao(formato: FormatoExportacaoExtrato) {
    setMenuExportarAberto(false);
    void exportar(formato);
  }

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-wrap items-center gap-2.5">
          <Link
            to="/contas"
            className="nb-button inline-flex items-center gap-1.5 bg-white px-3 py-2 text-xs font-bold text-zinc-900 hover:bg-[#f2ede1]"
          >
            <icones.voltar className="h-4 w-4" aria-hidden="true" />
            Contas
          </Link>

          <div className="min-w-0">
            <h2 className="truncate font-display text-2xl leading-tight sm:text-3xl">
              {dados?.conta.nome ?? contaAtual?.nome ?? "Extrato"}
            </h2>
          </div>

          {opcoesContas.length > 1 && (
            <div className="w-44">
              <UiSelect
                id="extrato-seletor-conta"
                value={contaId}
                opcoes={opcoesContas}
                ariaLabel="Trocar conta"
                onChange={trocarConta}
              />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variante="light" onClick={() => setModalImportarAberto(true)}>
            <icones.upload className="h-4 w-4" aria-hidden="true" />
            Importar extrato
          </Button>

          <div className="relative">
            <Button
              variante="dark"
              disabled={!dados || exportandoFormato !== null}
              carregando={exportandoFormato !== null}
              aria-expanded={menuExportarAberto}
              onClick={() => setMenuExportarAberto((v) => !v)}
            >
              <icones.download className="h-4 w-4" aria-hidden="true" />
              Exportar
              <icones.abrirLista className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>

            {menuExportarAberto && (
              <div
                className="sketch-popover absolute right-0 z-30 mt-2 w-60 p-1.5"
                role="menu"
              >
                {FORMATOS.map((fmt) => (
                  <button
                    key={fmt.id}
                    type="button"
                    role="menuitem"
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition hover:bg-[#f2ede1] ${
                      fmt.destaque ? "bg-[#a7f3d0]/60" : ""
                    }`}
                    onClick={() => escolherExportacao(fmt.id)}
                  >
                    <div>
                      <p className="text-xs font-bold text-zinc-950">{fmt.rotulo}</p>
                      <p className="text-[10px] font-medium text-zinc-600">{fmt.detalhe}</p>
                    </div>
                    <icones.download className="h-4 w-4 shrink-0 text-zinc-700" aria-hidden="true" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <UiPanel className="p-3.5 sm:p-4">
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <div
              role="tablist"
              aria-label="Modo de filtro do extrato"
              className="grid grid-cols-2 gap-1 rounded-xl border-2 border-zinc-900 bg-[#f2ede1] p-1 sm:inline-flex sm:w-auto"
            >
              <button
                type="button"
                role="tab"
                aria-selected={modo === "mes"}
                className={`rounded-lg border-2 px-3 py-1.5 text-xs font-bold transition ${
                  modo === "mes"
                    ? "border-zinc-900 bg-[#a7f3d0] text-zinc-950 shadow-[2px_2px_0_#1f1f23]"
                    : "border-transparent text-zinc-700 hover:bg-white/70"
                }`}
                onClick={() => setModo("mes")}
              >
                Por mês
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={modo === "periodo"}
                className={`rounded-lg border-2 px-3 py-1.5 text-xs font-bold transition ${
                  modo === "periodo"
                    ? "border-zinc-900 bg-[#a7f3d0] text-zinc-950 shadow-[2px_2px_0_#1f1f23]"
                    : "border-transparent text-zinc-700 hover:bg-white/70"
                }`}
                onClick={() => setModo("periodo")}
              >
                Por período
              </button>
            </div>

            {modo === "mes" ? (
              <div className="nb-chip flex w-full items-center justify-between gap-1 rounded-xl bg-white px-2 py-1 sm:inline-flex sm:w-auto sm:justify-start">
                <button
                  type="button"
                  className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg p-1.5 transition hover:bg-zinc-100"
                  aria-label="Mês anterior"
                  onClick={() => deslocarMes(-1)}
                >
                  <icones.voltar className="h-4 w-4" aria-hidden="true" />
                </button>
                <span className="min-w-[5rem] text-center font-mono-num text-xs font-bold">
                  {formatarCompetenciaBR(m)}
                </span>
                <button
                  type="button"
                  className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg p-1.5 transition hover:bg-zinc-100"
                  aria-label="Próximo mês"
                  onClick={() => deslocarMes(1)}
                >
                  <icones.avancar className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-end">
                <div className="grid grid-cols-2 gap-2.5 sm:flex sm:items-end">
                  <UiField id="extrato-data-inicio" label="De">
                    <UiInput
                      id="extrato-data-inicio"
                      value={dataInicio}
                      onChange={(v) => setDataInicio(String(v))}
                      type="date"
                    />
                  </UiField>
                  <UiField id="extrato-data-fim" label="Até">
                    <UiInput
                      id="extrato-data-fim"
                      value={dataFim}
                      onChange={(v) => setDataFim(String(v))}
                      type="date"
                    />
                  </UiField>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    className="rounded-lg border-2 border-zinc-900 bg-white px-2.5 py-1 text-[11px] font-bold hover:bg-[#fde68a]"
                    onClick={() => aplicarAtalhoDias(30)}
                  >
                    30d
                  </button>
                  <button
                    type="button"
                    className="rounded-lg border-2 border-zinc-900 bg-white px-2.5 py-1 text-[11px] font-bold hover:bg-[#fde68a]"
                    onClick={() => aplicarAtalhoDias(90)}
                  >
                    90d
                  </button>
                  <button
                    type="button"
                    className="rounded-lg border-2 border-zinc-900 bg-white px-2.5 py-1 text-[11px] font-bold hover:bg-[#fde68a]"
                    onClick={aplicarAnoAtual}
                  >
                    Ano
                  </button>
                </div>
              </div>
            )}
          </div>

          {!periodoValido && (
            <p
              className="rounded-xl border-2 border-rose-400 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-900"
              role="alert"
            >
              A data final deve ser maior ou igual à data inicial.
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 pt-2.5">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar por status">
              {OPCOES_STATUS.map((op) => (
                <button
                  key={op.id}
                  type="button"
                  className={`rounded-lg border-2 px-2.5 py-1 text-xs font-bold transition ${
                    status === op.id
                      ? "border-zinc-900 bg-[#fde68a] text-zinc-950 shadow-[2px_2px_0_#1f1f23]"
                      : "border-zinc-300 bg-white text-zinc-700 hover:border-zinc-900"
                  }`}
                  onClick={() => setStatus(op.id)}
                >
                  {op.rotulo}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar por tipo">
              {OPCOES_TIPO.map((op) => (
                <button
                  key={op.id || "todos"}
                  type="button"
                  className={`rounded-lg border-2 px-2.5 py-1 text-xs font-bold transition ${
                    tipo === op.id
                      ? "border-zinc-900 bg-[#bae6fd] text-zinc-950 shadow-[2px_2px_0_#1f1f23]"
                      : "border-zinc-300 bg-white text-zinc-700 hover:border-zinc-900"
                  }`}
                  onClick={() => setTipo(op.id)}
                >
                  {op.rotulo}
                </button>
              ))}
            </div>
          </div>
        </div>
      </UiPanel>

      {erro ? (
        <ErroEstado
          falha={erro}
          titulo="Não foi possível carregar o extrato"
          onTentar={() => void carregar()}
        />
      ) : carregando && !dados ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
            {Array.from({ length: 4 }, (_, n) => (
              <div key={n} className="nb-panel min-w-0 rounded-2xl bg-white p-4" aria-hidden="true">
                <div className="skeleton mb-4 h-3 w-20" />
                <div className="skeleton h-6 w-28" />
              </div>
            ))}
          </div>
          <UiPanel className="p-4 sm:p-6">
            <UiSkeleton linhas={6} />
          </UiPanel>
        </div>
      ) : dados ? (
        <>
          <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
            <MetricCard
              rotulo="Saldo anterior"
              icone={icones.saldo}
              valor={<MoneyValue centavos={dados.resumo.saldoAnteriorCents} />}
            />
            <MetricCard
              rotulo="Entradas"
              icone={icones.entradas}
              tom="verde"
              valor={<MoneyValue centavos={dados.resumo.totalEntradasCents} tipo="entrada" />}
            />
            <MetricCard
              rotulo="Saídas"
              icone={icones.saidas}
              tom="rose"
              valor={<MoneyValue centavos={dados.resumo.totalSaidasCents} tipo="saida" />}
            />
            <MetricCard
              rotulo="Saldo final"
              icone={icones.margem}
              tom="ambar"
              valor={<MoneyValue centavos={dados.resumo.saldoFinalCents} />}
            />
          </div>

          <UiPanel className="overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b-2 border-zinc-900 bg-[#faf7f0] px-4 py-3 text-xs sm:px-5">
              <div>
                <p className="font-bold text-zinc-950">Saldo anterior</p>
                <p className="text-[11px] font-medium text-zinc-600">
                  Antes de {formatarBR(dados.periodo.dataInicio)}
                </p>
              </div>
              <MoneyValue
                centavos={dados.resumo.saldoAnteriorCents}
                className="font-mono-num text-sm font-bold"
              />
            </div>

            {dados.movimentos.length === 0 ? (
              <EmptyState
                titulo="Nenhuma movimentação neste filtro."
                descricao="Altere o mês, período, status ou tipo — ou importe um extrato OFX, CSV ou XLSX."
              />
            ) : (
              <div>
                {gruposPorDia.map((grupo) => (
                  <div key={grupo.data}>
                    <div className="border-y border-zinc-200 bg-[#f6f2e8] px-4 py-1.5 font-mono-num text-[11px] font-bold uppercase tracking-[.1em] text-zinc-700 sm:px-5">
                      {formatarBR(grupo.data)}
                    </div>

                    <ul className="divide-y divide-zinc-200/80">
                      {grupo.movimentos.map((mov) => {
                        const estilo = estiloIcone(mov);
                        const Icone = estilo.icone;
                        return (
                          <li
                            key={mov.id}
                            className="flex items-center gap-3 px-4 py-3 transition hover:bg-[#faf7f0]/60 sm:px-5"
                          >
                            <span
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-zinc-900/20 ${estilo.bg}`}
                            >
                              <Icone className="h-4 w-4 text-zinc-900" aria-hidden="true" />
                            </span>

                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                <p className="min-w-0 truncate text-sm font-bold text-zinc-950">
                                  {mov.descricao}
                                </p>
                                {mov.faturaAgrupada && (
                                  <Link
                                    to={`/cartoes?cartaoId=${mov.faturaAgrupada.cartaoId}&m=${encodeURIComponent(mov.faturaAgrupada.competencia)}`}
                                    className="shrink-0 rounded-md border border-zinc-900 bg-[#fde68a] px-1.5 py-0.5 text-[10px] font-bold text-zinc-950 hover:bg-amber-300"
                                  >
                                    {mov.faturaAgrupada.quantidadeItens} itens · Ver fatura
                                  </Link>
                                )}
                              </div>

                              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-medium text-zinc-600">
                                <span>{mov.categoriaNome}</span>
                                {mov.contaContraparteNome && (
                                  <span>· {mov.contaContraparteNome}</span>
                                )}
                                <StatusBadge status={mov.status} tipo={mov.tipo} />
                              </div>
                            </div>

                            <div className="shrink-0 text-right">
                              <MoneyValue
                                centavos={mov.valorCents}
                                tipo={mov.valorAssinadoCents >= 0 ? "entrada" : "saida"}
                                className="text-sm font-bold"
                              />
                              <p className="mt-0.5 font-mono-num text-[11px] font-medium text-zinc-500">
                                Saldo <MoneyValue centavos={mov.saldoAposCents} />
                              </p>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between gap-3 border-t-2 border-zinc-900 bg-[#faf7f0] px-4 py-3 text-xs sm:px-5">
              <div>
                <p className="font-bold text-zinc-950">Saldo final</p>
                <p className="text-[11px] font-medium text-zinc-600">
                  Em {formatarBR(dados.periodo.dataFim)} · {dados.resumo.quantidadeMovimentos}{" "}
                  {dados.resumo.quantidadeMovimentos === 1 ? "movimentação" : "movimentações"}
                </p>
              </div>
              <MoneyValue
                centavos={dados.resumo.saldoFinalCents}
                className="font-mono-num text-base font-bold"
              />
            </div>
          </UiPanel>
        </>
      ) : null}

      <ImportarExtratoModal
        aberto={modalImportarAberto}
        conta={contaAtual}
        categorias={catalogos.categorias}
        onFechar={() => setModalImportarAberto(false)}
      />
    </div>
  );
}
