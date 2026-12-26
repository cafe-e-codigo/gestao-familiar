/**
 * Entidades e invariantes — TS puro (R1). A escrita de estado vive no caso de
 * uso; a entidade garante as regras R1/R2/R3 da SPEC-PROD onde quer que nasça.
 *
 * - R2: valor > 0, conta e categoria obrigatórias, data obrigatória,
 *   transferência em linha única (DDL CHECK espelhado aqui).
 * - R2-amend: lançamento pago não é editável/excluível (estado encapsulado).
 * - R3: saldo NUNCA é campo de entidade — consulta derivada no adaptador.
 */
import {
  ConflitoDeEstadoError,
  LancamentoJaPagoError,
  RegraDeNegocioError,
} from "./erros.js";
import { Competencia, Data, Dinheiro } from "./vos.js";

export type TipoConta = "corrente" | "poupanca" | "cartao" | "dinheiro";
export type BandeiraCartao = string;
export type TipoLancamento = "entrada" | "saida" | "transferencia";
export type StatusLancamento = "pago" | "pendente";

/** Nome único gravado no primeiro-acesso (SPEC-PROD R8 × SPEC-UI §2.5 × DDL 0001). */
export const NOME_USUARIO_PADRAO = "Usuário";

/** As 8 categorias do referencial (Home.tsx:170) — INC-7, ordem fixa. */
export const CATEGORIAS_PADRAO = [
  "Outros",
  "Renda",
  "Renda extra",
  "Alimentação",
  "Moradia",
  "Transporte",
  "Assinaturas",
  "Saúde",
] as const;

export class Usuario {
  private constructor(
    readonly id: number,
    readonly nome: string,
    readonly senhaHash: string,
    readonly criadoEm: string,
    readonly atualizadoEm: string,
  ) {}

  static criar(nome: string, senhaHash: string, agoraIso: string): Usuario {
    const nomeLimpo = nome.trim();
    if (nomeLimpo.length === 0) {
      throw new RegraDeNegocioError("nome de usuário obrigatório");
    }
    if (senhaHash.length === 0) {
      throw new RegraDeNegocioError("hash de senha obrigatório");
    }
    return new Usuario(0, nomeLimpo, senhaHash, agoraIso, agoraIso);
  }

  /** Materializa a linha do banco (validações mínimas — o banco já garantiu). */
  static restaurar(
    id: number,
    nome: string,
    senhaHash: string,
    criadoEm: string,
    atualizadoEm: string,
  ): Usuario {
    return new Usuario(id, nome, senhaHash, criadoEm, atualizadoEm);
  }
}

export class Conta {
  private constructor(
    readonly id: number,
    readonly usuarioId: number,
    readonly nome: string,
    readonly tipo: TipoConta,
    readonly saldoInicial: Dinheiro,
    readonly principal: boolean,
    readonly criadoEm: string,
    readonly atualizadoEm: string,
  ) {}

  static criar(
    dados: {
      usuarioId: number;
      nome: string;
      tipo: TipoConta;
      saldoInicialCents: number;
      principal?: boolean;
    },
    agoraIso: string,
  ): Conta {
    const conta = Conta.restaurar(
      0,
      dados.usuarioId,
      dados.nome,
      dados.tipo,
      Dinheiro.de(dados.saldoInicialCents),
      agoraIso,
      agoraIso,
      dados.principal ?? false,
    );
    return conta;
  }

  static restaurar(
    id: number,
    usuarioId: number,
    nome: string,
    tipo: TipoConta,
    saldoInicial: Dinheiro,
    criadoEm: string,
    atualizadoEm: string,
    principal = false,
  ): Conta {
    if (nome.trim().length === 0) {
      throw new RegraDeNegocioError("nome da conta obrigatório");
    }
    return new Conta(
      id,
      usuarioId,
      nome.trim(),
      tipo,
      saldoInicial,
      principal,
      criadoEm,
      atualizadoEm,
    );
  }

