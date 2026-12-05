/**
 * Motor puro da calculadora financeira (precisão decimal, formatação pt-BR e porcentagem).
 */

export type Operador = "+" | "-" | "*" | "/";

export interface RegistroHistorico {
  expressao: string;
  resultado: number;
  formatado: string;
}

export function arredondarPreciso(n: number): number {
  if (!Number.isFinite(n)) return 0;
  const limpo = Number(n.toFixed(10));
  return Object.is(limpo, -0) ? 0 : limpo;
}

export function simboloOperador(op: Operador): string {
  switch (op) {
    case "+":
      return "+";
    case "-":
      return "−";
    case "*":
      return "×";
    case "/":
      return "÷";
  }
}

export function formatarVisorBr(valor: string): string {
  if (!valor) return "0";
  const negativo = valor.startsWith("-");
  const semSinal = negativo ? valor.slice(1) : valor;
  const [inteiroBruto = "0", decimal] = semSinal.split(".");
  const inteiroNum = Number(inteiroBruto || "0");
  const inteiroFormatado = Number.isFinite(inteiroNum)
    ? new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 }).format(inteiroNum)
    : inteiroBruto;
  const prefixo = negativo && inteiroBruto !== "0" ? "-" : negativo && decimal !== undefined ? "-" : "";
  if (decimal !== undefined) {
    return `${prefixo}${inteiroFormatado},${decimal}`;
  }
  return `${prefixo}${inteiroFormatado}`;
}

export function formatarNumeroCompacto(n: number): string {
  return new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 6,
  }).format(arredondarPreciso(n));
}

export function formatarMoedaCopia(n: number): string {
  return new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(arredondarPreciso(n));
}

export function calcularOperacao(a: number, b: number, op: Operador): number | null {
  switch (op) {
    case "+":
      return arredondarPreciso(a + b);
    case "-":
      return arredondarPreciso(a - b);
    case "*":
      return arredondarPreciso(a * b);
    case "/":
      if (b === 0) return null;
      return arredondarPreciso(a / b);
  }
}

export function aplicarPorcentagem(
  acumulador: number | null,
  atual: number,
  op: Operador | null,
): number {
  if (acumulador !== null && (op === "+" || op === "-")) {
    return arredondarPreciso((acumulador * atual) / 100);
  }
  return arredondarPreciso(atual / 100);
}
