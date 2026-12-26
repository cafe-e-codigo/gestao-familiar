import { useEffect, useState } from "react";
import type { PreviaImportacaoResposta, ResultadoImportacao } from "orcamento-familiar-contracts";
import { ErroApi } from "@/api/http";
import { cartoes as apiCartoes, type ItemCartao } from "@/api/modules/cartoes";
import type { ItemCategoria } from "@/api/modules/categorias";
import { calcularCicloFatura } from "@/composables/useCicloCartao";
import { useDate } from "@/composables/useDate";
import { invalidacao } from "@/stores/invalidacao";
import { toast } from "@/stores/toast";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { MoneyValue } from "@/components/ui/MoneyValue";
import { Button } from "@/components/ui/button";
import { UiCheckbox } from "@/components/ui/UiCheckbox";
import { UiField } from "@/components/ui/UiField";
import { UiFileDropzone } from "@/components/ui/UiFileDropzone";
import { UiInput } from "@/components/ui/UiInput";
import { UiSelect } from "@/components/ui/UiSelect";

interface LinhaEditavel {
  chaveDedup: string;
  data: string;
  descricao: string;
  valorCents: number;
  parcelaAtual: number | null;
  parcelaTotal: number | null;
  cartaoTipo: string | null;
  cartaoFinal: string | null;
  categoriaId: number;
  duplicado: boolean;
  atualizavel: boolean;
  incluir: boolean;
}

interface Props {
  aberto: boolean;
  cartao: ItemCartao | null;
  competenciaInicial: string;
  categorias: ItemCategoria[];
  onFechar: () => void;
}

