import { computed, ref, watch, type Ref } from "vue";
import { ErroApi } from "@/api/http";
import {
  contas,
  type ExtratoContaDto,
  type FormatoExportacaoExtrato,
  type ParametrosExtratoConta,
  type StatusExtrato,
  type TipoLancamento,
} from "@/api/modules/contas";
import { useDate } from "@/composables/useDate";
import { useInvalidacaoStore } from "@/stores/invalidacao";
import { useToastStore } from "@/stores/toast";

export function useExtratoConta(contaId: Ref<number>) {
  const { hojeCalendario } = useDate();
  const invalidacao = useInvalidacaoStore();
  const toast = useToastStore();

  const modo = ref<"mes" | "periodo">("mes");
  const hoje = hojeCalendario();
  const m = ref(hoje.slice(0, 7));
  const dataInicio = ref(`${m.value}-01`);
  const dataFim = ref(hoje);
  const status = ref<StatusExtrato>("todos");
  const tipo = ref<TipoLancamento | "">("");

  const dados = ref<ExtratoContaDto | null>(null);
  const carregando = ref(false);
  const erro = ref<ErroApi | null>(null);
  const exportandoFormato = ref<FormatoExportacaoExtrato | null>(null);

  const parametrosAtuais = computed<ParametrosExtratoConta>(() => {
    const base: ParametrosExtratoConta = {
      status: status.value,
      ...(tipo.value ? { tipo: tipo.value } : {}),
    };
    if (modo.value === "mes") {
      return { ...base, m: m.value };
    }
    return { ...base, dataInicio: dataInicio.value, dataFim: dataFim.value };
  });

  const periodoValido = computed(() => {
    if (modo.value === "mes") return /^\d{4}-\d{2}$/.test(m.value);
    return (
      /^\d{4}-\d{2}-\d{2}$/.test(dataInicio.value) &&
      /^\d{4}-\d{2}-\d{2}$/.test(dataFim.value) &&
      dataInicio.value <= dataFim.value
    );
  });

  let sequencia = 0;

  async function carregar() {
    const id = contaId.value;
    if (!Number.isInteger(id) || id <= 0 || !periodoValido.value) return;

    const minhaVez = ++sequencia;
    carregando.value = true;
    erro.value = null;
    try {
      const resposta = await contas.extrato(id, parametrosAtuais.value);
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

  async function exportar(formato: FormatoExportacaoExtrato) {
    const id = contaId.value;
    if (!Number.isInteger(id) || id <= 0 || !periodoValido.value) return;
    if (exportandoFormato.value !== null) return;

    exportandoFormato.value = formato;
    try {
      await contas.baixarExtrato(id, parametrosAtuais.value, formato);
      toast.mostrar(`Extrato ${formato.toUpperCase()} exportado.`, "sucesso");
    } catch (falha) {
      const erroApi = falha instanceof ErroApi ? falha : new ErroApi(0, null, true);
      toast.mostrar(erroApi.detail ?? "Não foi possível exportar o extrato.", "erro");
    } finally {
      exportandoFormato.value = null;
    }
  }

  function deslocarMes(delta: number) {
    const [ano, mes] = m.value.split("-").map(Number);
    if (!ano || !mes) return;
    const d = new Date(Date.UTC(ano, mes - 1 + delta, 1));
    const proximoAno = d.getUTCFullYear();
    if (proximoAno < 2000 || proximoAno > 2099) return;
    m.value = `${proximoAno}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  }

  function aplicarAtalhoDias(dias: number) {
    const fimStr = hojeCalendario();
    const fimDate = new Date(`${fimStr}T12:00:00Z`);
    const iniDate = new Date(fimDate.getTime() - dias * 86_400_000);
    dataInicio.value = iniDate.toISOString().slice(0, 10);
    dataFim.value = fimStr;
    modo.value = "periodo";
  }

  function aplicarAnoAtual() {
    const fimStr = hojeCalendario();
    dataInicio.value = `${fimStr.slice(0, 4)}-01-01`;
    dataFim.value = fimStr;
    modo.value = "periodo";
  }

  watch(
    [
      () => invalidacao.token,
      contaId,
      modo,
      m,
      dataInicio,
      dataFim,
      status,
      tipo,
    ],
    () => void carregar(),
    { immediate: true },
  );

  return {
    modo,
    m,
    dataInicio,
    dataFim,
    status,
    tipo,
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
  };
}
