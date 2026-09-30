/**
 * Portas (interfaces) — SPEC-TECH II §5.2: 5 portas do P0, assíncronas
 * (`Promise<T>` — ADR-02), `ownerId` como parâmetro (ADR-04).
 * Implementadas por `adapters/persistence` (repositórios + AuthGateway) e
 * `adapters/infra` (Clock).
 */
import type {
  Categoria,
  Conta,
  Lancamento,
  StatusLancamento,
  TipoLancamento,
} from "../domain";

export interface Clock {
  /** ISO-8601 UTC `...Z` — timestamps de coluna (`criado_em/atualizado_em`). */
  agora(): string;
  /** `YYYY-MM-DD` do dia de calendário no TZ configurado — "hoje"/atrasado vem daqui (§5.2). */
  hoje(): string;
}

export interface AuthGateway {
  /** Há usuário no banco? (`COUNT(*)` — fronteira de `GET /auth/status`). */
  configurado(): Promise<boolean>;

  /**
   * INC-7: transação ÚNICA usuário + categorias padrão (hash Argon2id fora da tx).
   * Corrida de dois browsers → `JaConfiguradoError`.
   */
  criarUsuarioComCategorias(
    nome: string,
    senha: string,
    categorias: readonly string[],
  ): Promise<number>;

  /**
   * Autentica: `usuario` contra o nome LIDO do registro + Argon2id.
   * Falhou qualquer um → `null` (o http vira 401 genérico, sem enumerar campo).
   * Executa a limpeza lazy das sessões expiradas (TTL 7 dias).
   */
  login(
    usuario: string,
    senha: string,
  ): Promise<{ usuarioId: number; token: string; expiraEm: string } | null>;

  /** Valida token (SHA-256 → linha `sessao` + `expira_em`); inválido/expirado → null. */
  sessao(token: string): Promise<{ usuarioId: number } | null>;

  /** Revogação = apagar a linha (§9). */
  logout(token: string): Promise<void>;
}

/**
 * Tokens de injeção das portas (o composition root liga implementação → porta;
 * symbols porque as portas são interfaces e não servem de token Nest).
 */
export const PORTA_CLOCK = Symbol.for("@orcamento-familiar/Clock");
export const PORTA_AUTH_GATEWAY = Symbol.for("@orcamento-familiar/AuthGateway");
export const PORTA_LANCAMENTOS = Symbol.for("@orcamento-familiar/LancamentoRepositorio");
export const PORTA_CONTAS = Symbol.for("@orcamento-familiar/ContaRepositorio");
export const PORTA_CATEGORIAS = Symbol.for("@orcamento-familiar/CategoriaRepositorio");
export const PORTA_SAUDACAO = Symbol.for("@orcamento-familiar/SaudacaoRepositorio");

export interface Paginacao {
  page: number;
  pageSize: number;
}

/** Item da lista de lançamentos (`LancamentoListaDTO`, §5.4 — mapeado no SQL). */
export interface LinhaLancamentoLista {
  id: number;
  tipo: TipoLancamento;
  descricao: string;
  valorCents: number;
  data: string;
  status: StatusLancamento;
  pagoEm: string | null;
  conta: { id: number; nome: string };
  contaDestino: { id: number; nome: string } | null;
  categoria: { id: number; nome: string };
}

export interface FiltroLancamentos extends Paginacao {
  ownerId: number;
  status?: StatusLancamento;
  ordem: "data_asc" | "data_desc";
  /** Competência `YYYY-MM` (contrato aceita desde o P0; front envia a partir do P1). */
  competencia?: string;
}

export interface ContaComSaldos {
  conta: Conta;
  saldoDisponivelCents: number;
  saldoProjetadoCents: number;
}

/** Shape de `GET /relatorios/resumo` (§8) — bases em III §3.2-c. */
export interface ResumoDoMes {
  saldo: { disponivelCents: number; projetadoCents: number };
  entradasCents: number;
  saidasCents: number;
  margemCents: number;
  porStatus: {
    pagoCents: number;
    pendenteCents: number;
    atrasadoCents: number;
    qtdPago: number;
    qtdPendente: number;
    qtdAtrasado: number;
  };
  atrasadosGlobais: { totalCents: number; desde: string | null };
}

export interface LancamentoRepositorio {
  /** Retorna o `id` gerado. */
  inserir(lancamento: Lancamento): Promise<number>;
  /** Carrega a entidade para as regras de estado (pago/pendente). */
  buscar(ownerId: number, id: number): Promise<Lancamento | null>;
  /** Linha da lista com joins (DTO de saída após mutação). */
  buscarParaLista(ownerId: number, id: number): Promise<LinhaLancamentoLista | null>;
  atualizar(lancamento: Lancamento): Promise<void>;
  remover(ownerId: number, id: number): Promise<void>;
  listar(filtro: FiltroLancamentos): Promise<{ itens: LinhaLancamentoLista[]; total: number }>;
  /** Resumo: saldos sempre-agora + competência + atrasados globais (III §3.2). */
  resumo(ownerId: number, competencia: string, hoje: string): Promise<ResumoDoMes>;
}

export interface ContaRepositorio {
  inserir(conta: Conta): Promise<number>;
  buscar(ownerId: number, id: number): Promise<ContaComSaldos | null>;
  atualizar(conta: Conta): Promise<void>;
  /** 0 linhas → `NaoEncontradoError`; FK em uso → `ConflitoDeEstadoError`. */
  remover(ownerId: number, id: number): Promise<void>;
  listar(
    ownerId: number,
    paginacao: Paginacao,
  ): Promise<{ itens: ContaComSaldos[]; total: number }>;
}

export interface CategoriaRepositorio {
  inserir(categoria: Categoria): Promise<number>;
  buscar(ownerId: number, id: number): Promise<Categoria | null>;
  atualizar(categoria: Categoria): Promise<void>;
  /** 0 linhas → `NaoEncontradoError`; FK em uso → `ConflitoDeEstadoError`. */
  remover(ownerId: number, id: number): Promise<void>;
  listar(
    ownerId: number,
    paginacao: Paginacao,
  ): Promise<{ itens: Categoria[]; total: number }>;
}

/**
 * 6ª porta (desvio registrado no relatório T3): `/healthz/ready` é adaptador de
 * infra (ADR-09) fora de caso de uso, mas o `SELECT 1` + `PRAGMA foreign_keys`
 * precisa sair "pela porta do repositório" (§4/§8) sem violar R3.
 */
export interface SaudacaoRepositorio {
  pronto(): Promise<{ db: "up" | "down" }>;
}
