import { ref, watch, type Ref } from "vue";
import type { GraficosResumo } from "@orcamento-familiar/contracts";
import { ErroApi } from "@/api/http";
import { relatorios } from "@/api/modules/relatorios";
import { useInvalidacaoStore } from "@/stores/invalidacao";

export function useGraficosResumo(m: Ref<string>) {
  const invalidacao = useInvalidacaoStore();
  const dados = ref<GraficosResumo | null>(null);
  const carregando = ref(false);
  const erro = ref<ErroApi | null>(null);
  let sequencia = 0;

  async function carregar() {
    const minhaVez = ++sequencia;
    carregando.value = true;
    erro.value = null;
    try {
      const resposta = await relatorios.graficos(m.value);
      if (minhaVez !== sequencia) return;
      dados.value = resposta;
    } catch (falha) {
      if (minhaVez !== sequencia) return;
      dados.value = null;
      erro.value = falha instanceof ErroApi ? falha : new ErroApi(0, null, true);
    } finally {
      if (minhaVez === sequencia) carregando.value = false;
    }
  }

  watch(m, () => void carregar(), { immediate: true });
  watch(() => invalidacao.token, () => void carregar());

  return { dados, carregando, erro, carregar };
}
