/**
 * Value objects — TS puro, zero imports (SPEC-TECH I §3.2, R1).
 * Dinheiro em centavos inteiros (§5.1 — float/decimal recusados); data como dia
 * de calendário pt-BR `YYYY-MM-DD` sem fuso (§5.2); competência `YYYY-MM`.
 */
import { RegraDeNegocioError } from "./erros";

/** Centavos inteiros (moeda BRL fixa). */
export class Dinheiro {
  private constructor(readonly centavos: number) {}

  static de(centavos: number): Dinheiro {
    if (!Number.isInteger(centavos)) {
      throw new RegraDeNegocioError("Dinheiro deve ser inteiro em centavos");
    }
    return new Dinheiro(centavos);
  }

  static zero(): Dinheiro {
    return new Dinheiro(0);
  }

  mais(outro: Dinheiro): Dinheiro {
    return new Dinheiro(this.centavos + outro.centavos);
  }

  menos(outro: Dinheiro): Dinheiro {
    return new Dinheiro(this.centavos - outro.centavos);
  }

  ePositivo(): boolean {
    return this.centavos > 0;
  }
}

const REGEX_DATA = /^\d{4}-\d{2}-\d{2}$/;

/** Dia de calendário `YYYY-MM-DD` (sem fuso — nunca derivado de `new Date()` aqui). */
export class Data {
  private constructor(readonly texto: string) {}

  static de(texto: string): Data {
    if (!REGEX_DATA.test(texto)) {
      throw new RegraDeNegocioError("data no formato AAAA-MM-DD");
    }
    const [ano, mes, dia] = texto.split("-").map(Number);
    const reconstituida = new Date(Date.UTC(ano, mes - 1, dia));
    if (
      reconstituida.getUTCFullYear() !== ano ||
      reconstituida.getUTCMonth() !== mes - 1 ||
      reconstituida.getUTCDate() !== dia
    ) {
      throw new RegraDeNegocioError("data de calendário inválida");
    }
    return new Data(texto);
  }

  /** Competência deste dia (`YYYY-MM`). */
  competencia(): Competencia {
    return Competencia.de(this.texto.slice(0, 7));
  }

  /** Menor que outra (comparação lexicográfica é segura em `YYYY-MM-DD`). */
  menorQue(outra: Data): boolean {
    return this.texto < outra.texto;
  }

  toString(): string {
    return this.texto;
  }
}

const REGEX_COMPETENCIA = /^(20\d{2})-(0[1-9]|1[0-2])$/;

/** Mês de competência `YYYY-MM` (regex estrita do Spidey — §5.5). */
export class Competencia {
  private constructor(readonly texto: string) {}

  static de(texto: string): Competencia {
    if (!REGEX_COMPETENCIA.test(texto)) {
      throw new RegraDeNegocioError("competência no formato AAAA-MM");
    }
    return new Competencia(texto);
  }

  /** Primeiro dia do mês (`YYYY-MM-01`) — base das queries canônicas (§3.2). */
  inicio(): Data {
    return Data.de(`${this.texto}-01`);
  }

  /** Último dia do mês — comparação textual `data <= :fim_mes` (sem `strftime`, §3.2-b). */
  fim(): Data {
    const [ano, mes] = this.texto.split("-").map(Number);
    const ultimoDia = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
    return Data.de(`${this.texto}-${String(ultimoDia).padStart(2, "0")}`);
  }

  toString(): string {
    return this.texto;
  }
}
