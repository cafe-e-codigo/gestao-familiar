import { ref, watch, type Ref } from "vue";
import type { Resumo } from "@orcamento-familiar/contracts";
import { ErroApi } from "@/api/http";
import { relatorios } from "@/api/modules/relatorios";
import { useInvalidacaoStore } from "@/stores/invalidacao";

/**
 * SPEC-UI §5.2 — estado de servidor por leitura.
 * Os agregados vêm TODOS do servidor (`GET /relatorios/resumo?m=`): o cliente
 * nunca soma itens (R1/§2.1) e só deriva razões de counts prontos (§5.2).
 */
export function useResumo(
  m: Ref<string>,
  contaId?: Ref<number | undefined>,
  habilitado?: Ref<boolean>,
) {
  const invalidacao = useInvalidacaoStore();
  const dados = ref<Resumo | null>(null);
  const carregando = ref(false);
  const erro = ref<ErroApi | null>(null);
  let sequencia = 0;

  async function carregar() {
    if (habilitado && !habilitado.value) return;
    const minhaVez = ++sequencia;
    carregando.value = true;
    erro.value = null;
    try {
      const resposta = await relatorios.resumo(m.value, contaId?.value);
      if (minhaVez !== sequencia) return; // resposta obsoleta — descarta
      dados.value = resposta;
    } catch (falha) {
      if (minhaVez !== sequencia) return;
      dados.value = null;
      erro.value = falha instanceof ErroApi ? falha : new ErroApi(0, null, true);
    } finally {
      if (minhaVez === sequencia) carregando.value = false;
    }
  }

  watch(
    [m, () => contaId?.value, () => habilitado?.value ?? true],
    () => void carregar(),
    { immediate: true },
  );
  // INV-UI-1: mutação → re-fetch do servidor (nunca replay manual)
  watch(() => invalidacao.token, () => void carregar());

  return { dados, carregando, erro, carregar };
}
