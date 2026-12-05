import { computed, ref, watch } from "vue";
import { ErroApi } from "@/api/http";
import {
  cartoes,
  type EdicaoCartao,
  type EntradaCartao,
  type ItemCartao,
} from "@/api/modules/cartoes";
import { useInvalidacaoStore } from "@/stores/invalidacao";
import { useToastStore } from "@/stores/toast";

export function useCartoes() {
  const invalidacao = useInvalidacaoStore();
  const toast = useToastStore();

  const itens = ref<ItemCartao[]>([]);
  const carregando = ref(false);
  const erro = ref<ErroApi | null>(null);
  let sequencia = 0;

  const limiteTotal = computed(() =>
    itens.value.reduce((soma, c) => soma + (c.limiteCents ?? 0), 0),
  );
  const limiteDisponivelTotal = computed(() =>
    itens.value.reduce((soma, c) => soma + (c.limiteDisponivelCents ?? 0), 0),
  );
  const faturasAtuaisTotal = computed(() =>
    itens.value.reduce((soma, c) => soma + (c.faturaAtualPendenteCents ?? c.faturaAtualCents ?? 0), 0),
  );

  async function carregar() {
    const minhaVez = ++sequencia;
    carregando.value = true;
    erro.value = null;
    try {
      const resposta = await cartoes.listar();
      if (minhaVez !== sequencia) return;
      itens.value = resposta.itens;
    } catch (falha) {
      if (minhaVez !== sequencia) return;
      itens.value = [];
      erro.value = falha instanceof ErroApi ? falha : new ErroApi(0, null, true);
    } finally {
      if (minhaVez === sequencia) carregando.value = false;
    }
  }

  async function criar(entrada: EntradaCartao): Promise<ItemCartao> {
    const criado = await cartoes.criar(entrada);
    invalidacao.invalidar();
    return criado;
  }

  async function editar(id: number, entrada: EdicaoCartao): Promise<ItemCartao> {
    const atualizado = await cartoes.atualizar(id, entrada);
    invalidacao.invalidar();
    return atualizado;
  }

  async function excluir(id: number): Promise<void> {
    await cartoes.excluir(id);
    invalidacao.invalidar();
    toast.mostrar("Cartão excluído.", "sucesso");
  }

  watch(() => invalidacao.token, () => void carregar());
  void carregar();

  return {
    itens,
    carregando,
    erro,
    carregar,
    criar,
    editar,
    excluir,
    limiteTotal,
    limiteDisponivelTotal,
    faturasAtuaisTotal,
  };
}
