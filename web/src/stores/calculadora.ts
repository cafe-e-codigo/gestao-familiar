import { computed, ref } from "vue";
import { defineStore } from "pinia";
import {
  aplicarPorcentagem,
  arredondarPreciso,
  calcularOperacao,
  formatarNumeroCompacto,
  formatarVisorBr,
  simboloOperador,
  type Operador,
  type RegistroHistorico,
} from "@/composables/useCalculadoraMotor";

const CHAVE_STORAGE = "orcamento:calc:v1";

interface EstadoPersistido {
  aberta: boolean;
  minimizada: boolean;
  posicao: { x: number; y: number } | null;
  historico: RegistroHistorico[];
}

function carregarPersistido(): Partial<EstadoPersistido> {
  try {
    const bruto = window.sessionStorage.getItem(CHAVE_STORAGE);
    if (!bruto) return {};
    return JSON.parse(bruto) as Partial<EstadoPersistido>;
  } catch {
    return {};
  }
}

export const useCalculadoraStore = defineStore("calculadora", () => {
  const salvo = typeof window !== "undefined" ? carregarPersistido() : {};

  const aberta = ref(Boolean(salvo.aberta));
  const minimizada = ref(Boolean(salvo.minimizada));
  const posicao = ref<{ x: number; y: number } | null>(salvo.posicao ?? null);
  const historico = ref<RegistroHistorico[]>(Array.isArray(salvo.historico) ? salvo.historico.slice(0, 5) : []);

  const visor = ref("0");
  const acumulador = ref<number | null>(null);
  const operador = ref<Operador | null>(null);
  const limparNoProximoDigito = ref(false);
  const erro = ref<string | null>(null);

  function persistir() {
    if (typeof window === "undefined") return;
    try {
      const payload: EstadoPersistido = {
        aberta: aberta.value,
        minimizada: minimizada.value,
        posicao: posicao.value,
        historico: historico.value.slice(0, 5),
      };
      window.sessionStorage.setItem(CHAVE_STORAGE, JSON.stringify(payload));
    } catch {
      // ignora erro de quota
    }
  }

  const visorFormatado = computed(() => (erro.value ? erro.value : formatarVisorBr(visor.value)));
  const expressaoAtiva = computed(() => {
    if (acumulador.value === null || operador.value === null) return "";
    return `${formatarNumeroCompacto(acumulador.value)} ${simboloOperador(operador.value)}`;
  });

  function valorNumericoAtual(): number {
    const n = Number(visor.value);
    return Number.isFinite(n) ? n : 0;
  }

  function definirPosicao(x: number, y: number) {
    posicao.value = { x: Math.round(x), y: Math.round(y) };
    persistir();
  }

  function abrir() {
    aberta.value = true;
    minimizada.value = false;
    persistir();
  }

  function fechar() {
    aberta.value = false;
    persistir();
  }

  function alternar() {
    if (aberta.value) {
      fechar();
    } else {
      abrir();
    }
  }

  function alternarMinimizada() {
    minimizada.value = !minimizada.value;
    persistir();
  }

  function limparTudo() {
    visor.value = "0";
    acumulador.value = null;
    operador.value = null;
    limparNoProximoDigito.value = false;
    erro.value = null;
  }

  function limparEntrada() {
    visor.value = "0";
    limparNoProximoDigito.value = false;
    erro.value = null;
  }

  function digitarNumero(d: string) {
    if (!/^\d$/.test(d)) return;
    erro.value = null;
    if (limparNoProximoDigito.value || visor.value === "0") {
      visor.value = d;
      limparNoProximoDigito.value = false;
      return;
    }
    if (visor.value.replace(/[^0-9]/g, "").length >= 14) return;
    visor.value = `${visor.value}${d}`;
  }

  function digitarVirgula() {
    erro.value = null;
    if (limparNoProximoDigito.value) {
      visor.value = "0.";
      limparNoProximoDigito.value = false;
      return;
    }
    if (!visor.value.includes(".")) {
      visor.value = `${visor.value}.`;
    }
  }

  function apagarUltimo() {
    if (erro.value) {
      limparTudo();
      return;
    }
    if (limparNoProximoDigito.value) {
      visor.value = "0";
      limparNoProximoDigito.value = false;
      return;
    }
    if (visor.value.length <= 1 || (visor.value.length === 2 && visor.value.startsWith("-"))) {
      visor.value = "0";
      return;
    }
    visor.value = visor.value.slice(0, -1);
  }

  function trocarSinal() {
    if (erro.value || visor.value === "0") return;
    visor.value = visor.value.startsWith("-") ? visor.value.slice(1) : `-${visor.value}`;
  }

  function registrarHistorico(expressao: string, resultado: number) {
    historico.value = [
      {
        expressao,
        resultado,
        formatado: formatarNumeroCompacto(resultado),
      },
      ...historico.value,
    ].slice(0, 5);
    persistir();
  }

  function escolherOperador(op: Operador) {
    if (erro.value) {
      limparTudo();
    }
    const atual = valorNumericoAtual();
    if (acumulador.value !== null && operador.value !== null && !limparNoProximoDigito.value) {
      const res = calcularOperacao(acumulador.value, atual, operador.value);
      if (res === null) {
        erro.value = "Divisão por zero";
        acumulador.value = null;
        operador.value = null;
        limparNoProximoDigito.value = true;
        return;
      }
      acumulador.value = res;
      visor.value = String(res);
    } else {
      acumulador.value = atual;
    }
    operador.value = op;
    limparNoProximoDigito.value = true;
  }

  function aplicarPorcento() {
    if (erro.value) return;
    const atual = valorNumericoAtual();
    const res = aplicarPorcentagem(acumulador.value, atual, operador.value);
    visor.value = String(res);
    limparNoProximoDigito.value = false;
  }

  function igual() {
    if (erro.value || acumulador.value === null || operador.value === null) return;
    const a = acumulador.value;
    const b = valorNumericoAtual();
    const op = operador.value;
    const res = calcularOperacao(a, b, op);
    if (res === null) {
      erro.value = "Divisão por zero";
      acumulador.value = null;
      operador.value = null;
      limparNoProximoDigito.value = true;
      return;
    }
    registrarHistorico(`${formatarNumeroCompacto(a)} ${simboloOperador(op)} ${formatarNumeroCompacto(b)}`, res);
    visor.value = String(arredondarPreciso(res));
    acumulador.value = null;
    operador.value = null;
    limparNoProximoDigito.value = true;
  }

  function usarResultado(valor: number) {
    erro.value = null;
    visor.value = String(arredondarPreciso(valor));
    limparNoProximoDigito.value = false;
  }

  return {
    aberta,
    minimizada,
    posicao,
    historico,
    visor,
    visorFormatado,
    expressaoAtiva,
    erro,
    valorNumericoAtual,
    definirPosicao,
    abrir,
    fechar,
    alternar,
    alternarMinimizada,
    limparTudo,
    limparEntrada,
    digitarNumero,
    digitarVirgula,
    apagarUltimo,
    trocarSinal,
    escolherOperador,
    aplicarPorcento,
    igual,
    usarResultado,
  };
});
