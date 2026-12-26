import { useMemo } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { icones } from "@/app/icons";
import { useCompetencia } from "@/composables/useCompetencia";
import { useContas } from "@/composables/useContas";
import { useDate } from "@/composables/useDate";
import { useGraficosResumo } from "@/composables/useGraficosResumo";
import { useLancamentos } from "@/composables/useLancamentos";
import { useResumo } from "@/composables/useResumo";
import { CompetenciaNav } from "@/components/domain/CompetenciaNav";
import { GraficosVisaoGeral } from "@/components/domain/GraficosVisaoGeral";
import { LancamentoLinha } from "@/components/domain/LancamentoLinha";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErroEstado } from "@/components/ui/ErroEstado";
import { MetricCard } from "@/components/ui/MetricCard";
import { MoneyValue } from "@/components/ui/MoneyValue";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { UiPanel } from "@/components/ui/UiPanel";
import { UiSelect } from "@/components/ui/UiSelect";
import { UiSkeleton } from "@/components/ui/UiSkeleton";

/**
 * SPEC-PROD §3-P0-3 / SPEC-UI §4.2-1 — Visão geral:
 *  - 4 cards (G1) + alerta R1a `atrasadosGlobais` DENTRO do card de saldo;
 *  - últimos lançamentos (5) + próximos vencimentos top-3 (D4);
 *  - `?m=` só escopa os cards (A3); lista nunca recebe competência em P0.
 */