  /** PUT completo — devolve instância nova (entidades são imutáveis). */
  editar(
    dados: { nome: string; tipo: TipoConta; saldoInicialCents: number; principal?: boolean },
    agoraIso: string,
  ): Conta {
    return Conta.restaurar(
      this.id,
      this.usuarioId,
      dados.nome,
      dados.tipo,
      Dinheiro.de(dados.saldoInicialCents),
      this.criadoEm,
      agoraIso,
      dados.principal ?? this.principal,
    );
  }
}

export class Categoria {
  private constructor(
    readonly id: number,
    readonly usuarioId: number,
    readonly nome: string,
    readonly padrao: boolean,
    readonly criadoEm: string,
    readonly atualizadoEm: string,
  ) {}

  static criar(
    dados: { usuarioId: number; nome: string; padrao?: boolean },
    agoraIso: string,
  ): Categoria {
    return Categoria.restaurar(
      0,
      dados.usuarioId,
      dados.nome,
      dados.padrao ?? false,
      agoraIso,
      agoraIso,
    );
  }

  static restaurar(
    id: number,
    usuarioId: number,
    nome: string,
    padrao: boolean,
    criadoEm: string,
    atualizadoEm: string,
  ): Categoria {
    if (nome.trim().length === 0) {
      throw new RegraDeNegocioError("nome da categoria obrigatório");
    }
    return new Categoria(id, usuarioId, nome.trim(), padrao, criadoEm, atualizadoEm);
  }

  editar(nome: string, agoraIso: string): Categoria {
    return Categoria.restaurar(
      this.id,
      this.usuarioId,
      nome,
      this.padrao,
      this.criadoEm,
      agoraIso,
    );
  }
}

export interface DadosLancamento {
  usuarioId: number;
  contaId: number;
  categoriaId: number;
  contaDestinoId: number | null;
  tipo: TipoLancamento;
  descricao: string;
  valorCents: number;
  data: string;
  dataVencimento?: string | null;
  recorrente?: boolean;
  parcelaAtual?: number | null;
  parcelaTotal?: number | null;
  serieId?: string | null;
}

export class Lancamento {
  private constructor(
    readonly id: number,
    readonly usuarioId: number,
    readonly contaId: number,
    readonly categoriaId: number,
    readonly contaDestinoId: number | null,
    readonly tipo: TipoLancamento,
    readonly descricao: string,
    readonly valor: Dinheiro,
    readonly data: Data,
    readonly dataVencimento: Data,
    readonly pagoEm: string | null,
    readonly fonte: string,
    readonly chaveDedup: string | null,
    readonly criadoEm: string,
    readonly atualizadoEm: string,
    readonly recorrente: boolean,
    readonly parcelaAtual: number | null,
    readonly parcelaTotal: number | null,
    readonly serieId: string | null,
  ) {}

  static criar(dados: DadosLancamento, agoraIso: string): Lancamento {
    Lancamento.validar(dados);
    const data = Data.de(dados.data);
    const dataVencimento = dados.dataVencimento ? Data.de(dados.dataVencimento) : data;
    return new Lancamento(
      0,
      dados.usuarioId,
      dados.contaId,
      dados.categoriaId,
      dados.tipo === "transferencia" ? dados.contaDestinoId : null,
      dados.tipo,
      dados.descricao.trim(),
      Dinheiro.de(dados.valorCents),
      data,
      dataVencimento,
      null,
      "manual",
      null,
      agoraIso,
      agoraIso,
      dados.recorrente ?? false,
      dados.parcelaAtual ?? null,
      dados.parcelaTotal ?? null,
      dados.serieId ?? null,
    );
  }

