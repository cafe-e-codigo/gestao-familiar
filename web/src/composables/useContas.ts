import { computed, ref, watch } from "vue";
import { ErroApi } from "@/api/http";
import { contas, type EdicaoConta, type EntradaConta, type ItemConta } from "@/api/modules/contas";
import { useInvalidacaoStore } from "@/stores/invalidacao";
import { useToastStore } from "@/stores/toast";

/**
 * SPEC-UI §2.5 `/contas` — imune a `?m=` (saldo é sempre-agora).
 * Totais somam CENTAVOS INTEIROS do `GET /contas` (disponível e projetado) —
 * nenhuma base é misturada (SPEC-PROD §2.1) e nenhum número é decorativo.
 */
export function useContas() {
  const invalidacao = useInvalidacaoStore();
  const toast = useToastStore();

  const itens = ref<ItemConta[]>([]);
  const carregando = ref(false);
  const erro = ref<ErroApi | null>(null);
  let sequencia = 0;

  const totalDisponivel = computed(() =>
    itens.value.reduce((soma, conta) => soma + conta.saldoDisponivelCents, 0),
  );
  const totalProjetado = computed(() =>
    itens.value.reduce((soma, conta) => soma + conta.saldoProjetadoCents, 0),
  );

  async function carregar() {
    const minhaVez = ++sequencia;
    carregando.value = true;
    erro.value = null;
    try {
      const resposta = await contas.listar();
      if (minhaVez !== sequencia) return;
      itens.value = resposta.itens; // envelope `{ itens, total, page, pageSize }`
    } catch (falha) {
      if (minhaVez !== sequencia) return;
      itens.value = [];
      erro.value = falha instanceof ErroApi ? falha : new ErroApi(0, null, true);
    } finally {
      if (minhaVez === sequencia) carregando.value = false;
    }
  }

  async function criar(entrada: EntradaConta): Promise<ItemConta> {
    const criada = await contas.criar(entrada);
    invalidacao.invalidar();
    return criada;
  }

  async function editar(id: number, entrada: EdicaoConta): Promise<ItemConta> {
    const atualizada = await contas.atualizar(id, entrada);
    invalidacao.invalidar();
    return atualizada;
  }

  async function excluir(id: number): Promise<void> {
    await contas.excluir(id);
    invalidacao.invalidar();
    toast.mostrar("Conta excluída.", "sucesso");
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
    totalDisponivel,
    totalProjetado,
  };
}