export function VisaoGeral() {
  const location = useLocation();
  const navigate = useNavigate();
  const { formatarBR, formatarCompetenciaBR } = useDate();

  const { m } = useCompetencia();

  const {
    itens: listaContas,
    carregando: carregandoContas,
    erro: erroContas,
  } = useContas();

  const contasProntas =
    !carregandoContas || listaContas.length > 0 || erroContas !== null;

  const contaPrincipal = listaContas.find((c) => c.principal) ?? listaContas[0] ?? null;

  const params = new URLSearchParams(location.search);
  const brutoConta = params.get("conta");

  const valorSelectConta = (() => {
    if (brutoConta === "todas") return "todas";
    if (typeof brutoConta === "string" && /^\d+$/.test(brutoConta)) {
      const id = Number(brutoConta);
      if (listaContas.some((c) => c.id === id)) return String(id);
    }
    return contaPrincipal ? String(contaPrincipal.id) : "todas";
  })();

  const contaIdSelecionada = (() => {
    if (valorSelectConta === "todas") return undefined;
    const id = Number(valorSelectConta);
    return Number.isInteger(id) && id > 0 ? id : undefined;
  })();

  const contaAtiva = listaContas.find((c) => c.id === contaIdSelecionada) ?? null;

  const opcoesContaVisao = [
    ...listaContas.map((c) => ({
      valor: String(c.id),
      rotulo: c.principal ? `${c.nome} ★ (Principal)` : c.nome,
    })),
    { valor: "todas", rotulo: "Todas as contas (Consolidado)" },
  ];

  function selecionarConta(novoValor: string | number) {
    const valor = String(novoValor);
    const novos = new URLSearchParams(location.search);
    novos.set("conta", valor);
    void navigate({ pathname: location.pathname, search: `?${novos.toString()}` }, { replace: true });
  }

  const { dados: resumo, carregando, erro, carregar } = useResumo(
    m,
    contaIdSelecionada,
    contasProntas,
  );
  const {
    dados: graficos,
    carregando: carregandoGraficos,
    erro: erroGraficos,
    carregar: recarregarGraficos,
  } = useGraficosResumo(m, contaIdSelecionada, contasProntas);

  const {
    itens: ultimos,
    carregando: carregandoUltimos,
    erro: erroUltimos,
    carregar: recarregarUltimos,
  } = useLancamentos({
    pageSize: 5,
    order: "data_desc",
    contaId: contaIdSelecionada,
    habilitado: contasProntas,
  });

  const {
    itens: proximos,
    carregando: carregandoProximos,
    erro: erroProximos,
    carregar: recarregarProximos,
  } = useLancamentos({
    pageSize: 3,
    status: "pendente",
    order: "data_asc",
    contaId: contaIdSelecionada,
    habilitado: contasProntas,
  });

  const totalAtrasados = useMemo(
    () => resumo?.atrasadosGlobais.totalCents ?? 0,
    [resumo],
  );
  const semDados = !carregando && !erro && resumo === null;

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[.18em] text-zinc-600">
            Painel financeiro
          </p>
          <h2 className="font-display text-2xl leading-tight">Visão Geral</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {listaContas.length > 0 && (
            <div className="min-w-[220px]">
              <UiSelect
                id="visao-geral-conta"
                value={valorSelectConta}
                opcoes={opcoesContaVisao}
                ariaLabel="Filtrar visão geral por conta"
                onChange={selecionarConta}
              />
            </div>
          )}
          <CompetenciaNav m={m} />
        </div>
      </div>

      {erro ? (
        <ErroEstado
          falha={erro}
          titulo="Não foi possível carregar o resumo"
          onTentar={() => void carregar()}
        />
      ) : carregando || semDados ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, n) => (
            <div
              key={n}
              className="nb-panel min-w-0 rounded-2xl bg-white p-4 sm:p-5"
              aria-hidden="true"
            >
              <div className="skeleton mb-6 h-4 w-28" />
              <div className="skeleton h-8 w-40" />
              <div className="skeleton mt-3 h-4 w-32" />
            </div>
          ))}
          {carregando && (
            <span className="sr-only" role="status">
              Carregando resumo…
            </span>
          )}
        </div>
      ) : resumo ? (
        <div className="animate-rise grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
          <MetricCard
            rotulo={contaAtiva ? `Saldo · ${contaAtiva.nome}` : "Saldo consolidado"}
            icone={icones.saldo}
            valor={<MoneyValue centavos={resumo.saldo.disponivelCents} />}
          >
            <p className="mt-2 text-xs font-medium text-zinc-600">
              Disponível (só pago) · Projetado do mês{" "}
              <MoneyValue centavos={resumo.saldo.projetadoCents} />
            </p>
            {totalAtrasados > 0 && (
              <p
                className="mt-3 flex items-start gap-2 rounded-xl border-2 border-rose-300 bg-rose-100 px-3 py-2 text-xs font-bold text-rose-950"
                role="status"
              >
                <icones.alerta className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="min-w-0">
                  <MoneyValue centavos={totalAtrasados} /> atrasados desde{" "}
                  {formatarCompetenciaBR(resumo.atrasadosGlobais.desde ?? "")}
                </span>
              </p>
            )}
          </MetricCard>

          <MetricCard
            rotulo="Entradas"
            icone={icones.entradas}
            tom="verde"
            valor={<MoneyValue centavos={resumo.entradasCents} tipo="entrada" />}
          >
            <p className="mt-2 text-xs font-medium text-zinc-600">
              Entradas do mês (pago + pendente)
            </p>
          </MetricCard>

          <MetricCard
            rotulo="Saídas"
            icone={icones.saidas}
            tom="rose"
            valor={<MoneyValue centavos={resumo.saidasCents} tipo="saida" />}
          >
            <p className="mt-2 text-xs font-medium text-zinc-600">
              Saídas do mês (pago + pendente)
            </p>
          </MetricCard>

          <MetricCard
            rotulo="Margem livre"
            icone={icones.margem}
            tom="ambar"
            valor={<MoneyValue centavos={resumo.margemCents} />}
          >
            <p className="mt-2 text-xs font-medium text-zinc-600">Entradas − saídas do mês</p>
          </MetricCard>
        </div>
      ) : null}

      <GraficosVisaoGeral
        dados={graficos}
        carregando={carregandoGraficos}
        erro={erroGraficos}
        onTentar={() => void recarregarGraficos()}
      />

      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2">
        <UiPanel className="p-4 sm:p-6">
          <SectionTitle
            eyebrow="Movimentação"
            titulo="Últimos lançamentos"
            acao={
              <Link
                to="/lancamentos"
                className="inline-flex items-center gap-1 rounded-md text-xs font-bold underline underline-offset-4 hover:text-emerald-700"
              >
                Ver todos
                <icones.avancar className="h-4 w-4" aria-hidden="true" />
              </Link>
            }
          />

          {carregandoUltimos ? (
            <UiSkeleton linhas={5} />
          ) : erroUltimos ? (
            <ErroEstado
              falha={erroUltimos}
              titulo="Não foi possível carregar os lançamentos"
              onTentar={() => void recarregarUltimos()}
            />
          ) : ultimos.length === 0 ? (
            <EmptyState
              titulo="Nenhum lançamento encontrado."
              descricao="Assim que você registrar o primeiro, ele aparece aqui."
            />
          ) : (
            <ul>
              {ultimos.map((item) => (
                <li key={item.id}>
                  <LancamentoLinha item={item} variante="compacta" />
                </li>
              ))}
            </ul>
          )}
        </UiPanel>

        <UiPanel className="p-4 sm:p-6">
          <SectionTitle eyebrow="A vencer" titulo="Próximos vencimentos" />

          {carregandoProximos ? (
            <UiSkeleton linhas={3} />
          ) : erroProximos ? (
            <ErroEstado
              falha={erroProximos}
              titulo="Não foi possível carregar os vencimentos"
              onTentar={() => void recarregarProximos()}
            />
          ) : proximos.length === 0 ? (
            <EmptyState titulo="Nenhuma conta pendente." descricao="Tudo em dia por aqui." />
          ) : (
            <ul>
              {proximos.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-b border-zinc-200 py-3 last:border-0 sm:flex-nowrap"
                >
                  <span className="nb-chip order-1 shrink-0 rounded-lg bg-amber-100 px-2 py-1 font-mono-num text-[11px] font-bold">
                    Venc. {formatarBR(item.dataVencimento ?? item.data)}
                  </span>
                  <div className="order-3 min-w-0 basis-full sm:order-2 sm:basis-auto sm:flex-1">
                    <p className="truncate text-xs font-bold">{item.descricao}</p>
                    <p className="mt-0.5 truncate text-[10px] font-medium text-zinc-600">
                      {item.conta?.nome}
                      {item.data !== (item.dataVencimento ?? item.data) && (
                        <span className="font-mono-num text-zinc-500">
                          {" "}
                          · Lanç. {formatarBR(item.data)}
                        </span>
                      )}
                    </p>
                  </div>
                  <MoneyValue
                    centavos={item.valorCents}
                    tipo={item.tipo === "transferencia" ? "neutro" : item.tipo}
                    className="order-2 shrink-0 text-xs font-bold sm:order-3"
                  />
                </li>
              ))}
            </ul>
          )}
        </UiPanel>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3 text-xs text-zinc-600">
        <button
          type="button"
          className="rounded-md px-3 py-2 font-bold underline underline-offset-4 hover:text-emerald-700"
          onClick={() => void navigate("/lancamentos")}
        >
          Ver todos os lançamentos
        </button>
      </div>
    </div>
  );
}
