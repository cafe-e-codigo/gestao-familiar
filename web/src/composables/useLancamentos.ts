import { computed, ref, watch, type Ref } from "vue";
import { ErroApi } from "@/api/http";
import {
  lancamentos,
  type EdicaoLancamento,
  type EntradaLancamento,
  type EscopoSerieLancamento,
  type ItemLancamento,
  type OrdemLista,
  type StatusFiltro,
  type TipoMovimento,
} from "@/api/modules/lancamentos";
import { useInvalidacaoStore } from "@/stores/invalidacao";
import { useToastStore } from "@/stores/toast";

/**
 * SPEC-UI §5.2/§5.5 — lista de lançamentos:
 * - P0 SEM `?m=` e sem filtro de status (veredito Vision→Lex A3);
 * - offset `pageSize=100`, ordem `order=data_desc`, "Carregar mais"
 *   (sem scroll infinito — WCAG 2.4.3/3.2);
 * - INV-UI-1.3: toggle de pagamento otimista com snapshot; erro → rollback +
 *   re-fetch (fonte = servidor).
 */
export function useLancamentos(
  opcoes: {
    pageSize?: number;
    status?: StatusFiltro;
    tipo?: Ref<TipoMovimento | undefined>;
    m?: Ref<string | undefined>;
    contaId?: Ref<number | undefined>;
    habilitado?: Ref<boolean>;
    order?: OrdemLista;
    incluirItensCartao?: Ref<boolean>;
  } = {},
) {
  const pageSize = opcoes.pageSize ?? 100;
  const status = opcoes.status;
  const tipo = opcoes.tipo;
  const m = opcoes.m;
  const contaId = opcoes.contaId;
  const habilitado = opcoes.habilitado;
  const order = opcoes.order ?? "data_desc";
  const incluirItensCartao = opcoes.incluirItensCartao;
  const invalidacao = useInvalidacaoStore();
  const toast = useToastStore();

  const itens = ref<ItemLancamento[]>([]);
  const total = ref(0);
  const pagina = ref(1);
  const carregando = ref(false);
  const carregandoMais = ref(false);
  const erro = ref<ErroApi | null>(null);

  const temMais = computed(() => itens.value.length < total.value);
  const quantidade = computed(() => itens.value.length);

  let sequencia = 0;

  async function carregar() {
    if (habilitado && !habilitado.value) return;
    const minhaVez = ++sequencia;
    carregando.value = true;
    erro.value = null;
    try {
      const resposta = await lancamentos.listar({
        page: 1,
        pageSize,
        status,
        tipo: tipo?.value,
        m: m?.value,
        contaId: contaId?.value,
        order,
        incluirItensCartao: incluirItensCartao?.value,
      });
      if (minhaVez !== sequencia) return;
      itens.value = resposta.itens;
      total.value = resposta.total;
      pagina.value = 1;
    } catch (falha) {
      if (minhaVez !== sequencia) return;
      itens.value = [];
      erro.value = falha instanceof ErroApi ? falha : new ErroApi(0, null, true);
    } finally {
      if (minhaVez === sequencia) carregando.value = false;
    }
  }

  async function carregarMais() {
    if (carregandoMais.value || !temMais.value) return;
    const minhaVez = sequencia;
    const proxima = pagina.value + 1;
    carregandoMais.value = true;
    try {
      const resposta = await lancamentos.listar({
        page: proxima,
        pageSize,
        status,
        tipo: tipo?.value,
        m: m?.value,
        contaId: contaId?.value,
        order,
        incluirItensCartao: incluirItensCartao?.value,
      });
      if (minhaVez !== sequencia) return;
      itens.value = [...itens.value, ...resposta.itens];
      total.value = resposta.total;
      pagina.value = proxima;
    } catch (falha) {
      if (minhaVez !== sequencia) return;
      erro.value = falha instanceof ErroApi ? falha : new ErroApi(0, null, true);
    } finally {
      carregandoMais.value = false;
    }
  }

  /** INV-UI-1.1: mutação em /lancamentos → re-fetch de lista/resumo/contas. */
  function invalidar() {
    invalidacao.invalidar();
  }

  async function criar(entrada: EntradaLancamento): Promise<ItemLancamento> {
    const criado = await lancamentos.criar(entrada);
    invalidar();
    return criado;
  }

  async function editar(id: number, entrada: EdicaoLancamento): Promise<ItemLancamento> {
    const atualizado = await lancamentos.atualizar(id, entrada);
    invalidar();
    return atualizado;
  }

  async function excluir(id: number, escopo?: EscopoSerieLancamento): Promise<void> {
    await lancamentos.excluir(id, escopo);
    invalidar();
    toast.mostrar(
      escopo === "proximos" ? "Lançamentos da série excluídos." : "Lançamento excluído.",
      "sucesso",
    );
  }

  /** Toggle otimista (snapshot) — rollback + re-fetch em erro (INV-UI-1.3). */
  async function alternarPagamento(item: ItemLancamento, proximo: "pago" | "pendente") {
    const anterior = { status: item.status, pagoEm: item.pagoEm };
    item.status = proximo; // otimista — só o status; nenhum timestamp é inventado

    try {
      const atualizado =
        proximo === "pago"
          ? await lancamentos.pagar(item.id)
          : await lancamentos.desfazerPagamento(item.id);
      // servidor é a fonte da verdade; sem corpo (204) mantém o otimista
      if (atualizado) {
        item.status = atualizado.status;
        item.pagoEm = atualizado.pagoEm;
      }
      invalidar();
      const mensagemSucesso =
        item.tipo === "entrada"
          ? proximo === "pago"
            ? "Lançamento marcado como recebido."
            : "Recebimento desfeito."
          : proximo === "pago"
            ? "Lançamento marcado como pago."
            : "Pagamento desfeito.";
      toast.mostrar(mensagemSucesso, "sucesso");
    } catch (falha) {
      item.status = anterior.status;
      item.pagoEm = anterior.pagoEm;
      await carregar(); // fonte da verdade = servidor
      if (!(falha instanceof ErroApi) || !falha.ehSessaoExpirada) {
        toast.mostrar("Não foi possível atualizar o pagamento.", "erro");
      }
      throw falha;
    }
  }

  const pagar = (item: ItemLancamento) => alternarPagamento(item, "pago");
  const desfazerPagamento = (item: ItemLancamento) => alternarPagamento(item, "pendente");

  watch(
    [
      () => invalidacao.token,
      () => incluirItensCartao?.value,
      () => tipo?.value,
      () => m?.value,
      () => contaId?.value,
      () => habilitado?.value ?? true,
    ],
    () => void carregar(),
  );
  void carregar();

  return {
    itens,
    total,
    pagina,
    carregando,
    carregandoMais,
    erro,
    temMais,
    quantidade,
    carregar,
    carregarMais,
    criar,
    editar,
    excluir,
    pagar,
    desfazerPagamento,
  };
}
