/**
 * Portas (interfaces) — SPEC-TECH II §5.2: 5 portas do P0, assíncronas
 * (`Promise<T>` — ADR-02), `ownerId` como parâmetro (ADR-04).
 * Implementadas por `adapters/persistence` (repositórios + AuthGateway) e
 * `adapters/infra` (Clock).
 */
import type {
  BandeiraCartao,
  Cartao,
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
export const PORTA_CARTOES = Symbol.for("@orcamento-familiar/CartaoRepositorio");
export const PORTA_EXTRATOR_FATURA = Symbol.for("@orcamento-familiar/ExtratorFatura");
export const PORTA_EXPORTADOR_EXTRATO = Symbol.for("@orcamento-familiar/ExportadorExtrato");
export const PORTA_EXTRATOR_EXTRATO = Symbol.for("@orcamento-familiar/ExtratorExtrato");

export interface Paginacao {
  page: number;
  pageSize: number;
}

/** Resumo quando a linha em `/lancamentos` representa uma fatura agrupada de cartão. */
export interface FaturaAgrupadaResumo {
  cartaoId: number;
  cartaoNome: string;
  competencia: string;
  quantidadeItens: number;
}

/** Item da lista de lançamentos (`LancamentoListaDTO`, §5.4 — mapeado no SQL). */
export interface LinhaLancamentoLista {
  id: number;
  tipo: TipoLancamento;
  descricao: string;
  valorCents: number;
  data: string;
  dataVencimento: string | null;
  status: StatusLancamento;
  pagoEm: string | null;
  conta: { id: number; nome: string };
  contaDestino: { id: number; nome: string } | null;
  categoria: { id: number; nome: string };
  recorrente?: boolean;
  parcelaAtual?: number | null;
  parcelaTotal?: number | null;
  serieId?: string | null;
  faturaAgrupada?: FaturaAgrupadaResumo | null;
}

export interface FiltroLancamentos extends Paginacao {
  ownerId: number;
  status?: StatusLancamento;
  tipo?: TipoLancamento;
  ordem: "data_asc" | "data_desc";
  /** Competência `YYYY-MM` (contrato aceita desde o P0; front envia a partir do P1). */
  competencia?: string;
  /** Quando false/omitido, itens de cartão são agrupados em 1 linha por fatura. */
  incluirItensCartao?: boolean;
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

export interface GraficosDoMes {
  competencia: string;
  evolucaoMensal: Array<{
    competencia: string;
    entradasCents: number;
    saidasCents: number;
    margemCents: number;
  }>;
  gastosPorCategoria: Array<{
    categoriaId: number;
    categoriaNome: string;
    totalCents: number;
    percentual: number;
  }>;
  comprometimentoFuturo: Array<{
    competencia: string;
    parcelasCartaoCents: number;
    pendentesLancadosCents: number;
    totalCents: number;
    qtdParcelas: number;
  }>;
}

export interface LancamentoRepositorio {
  /** Retorna o `id` gerado. */
  inserir(lancamento: Lancamento): Promise<number>;
  /** Insere uma série (recorrente/parcelada) atomicamente e retorna os `id`s gerados. */
  inserirVarios(lancamentos: Lancamento[]): Promise<number[]>;
  /** Carrega a entidade para as regras de estado (pago/pendente). */
  buscar(ownerId: number, id: number): Promise<Lancamento | null>;
  /** Linha da lista com joins (DTO de saída após mutação). */
  buscarParaLista(ownerId: number, id: number): Promise<LinhaLancamentoLista | null>;
  atualizar(lancamento: Lancamento): Promise<void>;
  /** Atualiza `alvo` (incluindo datas) e os próximos lançamentos pendentes da mesma série (preservando suas datas). */
  atualizarSerieProximos(
    ownerId: number,
    alvo: Lancamento,
    editado: Lancamento,
  ): Promise<void>;
  remover(ownerId: number, id: number): Promise<void>;
  /** Remove `alvo` e os próximos lançamentos pendentes da mesma série. */
  removerSerieProximos(ownerId: number, alvo: Lancamento): Promise<void>;
  listar(filtro: FiltroLancamentos): Promise<{ itens: LinhaLancamentoLista[]; total: number }>;
  /** Resumo: saldos sempre-agora + competência + atrasados globais (III §3.2). */
  resumo(ownerId: number, competencia: string, hoje: string): Promise<ResumoDoMes>;
  /** Agregações para os gráficos de decisão da Visão Geral. */
  graficos(ownerId: number, competencia: string): Promise<GraficosDoMes>;
}

export interface FiltroExtratoConta {
  ownerId: number;
  contaId: number;
  dataInicio: string;
  dataFim: string;
  status: "todos" | "pago" | "pendente";
  tipo?: TipoLancamento;
}

export interface LinhaMovimentoExtratoBruta {
  id: number;
  data: string;
  dataEfetiva: string;
  dataVencimento: string | null;
  tipo: TipoLancamento;
  descricao: string;
  categoriaNome: string;
  status: StatusLancamento;
  pagoEm: string | null;
  valorCents: number;
  valorAssinadoCents: number;
  contaContraparteNome: string | null;
  recorrente: boolean;
  parcelaAtual: number | null;
  parcelaTotal: number | null;
  faturaAgrupada?: FaturaAgrupadaResumo | null;
}

export interface DadosExtratoContaBruto {
  conta: ContaComSaldos;
  saldoAnteriorCents: number;
  movimentos: LinhaMovimentoExtratoBruta[];
}

export interface MovimentoExtratoCalculado extends LinhaMovimentoExtratoBruta {
  saldoAposCents: number;
}

export interface ExtratoContaResultado {
  conta: ContaComSaldos;
  periodo: {
    modo: "mes" | "periodo";
    m: string | null;
    dataInicio: string;
    dataFim: string;
  };
  filtros: {
    status: "todos" | "pago" | "pendente";
    tipo: TipoLancamento | null;
  };
  resumo: {
    saldoAnteriorCents: number;
    totalEntradasCents: number;
    totalSaidasCents: number;
    resultadoPeriodoCents: number;
    saldoFinalCents: number;
    quantidadeMovimentos: number;
  };
  movimentos: MovimentoExtratoCalculado[];
}

export interface ArquivoExportado {
  buffer: Buffer;
  contentType: string;
  nomeArquivo: string;
}

export interface ExportadorExtrato {
  exportar(
    extrato: ExtratoContaResultado,
    formato: "ofx" | "xlsx" | "csv" | "pdf",
    geradoEmIso: string,
  ): Promise<ArquivoExportado>;
}

export interface ItemExtraidoExtrato {
  chaveDedup: string;
  data: string;
  tipo: "entrada" | "saida";
  descricao: string;
  valorCents: number;
}

export interface ResultadoExtracaoExtrato {
  arquivoHash: string;
  fonte: "ofx" | "csv" | "xlsx";
  saldoExtratoCents: number | null;
  itens: ItemExtraidoExtrato[];
}

export interface ExtratorExtrato {
  extrair(entrada: { arquivoNome: string; buffer: Buffer }): Promise<ResultadoExtracaoExtrato>;
}

export interface ResultadoImportacaoExtrato {
  importados: number;
  ignoradosDuplicados: number;
  totalEntradasCents: number;
  totalSaidasCents: number;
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
  extrato(filtro: FiltroExtratoConta): Promise<DadosExtratoContaBruto | null>;
  chavesDedupExistentes(ownerId: number, chaves: string[]): Promise<Set<string>>;
  confirmarImportacaoExtrato(dados: {
    ownerId: number;
    contaId: number;
    arquivoHash: string;
    arquivoNome: string;
    fonte: "ofx" | "csv" | "xlsx";
    jaPago: boolean;
    agoraIso: string;
    itens: ReadonlyArray<{
      chaveDedup: string;
      data: string;
      tipo: "entrada" | "saida";
      descricao: string;
      valorCents: number;
      categoriaId: number;
    }>;
  }): Promise<ResultadoImportacaoExtrato>;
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

export interface CartaoComResumo {
  cartao: Cartao;
  contaPagamentoNome: string;
  limiteUtilizadoCents: number;
  limiteDisponivelCents: number;
  faturaAtualCents: number;
  faturaAtualPendenteCents: number;
  faturaAtualCompetencia: string | null;
  faturaAtualStatus: "vazia" | "aberta" | "fechada" | "paga";
}

export interface ItemFaturaLista extends LinhaLancamentoLista {
  parcelaAtual: number | null;
  parcelaTotal: number | null;
  cartaoTipo: string | null;
  cartaoFinal: string | null;
}

export interface FaturaDoCartao {
  cartaoId: number;
  competencia: string;
  status: "aberta" | "paga" | "vazia";
  dataVencimento: string | null;
  totalCents: number;
  pagoCents: number;
  pendenteCents: number;
  itens: ItemFaturaLista[];
}

export interface FaturaDoCartaoDetalhada extends Omit<FaturaDoCartao, "status"> {
  status: "aberta" | "fechada" | "paga" | "vazia";
  dataFechamento: string;
  dataVencimento: string | null;
  fechada: boolean;
}

export interface MapeamentoXlsx {
  aba?: string;
  colunaData?: string;
  colunaDescricao?: string;
  colunaValor?: string;
  colunaParcela?: string;
  colunaTipoCartao?: string;
  colunaNumCartao?: string;
}

export interface ItemExtraidoFatura {
  chaveDedup: string;
  data: string;
  descricao: string;
  valorCents: number;
  parcelaAtual: number | null;
  parcelaTotal: number | null;
  cartaoTipo: string | null;
  cartaoFinal: string | null;
}

export interface ResultadoExtracaoFatura {
  arquivoHash: string;
  arquivoNome: string;
  fonte: "pdf" | "xlsx" | "csv";
  dataVencimentoDetectada: string | null;
  abasDisponiveis: string[];
  colunasDisponiveis: string[];
  mapeamentoUsado: {
    colunaData: string | null;
    colunaDescricao: string | null;
    colunaValor: string | null;
    colunaParcela: string | null;
    colunaTipoCartao: string | null;
    colunaNumCartao: string | null;
  } | null;
  itens: ItemExtraidoFatura[];
}

export interface ExtratorFatura {
  extrair(opcoes: {
    cartaoId: number;
    competencia: string;
    arquivoNome: string;
    buffer: Buffer;
    senhaPdf?: string;
    mapeamento?: MapeamentoXlsx;
  }): Promise<ResultadoExtracaoFatura>;
}

export interface ItemImportacaoConfirmada {
  chaveDedup: string;
  data: string;
  descricao: string;
  valorCents: number;
  categoriaId: number;
  parcelaAtual: number | null;
  parcelaTotal: number | null;
  cartaoTipo: string | null;
  cartaoFinal: string | null;
}

export interface ResultadoImportacaoFatura {
  importacaoId: number;
  linhasTotal: number;
  linhasNovas: number;
  linhasAtualizadas: number;
  linhasIgnoradas: number;
}

export interface ItemExistenteCartao {
  id: number;
  chaveDedup: string | null;
  data: string;
  descricao: string;
  valorCents: number;
  parcelaAtual: number | null;
  parcelaTotal: number | null;
  faturaCompetencia: string | null;
  faturaVencimento: string | null;
  cartaoTipo: string | null;
  cartaoFinal: string | null;
}

export interface CartaoRepositorio {
  inserir(cartao: Cartao): Promise<number>;
  buscar(ownerId: number, id: number, hoje: string): Promise<CartaoComResumo | null>;
  atualizar(cartao: Cartao): Promise<void>;
  remover(ownerId: number, id: number): Promise<void>;
  listar(
    ownerId: number,
    paginacao: Paginacao,
    hoje: string,
  ): Promise<{ itens: CartaoComResumo[]; total: number }>;
  fatura(ownerId: number, cartaoId: number, competencia: string): Promise<FaturaDoCartao>;
  pagarFatura(
    ownerId: number,
    cartaoId: number,
    competencia: string,
    pagoEmIso: string,
    contaPagamentoId?: number,
  ): Promise<number>;
  desfazerPagamentoFatura(
    ownerId: number,
    cartaoId: number,
    competencia: string,
    agoraIso: string,
  ): Promise<number>;
  chavesExistentes(ownerId: number, chaves: string[]): Promise<Set<string>>;
  listarItensExistentes(
    ownerId: number,
    cartaoId: number,
    filtroDatas?: { minData: string; maxData: string },
  ): Promise<ItemExistenteCartao[]>;
  confirmarImportacao(dados: {
    ownerId: number;
    cartaoId: number;
    contaPagamentoId: number;
    competencia: string;
    dataVencimento: string;
    arquivoHash: string;
    arquivoNome: string;
    fonte: "pdf" | "xlsx" | "csv";
    agoraIso: string;
    itens: ItemImportacaoConfirmada[];
  }): Promise<ResultadoImportacaoFatura>;
}

export type { BandeiraCartao };
