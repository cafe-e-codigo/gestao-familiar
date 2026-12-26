/**
 * Erros de domínio — classes TS puras (SPEC-TECH II §5.5).
 * Nunca importam framework (`HttpException` é proibido aqui); o exception filter
 * de `adapters/http/` mapeia status + corpo RFC 9457.
 *
 * `code` segue o enum FECHADO do contrato (§7): só nasce código junto com a
 * regra de domínio que o exige (donos Stark+Lex).
 */

export type CodigoConflito =
  | "lancamento-pago"
  | "registro-duplicado"
  | "ja-configurado"
  | "mes-fechado"
  | "proposta-expirada"
  | "proposta-ja-processada"
  | "cota-excedida"
  | "ia-indisponivel"
  | "ia-timeout"
  | "origem-invalida"
  | "mercado-indisponivel";

export abstract class ErroDeDominio extends Error {
  abstract readonly status: number;
  readonly code?: CodigoConflito;

  constructor(mensagem: string, code?: CodigoConflito) {
    super(mensagem);
    this.name = new.target.name;
    this.code = code;
  }
}

/** 409 — lançamento no estado pago bloqueia edição/exclusão/pagamento (R2-amend). */
export class LancamentoJaPagoError extends ErroDeDominio {
  readonly status = 409;

  constructor(
    mensagem = "Lançamento pago não pode ser alterado — desfaça o pagamento primeiro",
  ) {
    super(mensagem, "lancamento-pago");
  }
}

/** 409 genérico — précondição de estado sem código nomeado (ex.: exclusão em uso, desfazer sem estar pago). */
export class ConflitoDeEstadoError extends ErroDeDominio {
  readonly status = 409;

  constructor(mensagem: string) {
    super(mensagem);
  }
}

/** 409 — unicidade `(usuario_id, nome)` de conta/categoria violada. */
export class RegistroDuplicadoError extends ErroDeDominio {
  readonly status = 409;

  constructor(mensagem = "Já existe um registro com esse nome") {
    super(mensagem, "registro-duplicado");
  }
}

/** 409 — corrida de dois browsers no primeiro-acesso one-shot (SPEC-TECH II §8). */
export class JaConfiguradoError extends ErroDeDominio {
  readonly status = 409;

  constructor(mensagem = "O primeiro acesso já foi executado") {
    super(mensagem, "ja-configurado");
  }
}

/** 422 — violação de regra de negócio (nenhuma membrou o enum no P0, §7). */
export class RegraDeNegocioError extends ErroDeDominio {
  readonly status = 422;

  constructor(mensagem: string) {
    super(mensagem);
  }
}

/** 404 — recurso inexistente ou fora do escopo do dono (ownerId na porta, ADR-04). */
export class NaoEncontradoError extends ErroDeDominio {
  readonly status = 404;

  constructor(recurso: string) {
    super(`${recurso} não encontrado`);
  }
}

/** 401 — sem sessão ou credenciais inválidas (mensagem genérica, sem enumerar usuário). */
export class AutenticacaoFalhouError extends ErroDeDominio {
  readonly status = 401;

  constructor(mensagem = "usuário ou senha inválidos") {
    super(mensagem);
  }
}

/** 403 — acesso proibido (ex.: validação de origem ou permissão). */
export class AcessoProibidoError extends ErroDeDominio {
  readonly status = 403;

  constructor(mensagem = "Acesso proibido", code?: CodigoConflito) {
    super(mensagem, code);
  }
}

/** 410 — recurso expirado (ex.: proposta HITL expirada). */
export class RecursoExpiradoError extends ErroDeDominio {
  readonly status = 410;

  constructor(mensagem = "Recurso expirado", code: CodigoConflito = "proposta-expirada") {
    super(mensagem, code);
  }
}

/** 429 — limite ou cota excedida (ex.: cota mensal de IA). */
export class LimiteExcedidoError extends ErroDeDominio {
  readonly status = 429;

  constructor(mensagem = "Limite excedido", code: CodigoConflito = "cota-excedida") {
    super(mensagem, code);
  }
}

/** 503 — serviço dependente indisponível (ex.: provedor de IA fora do ar). */
export class ServicoIndisponivelError extends ErroDeDominio {
  readonly status = 503;

  constructor(
    mensagem = "Serviço temporariamente indisponível",
    code: CodigoConflito = "ia-indisponivel",
  ) {
    super(mensagem, code);
  }
}

/** 504 — tempo esgotado em serviço dependente (ex.: timeout do provedor de IA). */
export class TempoEsgotadoError extends ErroDeDominio {
  readonly status = 504;

  constructor(mensagem = "Tempo limite esgotado", code: CodigoConflito = "ia-timeout") {
    super(mensagem, code);
  }
}
