/**
 * Circuit Breaker para chamadas ao provedor de IA externo.
 * Abre após falhas consecutivas e lança ServicoIndisponivelError (503).
 * Permanece 100% desacoplado de /healthz/ready.
 */
import { ServicoIndisponivelError } from "../../application/index.js";

export type EstadoCircuitBreaker = "fechado" | "aberto" | "meio-aberto";

export interface OpcoesCircuitBreaker {
  readonly limiteFalhas?: number;
  readonly tempoAbertoMs?: number;
  readonly agoraMs?: () => number;
}

export class CircuitBreaker {
  private estado: EstadoCircuitBreaker = "fechado";
  private falhasConsecutivas = 0;
  private abertoAteMs = 0;
  private readonly limiteFalhas: number;
  private readonly tempoAbertoMs: number;
  private readonly agoraMs: () => number;

  constructor(opcoes: OpcoesCircuitBreaker = {}) {
    this.limiteFalhas = opcoes.limiteFalhas ?? 3;
    this.tempoAbertoMs = opcoes.tempoAbertoMs ?? 30_000;
    this.agoraMs = opcoes.agoraMs ?? (() => Date.now());
  }

  getEstado(): EstadoCircuitBreaker {
    if (this.estado === "aberto" && this.agoraMs() >= this.abertoAteMs) {
      return "meio-aberto";
    }
    return this.estado;
  }

  antesDeExecutar(): void {
    const atual = this.getEstado();
    if (atual === "aberto") {
      throw new ServicoIndisponivelError(
        "Assistente de IA temporariamente indisponível. Tente novamente em instantes.",
        "ia-indisponivel",
      );
    }
    if (atual === "meio-aberto") {
      this.estado = "meio-aberto";
    }
  }

  registrarSucesso(): void {
    this.estado = "fechado";
    this.falhasConsecutivas = 0;
    this.abertoAteMs = 0;
  }

  registrarFalha(): void {
    this.falhasConsecutivas += 1;
    if (this.estado === "meio-aberto" || this.falhasConsecutivas >= this.limiteFalhas) {
      this.estado = "aberto";
      this.abertoAteMs = this.agoraMs() + this.tempoAbertoMs;
    }
  }
}
