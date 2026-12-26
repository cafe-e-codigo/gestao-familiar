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
import { createStore } from "./createStore";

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

export interface CalculadoraEstado {
  aberta: boolean;
  minimizada: boolean;
  posicao: { x: number; y: number } | null;
  historico: RegistroHistorico[];
  visor: string;
  acumulador: number | null;
  operador: Operador | null;
  limparNoProximoDigito: boolean;
  erro: string | null;
}

const salvo: Partial<EstadoPersistido> = typeof window !== "undefined" ? carregarPersistido() : {};

export const calculadoraStore = createStore<CalculadoraEstado>({
  aberta: Boolean(salvo.aberta),
  minimizada: Boolean(salvo.minimizada),
  posicao: salvo.posicao ?? null,
  historico: Array.isArray(salvo.historico) ? salvo.historico.slice(0, 5) : [],
  visor: "0",
  acumulador: null,
  operador: null,
  limparNoProximoDigito: false,
  erro: null,
});

function persistir() {
  if (typeof window === "undefined") return;
  try {
    const estado = calculadoraStore.getState();
    const payload: EstadoPersistido = {
      aberta: estado.aberta,
      minimizada: estado.minimizada,
      posicao: estado.posicao,
      historico: estado.historico.slice(0, 5),
    };
    window.sessionStorage.setItem(CHAVE_STORAGE, JSON.stringify(payload));
  } catch {
    // ignora erro de quota
  }
}

function valorNumericoAtual(): number {
  const n = Number(calculadoraStore.getState().visor);
  return Number.isFinite(n) ? n : 0;
}

function registrarHistorico(expressao: string, resultado: number) {
  calculadoraStore.setState((estado) => ({
    historico: [
      { expressao, resultado, formatado: formatarNumeroCompacto(resultado) },
      ...estado.historico,
    ].slice(0, 5),
  }));
  persistir();
}

export const calculadora = {
  valorNumericoAtual,
  definirPosicao(x: number, y: number) {
    calculadoraStore.setState({ posicao: { x: Math.round(x), y: Math.round(y) } });
    persistir();
  },
  abrir() {
    calculadoraStore.setState({ aberta: true, minimizada: false });
    persistir();
  },
  fechar() {
    calculadoraStore.setState({ aberta: false });
    persistir();
  },
  alternar() {
    if (calculadoraStore.getState().aberta) calculadora.fechar();
    else calculadora.abrir();
  },
  alternarMinimizada() {
    calculadoraStore.setState((estado) => ({ minimizada: !estado.minimizada }));
    persistir();
  },
  limparTudo() {
    calculadoraStore.setState({
      visor: "0",
      acumulador: null,
      operador: null,
      limparNoProximoDigito: false,
      erro: null,
    });
  },
  limparEntrada() {
    calculadoraStore.setState({ visor: "0", limparNoProximoDigito: false, erro: null });
  },
  digitarNumero(d: string) {
    if (!/^\d$/.test(d)) return;
    const estado = calculadoraStore.getState();
    if (estado.limparNoProximoDigito || estado.visor === "0") {
      calculadoraStore.setState({ visor: d, limparNoProximoDigito: false, erro: null });
      return;
    }
    if (estado.visor.replace(/[^0-9]/g, "").length >= 14) return;
    calculadoraStore.setState({ visor: `${estado.visor}${d}`, erro: null });
  },
  digitarVirgula() {
    const estado = calculadoraStore.getState();
    if (estado.limparNoProximoDigito) {
      calculadoraStore.setState({ visor: "0.", limparNoProximoDigito: false, erro: null });
      return;
    }
    if (!estado.visor.includes(".")) {
      calculadoraStore.setState({ visor: `${estado.visor}.`, erro: null });
    }
  },
  apagarUltimo() {
    const estado = calculadoraStore.getState();
    if (estado.erro) {
      calculadora.limparTudo();
      return;
    }
    if (estado.limparNoProximoDigito) {
      calculadoraStore.setState({ visor: "0", limparNoProximoDigito: false });
      return;
    }
    if (estado.visor.length <= 1 || (estado.visor.length === 2 && estado.visor.startsWith("-"))) {
      calculadoraStore.setState({ visor: "0" });
      return;
    }
    calculadoraStore.setState({ visor: estado.visor.slice(0, -1) });
  },
  trocarSinal() {
    const estado = calculadoraStore.getState();
    if (estado.erro || estado.visor === "0") return;
    calculadoraStore.setState({
      visor: estado.visor.startsWith("-") ? estado.visor.slice(1) : `-${estado.visor}`,
    });
  },
  escolherOperador(op: Operador) {
    if (calculadoraStore.getState().erro) calculadora.limparTudo();
    const estado = calculadoraStore.getState();
    const atual = valorNumericoAtual();
    if (estado.acumulador !== null && estado.operador !== null && !estado.limparNoProximoDigito) {
      const res = calcularOperacao(estado.acumulador, atual, estado.operador);
      if (res === null) {
        calculadoraStore.setState({
          erro: "Divisão por zero",
          acumulador: null,
          operador: null,
          limparNoProximoDigito: true,
        });
        return;
      }
      calculadoraStore.setState({
        acumulador: res,
        visor: String(res),
        operador: op,
        limparNoProximoDigito: true,
      });
      return;
    }
    calculadoraStore.setState({ acumulador: atual, operador: op, limparNoProximoDigito: true });
  },
  aplicarPorcento() {
    const estado = calculadoraStore.getState();
    if (estado.erro) return;
    const atual = valorNumericoAtual();
    const res = aplicarPorcentagem(estado.acumulador, atual, estado.operador);
    calculadoraStore.setState({ visor: String(res), limparNoProximoDigito: false });
  },
  igual() {
    const estado = calculadoraStore.getState();
    if (estado.erro || estado.acumulador === null || estado.operador === null) return;
    const a = estado.acumulador;
    const b = valorNumericoAtual();
    const op = estado.operador;
    const res = calcularOperacao(a, b, op);
    if (res === null) {
      calculadoraStore.setState({
        erro: "Divisão por zero",
        acumulador: null,
        operador: null,
        limparNoProximoDigito: true,
      });
      return;
    }
    registrarHistorico(
      `${formatarNumeroCompacto(a)} ${simboloOperador(op)} ${formatarNumeroCompacto(b)}`,
      res,
    );
    calculadoraStore.setState({
      visor: String(arredondarPreciso(res)),
      acumulador: null,
      operador: null,
      limparNoProximoDigito: true,
    });
  },
  usarResultado(valor: number) {
    calculadoraStore.setState({
      erro: null,
      visor: String(arredondarPreciso(valor)),
      limparNoProximoDigito: false,
    });
  },
};

export function useCalculadoraStore() {
  const estado = calculadoraStore.useStore();
  const visorFormatado = estado.erro ? estado.erro : formatarVisorBr(estado.visor);
  const expressaoAtiva =
    estado.acumulador !== null && estado.operador !== null
      ? `${formatarNumeroCompacto(estado.acumulador)} ${simboloOperador(estado.operador)}`
      : "";
  return { ...estado, visorFormatado, expressaoAtiva, ...calculadora };
}
