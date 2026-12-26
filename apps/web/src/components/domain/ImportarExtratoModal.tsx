import { useEffect, useState } from "react";
import type {
  ClassificacaoPreviaExtrato,
  MatchFaturaExtrato,
  MatchLancamentoExtrato,
  PreviaImportacaoExtrato,
  ResultadoImportacaoExtrato,
} from "orcamento-familiar-contracts";
import { ErroApi } from "@/api/http";
import { contas as apiContas, type ItemConta } from "@/api/modules/contas";
import type { ItemCategoria } from "@/api/modules/categorias";
import { useDate } from "@/composables/useDate";
import { invalidacao } from "@/stores/invalidacao";
import { toast } from "@/stores/toast";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { MoneyValue } from "@/components/ui/MoneyValue";
import { Button } from "@/components/ui/button";
import { UiCheckbox } from "@/components/ui/UiCheckbox";
import { UiFileDropzone } from "@/components/ui/UiFileDropzone";
import { UiSelect } from "@/components/ui/UiSelect";
import { UiSwitch } from "@/components/ui/UiSwitch";

type AcaoLinhaExtrato = "importar" | "conciliar" | "ignorar";

interface LinhaEditavel {
  chaveDedup: string;
  data: string;
  tipo: "entrada" | "saida";
  descricao: string;
  valorCents: number;
  categoriaId: number;
  duplicado: boolean;
  classificacao: ClassificacaoPreviaExtrato;
  matchExistente: MatchLancamentoExtrato | null;
  matchFatura: MatchFaturaExtrato | null;
  acao: AcaoLinhaExtrato;
}

interface Props {
  aberto: boolean;
  conta: ItemConta | null;
  categorias: ItemCategoria[];
  onFechar: () => void;
}