  static restaurar(
    id: number,
    dados: DadosLancamento & { contaDestinoId: number | null },
    campos: {
      pagoEm: string | null;
      fonte: string;
      chaveDedup: string | null;
      criadoEm: string;
      atualizadoEm: string;
      recorrente?: boolean;
      parcelaAtual?: number | null;
      parcelaTotal?: number | null;
      serieId?: string | null;
    },
  ): Lancamento {
    Lancamento.validar(dados);
    const data = Data.de(dados.data);
    const dataVencimento = dados.dataVencimento ? Data.de(dados.dataVencimento) : data;
    return new Lancamento(
      id,
      dados.usuarioId,
      dados.contaId,
      dados.categoriaId,
      dados.contaDestinoId,
      dados.tipo,
      dados.descricao.trim(),
      Dinheiro.de(dados.valorCents),
      data,
      dataVencimento,
      campos.pagoEm,
      campos.fonte,
      campos.chaveDedup,
      campos.criadoEm,
      campos.atualizadoEm,
      campos.recorrente ?? dados.recorrente ?? false,
      campos.parcelaAtual ?? dados.parcelaAtual ?? null,
      campos.parcelaTotal ?? dados.parcelaTotal ?? null,
      campos.serieId ?? dados.serieId ?? null,
    );
  }

  /** R2 + CHECK da DDL (III §2.2): transferência é linha única com destino ≠ origem. */
  private static validar(dados: DadosLancamento): void {
    if (dados.valorCents <= 0) {
      throw new RegraDeNegocioError("valor deve ser maior que zero");
    }
    if (dados.descricao.trim().length === 0) {
      throw new RegraDeNegocioError("descrição obrigatória");
    }
    if (dados.contaId <= 0 || dados.categoriaId <= 0) {
      throw new RegraDeNegocioError("conta e categoria são obrigatórias");
    }
    if (dados.tipo === "transferencia") {
      if (dados.contaDestinoId == null) {
        throw new RegraDeNegocioError("transferência exige conta de destino");
      }
      if (dados.contaDestinoId === dados.contaId) {
        throw new RegraDeNegocioError("conta de destino deve ser diferente da origem");
      }
    } else if (dados.contaDestinoId != null) {
      throw new RegraDeNegocioError("conta de destino só existe em transferência");
    }
  }

  get status(): StatusLancamento {
    return this.pagoEm === null ? "pendente" : "pago";
  }

  get estaPago(): boolean {
    return this.pagoEm !== null;
  }

  /**
   * Transição pendente → pago (comando, §8).
   * `pagoEmDia` opcional (`YYYY-MM-DD`) fixa a data efetiva ao meio-dia UTC,
   * seguro para leitura em `America/Sao_Paulo` sem deslocar o dia de calendário.
   */
  pagar(agoraIso: string, pagoEmDia?: string): Lancamento {
    if (this.estaPago) {
      throw new LancamentoJaPagoError("Lançamento já está pago");
    }
    const pagoEm =
      pagoEmDia === undefined
        ? agoraIso
        : `${Data.de(pagoEmDia).toString()}T12:00:00.000Z`;
    return this.com({ pagoEm, atualizadoEm: agoraIso });
  }

  /** Transição pago → pendente (pré-requisito de editar pago, §8). */
  desfazerPagamento(agoraIso: string): Lancamento {
    if (!this.estaPago) {
      throw new ConflitoDeEstadoError("Lançamento não está pago");
    }
    return this.com({ pagoEm: null, atualizadoEm: agoraIso });
  }

  /** R2-amend: pago não edita — desfaça o pagamento primeiro (409 lancamento-pago). */
  editar(novos: DadosLancamento, agoraIso: string): Lancamento {
    if (this.estaPago) {
      throw new LancamentoJaPagoError();
    }
    Lancamento.validar({ ...novos, usuarioId: this.usuarioId });
    const data = Data.de(novos.data);
    const dataVencimento = novos.dataVencimento ? Data.de(novos.dataVencimento) : data;
    return new Lancamento(
      this.id,
      this.usuarioId,
      novos.contaId,
      novos.categoriaId,
      novos.tipo === "transferencia" ? novos.contaDestinoId : null,
      novos.tipo,
      novos.descricao.trim(),
      Dinheiro.de(novos.valorCents),
      data,
      dataVencimento,
      null,
      this.fonte,
      this.chaveDedup,
      this.criadoEm,
      agoraIso,
      this.recorrente,
      this.parcelaAtual,
      this.parcelaTotal,
      this.serieId,
    );
  }

