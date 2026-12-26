import type {
  AcaoPropostaHitl,
  ModoValorParcelado,
  RepeticaoLancamento,
  TipoLancamento,
} from "orcamento-familiar-contracts";

export interface RascunhoCriarLancamento {
  acao: "criar_lancamento";
  tipo: TipoLancamento;
  descricao: string;
  valorCents: number | null;
  data: string;
  dataVencimento: string;
  contaId: number | null;
  categoriaId: number | null;
  contaDestinoId: number | null;
  jaPago: boolean;
  repeticao: RepeticaoLancamento;
  quantidadeRepeticoes: number | null;
  modoValorParcelado: ModoValorParcelado;
}

export interface RascunhoPagarLancamento {
  acao: "pagar_lancamento";
  lancamentoId: number | null;
  pagoEm: string;
}

export interface RascunhoPagarFatura {
  acao: "pagar_fatura";
  cartaoId: number | null;
  competencia: string;
  contaPagamentoId: number | null;
}

export type RascunhoHitl =
  | RascunhoCriarLancamento
  | RascunhoPagarLancamento
  | RascunhoPagarFatura;

export interface ResultadoValidacaoHitl {
  payload: Record<string, unknown> | null;
  erros: Record<string, string>;
}

const RE_DATA = /^\d{4}-\d{2}-\d{2}$/;
const RE_COMPETENCIA = /^(20\d{2})-(0[1-9]|1[0-2])$/;
const TIPOS_LANCAMENTO: TipoLancamento[] = ["entrada", "saida", "transferencia"];
const REPETICOES: RepeticaoLancamento[] = ["unico", "recorrente", "parcelado"];

export function ehDataValida(valor: string): boolean {
  if (!RE_DATA.test(valor)) return false;
  const [ano, mes, dia] = valor.split("-").map(Number);
  if (ano === undefined || mes === undefined || dia === undefined) return false;
  const data = new Date(Date.UTC(ano, mes - 1, dia));
  return (
    data.getUTCFullYear() === ano &&
    data.getUTCMonth() === mes - 1 &&
    data.getUTCDate() === dia
  );
}

export function ehCompetenciaValidaHitl(valor: string): boolean {
  return RE_COMPETENCIA.test(valor);
}

function lerTexto(valor: unknown): string {
  if (typeof valor === "string") return valor;
  if (typeof valor === "number" && Number.isFinite(valor)) return String(valor);
  return "";
}

function lerInteiro(valor: unknown): number | null {
  if (typeof valor === "number" && Number.isInteger(valor)) return valor;
  if (typeof valor === "string" && /^-?\d+$/.test(valor.trim())) {
    const numero = Number(valor.trim());
    return Number.isInteger(numero) ? numero : null;
  }
  return null;
}

function lerPositivo(valor: unknown): number | null {
  const numero = lerInteiro(valor);
  return numero !== null && numero > 0 ? numero : null;
}

function lerBooleano(valor: unknown): boolean {
  return valor === true;
}

export function criarRascunhoHitl(
  acao: AcaoPropostaHitl,
  snapshot: Record<string, unknown>,
  hoje: string,
): RascunhoHitl {
  if (acao === "criar_lancamento") {
    const tipo = TIPOS_LANCAMENTO.includes(snapshot.tipo as TipoLancamento)
      ? (snapshot.tipo as TipoLancamento)
      : "saida";
    const repeticao = REPETICOES.includes(snapshot.repeticao as RepeticaoLancamento)
      ? (snapshot.repeticao as RepeticaoLancamento)
      : "unico";
    const modo = snapshot.modoValorParcelado === "parcela" ? "parcela" : "total";
    const dataVencimento = lerTexto(snapshot.dataVencimento) || lerTexto(snapshot.data);
    return {
      acao: "criar_lancamento",
      tipo,
      descricao: lerTexto(snapshot.descricao),
      valorCents: lerInteiro(snapshot.valorCents),
      data: hoje,
      dataVencimento,
      contaId: lerPositivo(snapshot.contaId),
      categoriaId: lerPositivo(snapshot.categoriaId),
      contaDestinoId: lerPositivo(snapshot.contaDestinoId),
      jaPago: lerBooleano(snapshot.jaPago),
      repeticao,
      quantidadeRepeticoes: lerInteiro(snapshot.quantidadeRepeticoes),
      modoValorParcelado: modo,
    };
  }

  if (acao === "pagar_lancamento") {
    return {
      acao: "pagar_lancamento",
      lancamentoId: lerPositivo(snapshot.lancamentoId),
      pagoEm: lerTexto(snapshot.pagoEm),
    };
  }

  return {
    acao: "pagar_fatura",
    cartaoId: lerPositivo(snapshot.cartaoId),
    competencia: lerTexto(snapshot.competencia),
    contaPagamentoId: lerPositivo(snapshot.contaPagamentoId),
  };
}