export function ImportarExtratoModal({ aberto, conta, categorias, onFechar }: Props) {
  const { formatarBR } = useDate();

  const [passo, setPasso] = useState<1 | 2 | 3>(1);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [jaPago, setJaPago] = useState(true);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [previa, setPrevia] = useState<PreviaImportacaoExtrato | null>(null);
  const [linhas, setLinhas] = useState<LinhaEditavel[]>([]);
  const [resultado, setResultado] = useState<ResultadoImportacaoExtrato | null>(null);
  const [saldoAntesConfirmacao, setSaldoAntesConfirmacao] = useState<number | null>(null);

  useEffect(() => {
    if (aberto) {
      setPasso(1);
      setArquivo(null);
      setJaPago(true);
      setCarregando(false);
      setErro(null);
      setPrevia(null);
      setLinhas([]);
      setResultado(null);
      setSaldoAntesConfirmacao(null);
    }
  }, [aberto]);

  const opcoesCategorias = categorias.map((c) => ({ valor: c.id, rotulo: c.nome }));

  const selecionadas = linhas.filter((l) => l.acao !== "ignorar");
  const linhasParaImportar = linhas.filter((l) => l.acao === "importar");
  const linhasParaConciliar = linhas.filter((l) => l.acao === "conciliar");

  const totalEntradasSelecionadas = linhasParaImportar
    .filter((l) => l.tipo === "entrada")
    .reduce((s, l) => s + l.valorCents, 0);
  const totalSaidasSelecionadas = linhasParaImportar
    .filter((l) => l.tipo === "saida")
    .reduce((s, l) => s + l.valorCents, 0);

  const deltaConciliacaoPendentes = (() => {
    if (!jaPago) return 0;
    let delta = 0;
    for (const l of linhasParaConciliar) {
      if (l.matchExistente?.status === "pendente") {
        delta += l.tipo === "entrada" ? l.valorCents : -l.valorCents;
      }
    }
    return delta;
  })();

  const saldoAtualBase = !conta
    ? 0
    : jaPago
      ? conta.saldoDisponivelCents
      : conta.saldoProjetadoCents;

  const saldoAposImportacao =
    saldoAtualBase +
    totalEntradasSelecionadas -
    totalSaidasSelecionadas +
    deltaConciliacaoPendentes;

  const diferencaSaldoExtrato =
    previa?.saldoExtratoCents == null ? null : previa.saldoExtratoCents - saldoAposImportacao;

  const novoSaldoResultado = (() => {
    if (!resultado) return saldoAtualBase;
    const base = saldoAntesConfirmacao ?? saldoAtualBase;
    return base + resultado.totalEntradasCents - resultado.totalSaidasCents;
  })();

  async function gerarPrevia() {
    if (!conta || !arquivo || carregando) return;
    setCarregando(true);
    setErro(null);
    setSaldoAntesConfirmacao(saldoAtualBase);
    try {
      const resp = await apiContas.previaImportacaoExtrato(conta.id, arquivo);
      setPrevia(resp);
      setLinhas(
        resp.itens.map((item) => {
          const acaoInicial: AcaoLinhaExtrato =
            item.classificacao === "novo"
              ? "importar"
              : item.classificacao === "possivel_duplicata_manual"
                ? "conciliar"
                : "ignorar";
          return {
            chaveDedup: item.chaveDedup,
            data: item.data,
            tipo: item.tipo,
            descricao: item.descricao,
            valorCents: item.valorCents,
            categoriaId: item.categoriaSugeridaId,
            duplicado: item.duplicado,
            classificacao: item.classificacao,
            matchExistente: item.matchExistente ?? null,
            matchFatura: item.matchFatura ?? null,
            acao: acaoInicial,
          };
        }),
      );
      setPasso(2);
    } catch (e) {
      setErro(
        e instanceof ErroApi
          ? (e.detail ?? "Não foi possível ler o extrato.")
          : "Falha ao processar o arquivo.",
      );
    } finally {
      setCarregando(false);
    }
  }

  async function confirmar() {
    if (!conta || !previa || selecionadas.length === 0 || carregando) return;
    setCarregando(true);
    setErro(null);
    setSaldoAntesConfirmacao(saldoAtualBase);
    try {
      const resp = await apiContas.confirmarImportacaoExtrato(conta.id, {
        arquivoHash: previa.arquivoHash,
        arquivoNome: previa.arquivoNome,
        fonte: previa.fonte,
        jaPago,
        itens: selecionadas.map((l) => ({
          chaveDedup: l.chaveDedup,
          data: l.data,
          tipo: l.tipo,
          descricao: l.descricao,
          valorCents: l.valorCents,
          categoriaId: l.categoriaId,
          ...(l.acao === "conciliar" && l.matchExistente
            ? { conciliarComId: l.matchExistente.id }
            : {}),
        })),
      });
      setResultado(resp);
      setPasso(3);
      invalidacao.invalidar();
      const msgConc = resp.conciliados ? ` e ${resp.conciliados} conciliado(s)` : "";
      toast.mostrar(`${resp.importados} importado(s)${msgConc}.`, "sucesso");
    } catch (e) {
      setErro(
        e instanceof ErroApi
          ? (e.detail ?? "Não foi possível confirmar a importação.")
          : "Erro ao importar.",
      );
    } finally {
      setCarregando(false);
    }
  }

  function alternarTodos(marcar: boolean) {
    setLinhas((anteriores) =>
      anteriores.map((l) => {
        if (l.duplicado) return l;
        if (!marcar) return { ...l, acao: "ignorar" };
        if (l.classificacao === "novo") return { ...l, acao: "importar" };
        if (l.classificacao === "possivel_duplicata_manual") return { ...l, acao: "conciliar" };
        return l;
      }),
    );
  }

  function opcoesAcaoLinha(linha: LinhaEditavel) {
    const opcoes: Array<{ valor: AcaoLinhaExtrato; rotulo: string }> = [
      { valor: "ignorar", rotulo: "Ignorar" },
    ];
    if (linha.matchExistente) {
      opcoes.unshift({ valor: "conciliar", rotulo: "Conciliar" });
    }
    if (!linha.duplicado) {
      opcoes.push({ valor: "importar", rotulo: "Importar novo" });
    }
    return opcoes;
  }

  function atualizarLinha(chave: string, patch: Partial<LinhaEditavel>) {
    setLinhas((anteriores) =>
      anteriores.map((l) => (l.chaveDedup === chave ? { ...l, ...patch } : l)),
    );
  }

  const footer =
    passo === 1 ? (
      <div className="flex justify-end gap-3">
        <Button variante="light" onClick={onFechar}>
          Cancelar
        </Button>
        <Button variante="dark" disabled={!arquivo} carregando={carregando} onClick={gerarPrevia}>
          Continuar
        </Button>
      </div>
    ) : passo === 2 ? (
      <div className="flex justify-between gap-3">
        <Button variante="light" onClick={() => setPasso(1)}>
          Voltar
        </Button>
        <Button
          variante="dark"
          disabled={selecionadas.length === 0}
          carregando={carregando}
          onClick={confirmar}
        >
          Importar ({selecionadas.length})
        </Button>
      </div>
    ) : (
      <div className="flex justify-end">
        <Button variante="dark" onClick={onFechar}>
          Concluir
        </Button>
      </div>
    );

  return (
    <ModalDialog
      aberto={aberto}
      titulo={conta ? `Importar extrato · ${conta.nome}` : "Importar extrato"}
      eyebrow="Conciliação bancária"
      onFechar={onFechar}
      footer={footer}
    >
      {passo === 1 && (
        <div className="space-y-4">
          <UiFileDropzone
            id="extrato-arquivo-import"
            value={arquivo}
            onChange={setArquivo}
            accept=".ofx,.qfx,.csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          />

          <div className="rounded-xl border-2 border-zinc-900 bg-[#faf7f0] px-3.5 py-3">
            <UiSwitch
              id="import-extrato-japago"
              checked={jaPago}
              onChange={setJaPago}
              label="Marcar lançamentos importados como efetivados (pago/recebido)"
            />
            <p className="mt-1 text-[11px] font-medium text-zinc-600">
              Se ativado, os lançamentos já entram imediatamente no saldo disponível da conta.
            </p>
          </div>

          {erro && (
            <p
              className="rounded-xl border-2 border-rose-500 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-900"
              role="alert"
            >
              {erro}
            </p>
          )}
        </div>
      )}

      {passo === 2 && previa && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-zinc-900 bg-[#faf7f0] px-3.5 py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-3 font-bold">
              <span>Lidos: {previa.totalLidos}</span>
              {(previa.totalConciliaveis ?? 0) > 0 && (
                <span className="text-sky-800">Conciliáveis: {previa.totalConciliaveis}</span>
              )}
              {(previa.totalFaturasCartao ?? 0) > 0 && (
                <span className="text-purple-800">Faturas: {previa.totalFaturasCartao}</span>
              )}
              <span className="text-amber-800">Duplicados: {previa.totalDuplicados}</span>
              <span className="text-emerald-800">
                Novas entradas: <MoneyValue centavos={totalEntradasSelecionadas} tipo="entrada" />
              </span>
              <span className="text-rose-800">
                Novas saídas: <MoneyValue centavos={totalSaidasSelecionadas} tipo="saida" />
              </span>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                className="text-[11px] font-bold underline"
                onClick={() => alternarTodos(true)}
              >
                Marcar novos
              </button>
              <button
                type="button"
                className="text-[11px] font-bold underline"
                onClick={() => alternarTodos(false)}
              >
                Desmarcar
              </button>
            </div>
            <div className="mt-1 flex w-full flex-wrap items-center justify-between gap-2 border-t border-zinc-900/15 pt-2 text-xs font-bold">
              <span className="text-zinc-700">
                Saldo atual ({jaPago ? "disponível" : "projetado"}):{" "}
                <MoneyValue centavos={saldoAtualBase} />
              </span>
              <span className="text-zinc-900">
                Saldo após importar:{" "}
                <MoneyValue
                  centavos={saldoAposImportacao}
                  tipo={saldoAposImportacao >= 0 ? "entrada" : "saida"}
                />
              </span>
              {previa.saldoExtratoCents != null && (
                <span className="text-zinc-700">
                  Saldo no extrato: <MoneyValue centavos={previa.saldoExtratoCents} />
                </span>
              )}
            </div>
          </div>

          {diferencaSaldoExtrato !== null &&
            diferencaSaldoExtrato !== 0 &&
            previa.saldoExtratoCents != null && (
              <div className="rounded-xl border-2 border-amber-700 bg-amber-50 px-3.5 py-2 text-xs text-amber-950">
                Saldo após importar difere em{" "}
                <strong>
                  <MoneyValue centavos={Math.abs(diferencaSaldoExtrato)} />
                </strong>{" "}
                do saldo oficial do extrato (
                <strong>
                  <MoneyValue centavos={previa.saldoExtratoCents} />
                </strong>
                ). Verifique o saldo inicial da conta ou movimentações anteriores.
              </div>
            )}

          <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
            {linhas.map((linha) => (
              <div
                key={linha.chaveDedup}
                className={`flex flex-col gap-2 rounded-xl border-2 p-3 sm:flex-row sm:items-center sm:justify-between ${
                  linha.acao === "ignorar"
                    ? "border-zinc-300 bg-zinc-50/70 opacity-75"
                    : linha.acao === "conciliar"
                      ? "border-sky-700 bg-sky-50/50"
                      : "border-zinc-900 bg-white"
                }`}
              >
                <div className="flex min-w-0 items-start gap-2.5">
                  <UiCheckbox
                    checked={linha.acao !== "ignorar"}
                    disabled={linha.duplicado}
                    ariaLabel={`Incluir ${linha.descricao}`}
                    onChange={(v) =>
                      atualizarLinha(linha.chaveDedup, {
                        acao: v ? (linha.matchExistente ? "conciliar" : "importar") : "ignorar",
                      })
                    }
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                          linha.tipo === "entrada"
                            ? "bg-emerald-200 text-emerald-950"
                            : "bg-rose-200 text-rose-950"
                        }`}
                      >
                        {linha.tipo === "entrada" ? "Entrada" : "Saída"}
                      </span>
                      <span className="font-mono-num text-[11px] font-bold text-zinc-600">
                        {formatarBR(linha.data)}
                      </span>
                      {linha.classificacao === "duplicado" ? (
                        <span className="rounded bg-amber-200 px-1.5 py-0.5 text-[10px] font-bold text-amber-950">
                          Já importado
                        </span>
                      ) : linha.classificacao === "pagamento_fatura" && linha.matchFatura ? (
                        <span className="rounded bg-purple-200 px-1.5 py-0.5 text-[10px] font-bold text-purple-950">
                          Fatura {linha.matchFatura.cartaoNome} ({linha.matchFatura.competencia})
                        </span>
                      ) : linha.classificacao === "possivel_duplicata_manual" &&
                        linha.matchExistente ? (
                        <span className="rounded bg-sky-200 px-1.5 py-0.5 text-[10px] font-bold text-sky-950">
                          Manual: {linha.matchExistente.descricao} (
                          {formatarBR(linha.matchExistente.data)})
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 truncate text-xs font-bold text-zinc-950">
                      {linha.descricao}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 sm:justify-end">
                  {!linha.duplicado && (
                    <div className="w-32">
                      <UiSelect
                        value={linha.acao}
                        opcoes={opcoesAcaoLinha(linha)}
                        ariaLabel="Ação na importação"
                        onChange={(v) =>
                          atualizarLinha(linha.chaveDedup, { acao: v as AcaoLinhaExtrato })
                        }
                      />
                    </div>
                  )}
                  {linha.acao === "importar" && (
                    <div className="w-36">
                      <UiSelect
                        value={linha.categoriaId}
                        opcoes={opcoesCategorias}
                        ariaLabel="Categoria"
                        onChange={(v) =>
                          atualizarLinha(linha.chaveDedup, { categoriaId: Number(v) })
                        }
                      />
                    </div>
                  )}
                  <MoneyValue
                    centavos={linha.valorCents}
                    tipo={linha.tipo}
                    className="text-xs font-bold"
                  />
                </div>
              </div>
            ))}
          </div>

          {erro && (
            <p
              className="rounded-xl border-2 border-rose-500 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-900"
              role="alert"
            >
              {erro}
            </p>
          )}
        </div>
      )}

      {passo === 3 && resultado && (
        <div className="space-y-3 py-4 text-center">
          <p className="font-display text-2xl font-bold text-emerald-900">Importação concluída!</p>
          <p className="text-sm font-medium text-zinc-700">
            <strong>{resultado.importados}</strong> adicionado(s),{" "}
            <strong>{resultado.conciliados ?? 0}</strong> conciliado(s) e{" "}
            <strong>{resultado.ignoradosDuplicados}</strong> duplicado(s) ignorado(s).
          </p>
          <div className="flex justify-center gap-4 text-xs font-bold">
            <span>
              Entradas: <MoneyValue centavos={resultado.totalEntradasCents} tipo="entrada" />
            </span>
            <span>
              Saídas: <MoneyValue centavos={resultado.totalSaidasCents} tipo="saida" />
            </span>
          </div>
          <div className="mx-auto inline-flex items-center gap-2 rounded-xl border-2 border-zinc-900 bg-[#faf7f0] px-4 py-2 text-xs font-bold">
            <span className="text-zinc-700">
              Novo saldo ({jaPago ? "disponível" : "projetado"}):
            </span>
            <MoneyValue
              centavos={novoSaldoResultado}
              tipo={novoSaldoResultado >= 0 ? "entrada" : "saida"}
            />
          </div>
        </div>
      )}
    </ModalDialog>
  );
}