export function ImportarFaturaModal({
  aberto,
  cartao,
  competenciaInicial,
  categorias,
  onFechar,
}: Props) {
  const { formatarBR, hojeCalendario } = useDate();

  const [passo, setPasso] = useState<1 | 2 | 3>(1);
  const [competencia, setCompetencia] = useState(competenciaInicial);
  const [dataVencimento, setDataVencimento] = useState("");
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [senhaPdf, setSenhaPdf] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [previa, setPrevia] = useState<PreviaImportacaoResposta | null>(null);
  const [linhas, setLinhas] = useState<LinhaEditavel[]>([]);
  const [abaSelecionada, setAbaSelecionada] = useState("");
  const [colData, setColData] = useState("");
  const [colDescricao, setColDescricao] = useState("");
  const [colValor, setColValor] = useState("");
  const [colParcela, setColParcela] = useState("__nenhuma__");
  const [colTipoCartao, setColTipoCartao] = useState("__nenhuma__");
  const [colNumCartao, setColNumCartao] = useState("__nenhuma__");
  const [resultado, setResultado] = useState<ResultadoImportacao | null>(null);

  const hintCiclo = (() => {
    if (!cartao || !/^\d{4}-\d{2}$/.test(competencia)) return undefined;
    const hoje = hojeCalendario();
    const ciclo = calcularCicloFatura(
      competencia,
      cartao.diaFechamento,
      hoje,
      dataVencimento || null,
    );
    return ciclo.fechada
      ? `Fechou em ${formatarBR(ciclo.dataFechamento)}`
      : `Fecha em ${formatarBR(ciclo.dataFechamento)}`;
  })();

  useEffect(() => {
    if (aberto) {
      setPasso(1);
      setCompetencia(competenciaInicial);
      setDataVencimento("");
      setArquivo(null);
      setSenhaPdf("");
      setErro(null);
      setPrevia(null);
      setLinhas([]);
      setResultado(null);
    }
  }, [aberto]);

  useEffect(() => {
    setErro(null);
  }, [arquivo]);

  const opcoesColunas = (previa?.colunasDisponiveis ?? []).map((c) => ({ valor: c, rotulo: c }));
  const opcoesColunasOpcionais = [
    { valor: "__nenhuma__", rotulo: "Não usar" },
    ...opcoesColunas,
  ];
  const opcoesCategorias = categorias.map((c) => ({ valor: c.id, rotulo: c.nome }));
  const fallbackCatId = categorias[0]?.id ?? 1;

  async function gerarPrevia(comMapeamento = false) {
    if (!cartao || !arquivo || carregando) return;
    setCarregando(true);
    setErro(null);
    try {
      const resp = await apiCartoes.previaImportacao(cartao.id, {
        arquivo,
        competencia,
        senhaPdf: senhaPdf || undefined,
        aba: comMapeamento && abaSelecionada ? abaSelecionada : undefined,
        colunaData: comMapeamento && colData ? colData : undefined,
        colunaDescricao: comMapeamento && colDescricao ? colDescricao : undefined,
        colunaValor: comMapeamento && colValor ? colValor : undefined,
        colunaParcela: comMapeamento && colParcela ? colParcela : undefined,
        colunaTipoCartao: comMapeamento && colTipoCartao ? colTipoCartao : undefined,
        colunaNumCartao: comMapeamento && colNumCartao ? colNumCartao : undefined,
      });
      setPrevia(resp);
      setCompetencia(resp.competencia);
      if (resp.dataVencimentoDetectada) {
        setDataVencimento(resp.dataVencimentoDetectada);
      } else if (!dataVencimento) {
        setDataVencimento(`${resp.competencia}-10`);
      }
      setAbaSelecionada(resp.abasDisponiveis[0] ?? "");
      setColData(resp.mapeamentoUsado?.colunaData ?? "");
      setColDescricao(resp.mapeamentoUsado?.colunaDescricao ?? "");
      setColValor(resp.mapeamentoUsado?.colunaValor ?? "");
      setColParcela(resp.mapeamentoUsado?.colunaParcela ?? "__nenhuma__");
      setColTipoCartao(resp.mapeamentoUsado?.colunaTipoCartao ?? "__nenhuma__");
      setColNumCartao(resp.mapeamentoUsado?.colunaNumCartao ?? "__nenhuma__");

      setLinhas(
        resp.itens.map((item) => ({
          chaveDedup: item.chaveDedup,
          data: item.data,
          descricao: item.descricao,
          valorCents: item.valorCents,
          parcelaAtual: item.parcelaAtual,
          parcelaTotal: item.parcelaTotal,
          cartaoTipo: item.cartaoTipo ?? null,
          cartaoFinal: item.cartaoFinal ?? null,
          categoriaId: item.categoriaSugeridaId ?? fallbackCatId,
          duplicado: item.duplicado,
          atualizavel: item.atualizavel ?? false,
          incluir: !item.duplicado || Boolean(item.atualizavel),
        })),
      );
      setPasso(2);
    } catch (falha) {
      setErro(
        falha instanceof ErroApi
          ? (falha.detail ?? "Falha ao processar o arquivo da fatura.")
          : "Não foi possível enviar o arquivo.",
      );
    } finally {
      setCarregando(false);
    }
  }

  const selecionadas = linhas.filter((l) => l.incluir && (!l.duplicado || l.atualizavel));
  const qtdNovas = linhas.filter((l) => !l.duplicado).length;
  const qtdAtualizaveis = linhas.filter((l) => l.atualizavel).length;
  const qtdIgnoradas = linhas.filter((l) => l.duplicado && !l.atualizavel).length;
  const qtdParcelados = linhas.filter(
    (l) => l.parcelaAtual !== null && l.parcelaTotal !== null && l.parcelaTotal > 1,
  ).length;
  const totalSelecionadoCents = selecionadas.reduce((s, l) => s + l.valorCents, 0);

  async function confirmar() {
    if (
      !cartao ||
      !previa ||
      selecionadas.length === 0 ||
      !/^\d{4}-\d{2}-\d{2}$/.test(dataVencimento) ||
      carregando
    ) {
      return;
    }
    setCarregando(true);
    setErro(null);
    try {
      const res = await apiCartoes.confirmarImportacao(cartao.id, {
        arquivoHash: previa.arquivoHash,
        arquivoNome: previa.arquivoNome,
        fonte: previa.fonte,
        competencia: previa.competencia,
        dataVencimento,
        itens: selecionadas.map((l) => ({
          chaveDedup: l.chaveDedup,
          data: l.data,
          descricao: l.descricao,
          valorCents: l.valorCents,
          categoriaId: l.categoriaId,
          parcelaAtual: l.parcelaAtual,
          parcelaTotal: l.parcelaTotal,
          cartaoTipo: l.cartaoTipo,
          cartaoFinal: l.cartaoFinal,
        })),
      });
      setResultado(res);
      setPasso(3);
      invalidacao.invalidar();
      const partesToast: string[] = [];
      if (res.linhasNovas > 0) partesToast.push(`${res.linhasNovas} importada(s)`);
      if (res.linhasAtualizadas > 0) partesToast.push(`${res.linhasAtualizadas} atualizada(s)`);
      toast.mostrar(
        partesToast.length > 0 ? partesToast.join(" · ") : "Nenhuma alteração aplicada.",
        "sucesso",
      );
    } catch (falha) {
      setErro(
        falha instanceof ErroApi
          ? (falha.detail ?? "Não foi possível gravar os lançamentos.")
          : "Falha ao confirmar importação.",
      );
    } finally {
      setCarregando(false);
    }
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
        <Button
          variante="dark"
          bloqueado={!arquivo}
          carregando={carregando}
          onClick={() => void gerarPrevia(false)}
        >
          Analisar fatura
        </Button>
      </div>
    ) : passo === 2 && previa ? (
      <div className="flex flex-wrap justify-between gap-3">
        <Button variante="light" onClick={() => setPasso(1)}>
          Voltar
        </Button>
        <Button
          variante="green"
          bloqueado={selecionadas.length === 0}
          carregando={carregando}
          onClick={confirmar}
        >
          {qtdNovas === 0 && qtdAtualizaveis > 0
            ? `Atualizar ${selecionadas.length} compra(s)`
            : `Importar ${selecionadas.length} compra(s)`}
        </Button>
      </div>
    ) : passo === 3 && resultado ? (
      <div className="flex justify-end">
        <Button variante="dark" onClick={onFechar}>
          Concluir
        </Button>
      </div>
    ) : null;

  return (
    <ModalDialog
      aberto={aberto}
      titulo={cartao ? `Importar fatura · ${cartao.nome}` : "Importar fatura"}
      eyebrow="Fatura PDF / XLSX / CSV"
      onFechar={onFechar}
      footer={footer}
    >
      {passo === 1 && (
        <div className="space-y-4">
          <UiField id="imp-comp" label="Competência da fatura (AAAA-MM)" hint={hintCiclo}>
            <UiInput
              id="imp-comp"
              value={competencia}
              onChange={(v) => setCompetencia(String(v))}
              type="month"
            />
          </UiField>

          <UiField
            id="imp-arq"
            label="Arquivo da fatura (.pdf, .xlsx ou .csv)"
            hint="Máximo 10 MB. Processado em memória sem gravar o arquivo."
          >
            <UiFileDropzone
              id="imp-arq"
              value={arquivo}
              onChange={setArquivo}
              accept=".pdf,.xlsx,.csv,application/pdf,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            />
          </UiField>

          <UiField
            id="imp-senha"
            label="Senha do PDF"
            opcional
            hint="Ex.: dígitos do CPF. Deixe vazio se não tiver senha."
          >
            <UiInput
              id="imp-senha"
              value={senhaPdf}
              onChange={(v) => setSenhaPdf(String(v))}
              type="password"
              autoComplete="off"
              placeholder="Deixe vazio se não tiver senha"
            />
          </UiField>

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
          {(previa.fonte === "xlsx" || previa.fonte === "csv") &&
            previa.colunasDisponiveis.length > 0 && (
              <div className="rounded-xl border-2 border-zinc-900 bg-[#f2ede1] p-3 text-xs">
                <p className="mb-2 font-bold">
                  Mapeamento de colunas ({previa.colunasDisponiveis.length} colunas detectadas)
                </p>
                <div className="grid gap-2.5 sm:grid-cols-3">
                  <div>
                    <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-zinc-700">
                      Data
                    </p>
                    <UiSelect
                      value={colData}
                      opcoes={opcoesColunas}
                      placeholder="Data…"
                      compacto
                      ariaLabel="Coluna de data"
                      onChange={(v) => setColData(String(v))}
                    />
                  </div>
                  <div>
                    <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-zinc-700">
                      Descrição
                    </p>
                    <UiSelect
                      value={colDescricao}
                      opcoes={opcoesColunas}
                      placeholder="Descrição…"
                      compacto
                      ariaLabel="Coluna de descrição"
                      onChange={(v) => setColDescricao(String(v))}
                    />
                  </div>
                  <div>
                    <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-zinc-700">
                      Valor
                    </p>
                    <UiSelect
                      value={colValor}
                      opcoes={opcoesColunas}
                      placeholder="Valor…"
                      compacto
                      ariaLabel="Coluna de valor"
                      onChange={(v) => setColValor(String(v))}
                    />
                  </div>
                  <div>
                    <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-zinc-700">
                      Parcelamento (opcional)
                    </p>
                    <UiSelect
                      value={colParcela}
                      opcoes={opcoesColunasOpcionais}
                      placeholder="Não usar"
                      compacto
                      ariaLabel="Coluna de parcelamento"
                      onChange={(v) => setColParcela(String(v))}
                    />
                  </div>
                  <div>
                    <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-zinc-700">
                      Tipo do cartão (opcional)
                    </p>
                    <UiSelect
                      value={colTipoCartao}
                      opcoes={opcoesColunasOpcionais}
                      placeholder="Não usar"
                      compacto
                      ariaLabel="Coluna de tipo do cartão"
                      onChange={(v) => setColTipoCartao(String(v))}
                    />
                  </div>
                  <div>
                    <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-zinc-700">
                      Número do cartão (opcional)
                    </p>
                    <UiSelect
                      value={colNumCartao}
                      opcoes={opcoesColunasOpcionais}
                      placeholder="Não usar"
                      compacto
                      ariaLabel="Coluna de número do cartão"
                      onChange={(v) => setColNumCartao(String(v))}
                    />
                  </div>
                </div>
                <div className="mt-2.5 flex justify-end">
                  <Button
                    variante="light"
                    className="text-xs"
                    carregando={carregando}
                    onClick={() => void gerarPrevia(true)}
                  >
                    Reprocessar colunas
                  </Button>
                </div>
              </div>
            )}

          <UiField
            id="imp-vencimento"
            label="Data de vencimento da fatura"
            hint={
              previa.dataVencimentoDetectada
                ? "Detectado automaticamente no arquivo da fatura (ajuste se necessário)."
                : "Informe a data exata de vencimento desta fatura."
            }
          >
            <UiInput
              id="imp-vencimento"
              value={dataVencimento}
              onChange={(v) => setDataVencimento(String(v))}
              type="date"
              required
            />
          </UiField>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
            <span>
              {qtdNovas} nova(s)
              {qtdAtualizaveis > 0 && <> · {qtdAtualizaveis} para atualizar</>} · {qtdIgnoradas}{" "}
              já atualizada(s)
              {qtdParcelados > 0 && <> · {qtdParcelados} parcelada(s)</>}
            </span>
            <span>
              Total selecionado: <MoneyValue centavos={totalSelecionadoCents} />
            </span>
          </div>

          {previa.itens.length > 0 && qtdNovas === 0 && qtdAtualizaveis === 0 && (
            <div className="rounded-xl border-2 border-zinc-900 bg-[#a7f3d0] p-3 text-xs font-bold text-emerald-950">
              Fatura já está atualizada — todas as compras deste arquivo já foram importadas
              anteriormente.
            </div>
          )}

          {linhas.length === 0 ? (
            <div className="rounded-xl border-2 border-zinc-900 bg-amber-50 p-4 text-xs font-medium">
              Nenhuma compra reconhecida automaticamente. Se for Excel, ajuste o mapeamento de
              colunas acima.
            </div>
          ) : (
            <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
              {linhas.map((linha) => (
                <div
                  key={linha.chaveDedup}
                  className={`flex flex-col gap-2 rounded-xl border-2 border-zinc-900 bg-white p-3 text-xs sm:flex-row sm:items-center ${
                    !linha.incluir ? "opacity-60" : ""
                  }`}
                >
                  <UiCheckbox
                    checked={linha.incluir}
                    disabled={linha.duplicado && !linha.atualizavel}
                    ariaLabel={`Incluir ${linha.descricao}`}
                    onChange={(v) => atualizarLinha(linha.chaveDedup, { incluir: v })}
                  />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1.5 font-bold leading-snug">
                      <span className="min-w-0 max-w-full break-words">{linha.descricao}</span>
                      {linha.atualizavel ? (
                        <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded bg-[#bae6fd] px-1.5 py-0.5 text-[10px] font-bold leading-tight text-sky-950">
                          Atualizar dados
                        </span>
                      ) : linha.duplicado ? (
                        <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded bg-amber-200 px-1.5 py-0.5 text-[10px] font-bold leading-tight text-amber-950">
                          Já importado
                        </span>
                      ) : null}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1.5 text-[11px] leading-snug text-zinc-600">
                      <span className="min-w-0">{formatarBR(linha.data)}</span>
                      {linha.parcelaAtual && linha.parcelaTotal && (
                        <span
                          className={`inline-flex shrink-0 items-center whitespace-nowrap rounded border border-zinc-900/40 px-1.5 py-0.5 text-[10px] font-bold leading-tight ${
                            linha.parcelaAtual === linha.parcelaTotal
                              ? "bg-[#a7f3d0] text-emerald-950"
                              : "bg-[#e9d5ff] text-purple-950"
                          }`}
                        >
                          Parcela {linha.parcelaAtual}/{linha.parcelaTotal}
                          {linha.parcelaAtual === linha.parcelaTotal
                            ? " · última"
                            : ` · faltam ${linha.parcelaTotal - linha.parcelaAtual}`}
                        </span>
                      )}
                      {(linha.cartaoTipo || linha.cartaoFinal) && (
                        <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded border border-zinc-900/40 bg-[#faf7f0] px-1.5 py-0.5 font-semibold text-zinc-800">
                          {[linha.cartaoTipo, linha.cartaoFinal ? `••${linha.cartaoFinal}` : null]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="w-full sm:w-44">
                    <UiSelect
                      value={linha.categoriaId}
                      opcoes={opcoesCategorias}
                      compacto
                      searchable
                      ariaLabel={`Categoria de ${linha.descricao}`}
                      onChange={(v) => atualizarLinha(linha.chaveDedup, { categoriaId: Number(v) })}
                    />
                  </div>
                  <span className="shrink-0 font-mono-num font-bold">
                    <MoneyValue centavos={linha.valorCents} />
                  </span>
                </div>
              ))}
            </div>
          )}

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
        <div className="space-y-4 text-center">
          <p className="font-display text-2xl">Fatura processada com sucesso!</p>
          <p className="text-sm text-zinc-700">
            <strong>{resultado.linhasNovas}</strong> adicionada(s),{" "}
            <strong>{resultado.linhasAtualizadas}</strong> atualizada(s) e{" "}
            <strong>{resultado.linhasIgnoradas}</strong> ignorada(s).
          </p>
        </div>
      )}
    </ModalDialog>
  );
}