function validarCriarLancamento(
  rascunho: RascunhoCriarLancamento,
  hoje?: string,
): ResultadoValidacaoHitl {
  const erros: Record<string, string> = {};
  const descricao = rascunho.descricao.trim();
  const dataLancamento = hoje ?? rascunho.data;

  if (!descricao) erros.descricao = "Informe uma descrição.";
  else if (descricao.length > 120) erros.descricao = "Máximo de 120 caracteres.";

  if (rascunho.valorCents === null || !Number.isInteger(rascunho.valorCents)) {
    erros.valorCents = "Informe um valor em centavos.";
  } else if (rascunho.valorCents <= 0) {
    erros.valorCents = "O valor deve ser maior que zero.";
  }

  const dataVencimento = rascunho.dataVencimento;
  if (!ehDataValida(dataVencimento)) {
    erros.dataVencimento = "Informe uma data de vencimento válida (AAAA-MM-DD).";
  } else if (dataVencimento === dataLancamento) {
    erros.dataVencimento =
      "A data de vencimento deve ser diferente da data de lançamento (hoje).";
  }

  if (rascunho.contaId === null) erros.contaId = "Selecione a conta.";
  if (rascunho.categoriaId === null) erros.categoriaId = "Selecione a categoria.";

  if (rascunho.tipo === "transferencia") {
    if (rascunho.contaDestinoId === null) {
      erros.contaDestinoId = "Selecione a conta de destino.";
    } else if (rascunho.contaDestinoId === rascunho.contaId) {
      erros.contaDestinoId = "A conta de destino deve ser diferente da conta de origem.";
    }
    if (rascunho.repeticao === "parcelado") {
      erros.repeticao = "Transferência não pode ser parcelada.";
    }
  }

  if (rascunho.repeticao !== "unico") {
    const qtd = rascunho.quantidadeRepeticoes;
    if (qtd === null || !Number.isInteger(qtd) || qtd < 2 || qtd > 120) {
      erros.quantidadeRepeticoes = "Informe uma quantidade entre 2 e 120.";
    } else if (
      rascunho.repeticao === "parcelado" &&
      rascunho.modoValorParcelado === "total" &&
      rascunho.valorCents !== null &&
      rascunho.valorCents > 0 &&
      rascunho.valorCents < qtd
    ) {
      erros.valorCents = "O valor total deve ser de pelo menos 1 centavo por parcela.";
    }
  }

  if (Object.keys(erros).length > 0) return { payload: null, erros };

  const payload: Record<string, unknown> = {
    tipo: rascunho.tipo,
    descricao,
    valorCents: rascunho.valorCents,
    data: dataLancamento,
    dataVencimento,
    contaId: rascunho.contaId,
    categoriaId: rascunho.categoriaId,
    contaDestinoId: rascunho.tipo === "transferencia" ? rascunho.contaDestinoId : null,
    repeticao: rascunho.repeticao,
  };

  if (rascunho.jaPago) payload.jaPago = true;

  if (rascunho.repeticao !== "unico") {
    payload.quantidadeRepeticoes = rascunho.quantidadeRepeticoes;
  }
  if (rascunho.repeticao === "parcelado") {
    payload.modoValorParcelado = rascunho.modoValorParcelado;
  }

  return { payload, erros: {} };
}

function validarPagarLancamento(rascunho: RascunhoPagarLancamento): ResultadoValidacaoHitl {
  const erros: Record<string, string> = {};
  if (rascunho.lancamentoId === null) {
    erros.lancamentoId = "Informe o ID do lançamento.";
  }
  if (rascunho.pagoEm && !ehDataValida(rascunho.pagoEm)) {
    erros.pagoEm = "Informe uma data válida (AAAA-MM-DD).";
  }
  if (Object.keys(erros).length > 0) return { payload: null, erros };

  const payload: Record<string, unknown> = { lancamentoId: rascunho.lancamentoId };
  if (rascunho.pagoEm) payload.pagoEm = rascunho.pagoEm;
  return { payload, erros: {} };
}

function validarPagarFatura(rascunho: RascunhoPagarFatura): ResultadoValidacaoHitl {
  const erros: Record<string, string> = {};
  if (rascunho.cartaoId === null) erros.cartaoId = "Selecione o cartão.";
  if (!ehCompetenciaValidaHitl(rascunho.competencia)) {
    erros.competencia = "Informe a competência no formato AAAA-MM.";
  }
  if (Object.keys(erros).length > 0) return { payload: null, erros };

  const payload: Record<string, unknown> = {
    cartaoId: rascunho.cartaoId,
    competencia: rascunho.competencia,
  };
  if (rascunho.contaPagamentoId !== null) {
    payload.contaPagamentoId = rascunho.contaPagamentoId;
  }
  return { payload, erros: {} };
}

/** Valida o rascunho e devolve o payload exatamente no formato das tools do backend. */
export function validarRascunhoHitl(
  rascunho: RascunhoHitl,
  hoje?: string,
): ResultadoValidacaoHitl {
  switch (rascunho.acao) {
    case "criar_lancamento":
      return validarCriarLancamento(rascunho, hoje);
    case "pagar_lancamento":
      return validarPagarLancamento(rascunho);
    case "pagar_fatura":
      return validarPagarFatura(rascunho);
  }
}