  /** R2-amend: exclusão de pago também bloqueada. */
  garantirExclusivel(): void {
    if (this.estaPago) {
      throw new LancamentoJaPagoError("Lançamento pago não pode ser excluído");
    }
  }

  competencia(): Competencia {
    return this.dataVencimento.competencia();
  }

  private com(campos: { pagoEm: string | null; atualizadoEm: string }): Lancamento {
    return new Lancamento(
      this.id,
      this.usuarioId,
      this.contaId,
      this.categoriaId,
      this.contaDestinoId,
      this.tipo,
      this.descricao,
      this.valor,
      this.data,
      this.dataVencimento,
      campos.pagoEm,
      this.fonte,
      this.chaveDedup,
      this.criadoEm,
      campos.atualizadoEm,
      this.recorrente,
      this.parcelaAtual,
      this.parcelaTotal,
      this.serieId,
    );
  }
}

export interface DadosCartao {
  usuarioId: number;
  contaPagamentoId: number;
  nome: string;
  bandeira: BandeiraCartao;
  ultimosDigitos: string;
  limiteCents: number;
  diaFechamento: number;
}

export class Cartao {
  private constructor(
    readonly id: number,
    readonly usuarioId: number,
    readonly contaPagamentoId: number,
    readonly nome: string,
    readonly bandeira: BandeiraCartao,
    readonly ultimosDigitos: string,
    readonly limite: Dinheiro,
    readonly diaFechamento: number,
    readonly criadoEm: string,
    readonly atualizadoEm: string,
  ) {}

  static criar(dados: DadosCartao, agoraIso: string): Cartao {
    return Cartao.restaurar(0, dados, agoraIso, agoraIso);
  }

  static restaurar(
    id: number,
    dados: DadosCartao,
    criadoEm: string,
    atualizadoEm: string,
  ): Cartao {
    const nomeLimpo = dados.nome.trim();
    if (nomeLimpo.length === 0) {
      throw new RegraDeNegocioError("nome do cartão obrigatório");
    }
    const bandeiraLimpa = dados.bandeira.trim();
    if (bandeiraLimpa.length === 0 || bandeiraLimpa.length > 40) {
      throw new RegraDeNegocioError("bandeira do cartão obrigatória (até 40 caracteres)");
    }
    const digitos = dados.ultimosDigitos.trim();
    if (!/^\d{4}$/.test(digitos)) {
      throw new RegraDeNegocioError("informe exatamente os 4 últimos dígitos do cartão");
    }
    const limite = Dinheiro.de(dados.limiteCents);
    if (!limite.ePositivo()) {
      throw new RegraDeNegocioError("limite do cartão deve ser maior que zero");
    }
    if (!Number.isInteger(dados.diaFechamento) || dados.diaFechamento < 1 || dados.diaFechamento > 31) {
      throw new RegraDeNegocioError("dia de fechamento deve estar entre 1 e 31");
    }
    if (dados.contaPagamentoId <= 0) {
      throw new RegraDeNegocioError("conta de pagamento obrigatória");
    }
    return new Cartao(
      id,
      dados.usuarioId,
      dados.contaPagamentoId,
      nomeLimpo,
      bandeiraLimpa,
      digitos,
      limite,
      dados.diaFechamento,
      criadoEm,
      atualizadoEm,
    );
  }

  editar(
    novos: Omit<DadosCartao, "usuarioId">,
    agoraIso: string,
  ): Cartao {
    return Cartao.restaurar(
      this.id,
      { ...novos, usuarioId: this.usuarioId },
      this.criadoEm,
      agoraIso,
    );
  }
}
