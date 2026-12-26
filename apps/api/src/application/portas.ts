/**
 * Portas (interfaces) — SPEC-TECH II §5.2: 5 portas do P0, assíncronas
 * (`Promise<T>` — ADR-02), `ownerId` como parâmetro (ADR-04).
 * Implementadas por `adapters/persistence` (repositórios + AuthGateway) e
 * `adapters/infra` (Clock).
 */
import type {
  AtivoCarteira,
  BandeiraCartao,
  Cartao,
  Categoria,
  ClasseAtivo,
  Conta,
  Lancamento,
  MoedaAtivo,
  OperacaoInvestimento,
  PontoSerieMercado,
  StatusLancamento,
  TipoLancamento,
  TipoOperacaoInvestimento,
} from "../domain/index.js";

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
export const PORTA_EXECUTOR_TRANSACIONAL = Symbol.for("@orcamento-familiar/ExecutorTransacional");
export const PORTA_RADAR = Symbol.for("@orcamento-familiar/RadarRepositorio");
export const PORTA_ASSISTENTE = Symbol.for("@orcamento-familiar/AssistenteRepositorio");
export const PORTA_PROVEDOR_LLM = Symbol.for("@orcamento-familiar/ProvedorLLM");
export const PORTA_VALIDADOR_TOOL = Symbol.for("@orcamento-familiar/ValidadorTool");
export const PORTA_CARTEIRA = Symbol.for("@orcamento-familiar/CarteiraRepositorio");
export const PORTA_SERIES_MERCADO = Symbol.for("@orcamento-familiar/SerieMercadoRepositorio");
export const PORTA_PROVEDOR_MERCADO = Symbol.for("@orcamento-familiar/ProvedorDadosMercado");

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
  contaId?: number;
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
  resumo(ownerId: number, competencia: string, hoje: string, contaId?: number): Promise<ResumoDoMes>;
  /** Agregações para os gráficos de decisão da Visão Geral. */
  graficos(ownerId: number, competencia: string, contaId?: number): Promise<GraficosDoMes>;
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
  conciliados: number;
  ignoradosDuplicados: number;
  totalEntradasCents: number;
  totalSaidasCents: number;
}

export interface CandidatoLancamentoConciliacao {
  id: number;
  tipo: "entrada" | "saida";
  descricao: string;
  valorCents: number;
  data: string;
  dataVencimento: string | null;
  pagoEm: string | null;
  chaveDedup: string | null;
}

export interface CandidatoFaturaConciliacao {
  cartaoId: number;
  cartaoNome: string;
  competencia: string;
  totalCents: number;
  paga: boolean;
  dataVencimento: string | null;
  pagoEm: string | null;
}

export interface CandidatosConciliacaoExtrato {
  lancamentos: CandidatoLancamentoConciliacao[];
  faturas: CandidatoFaturaConciliacao[];
}

export interface ContaRepositorio {
  inserir(conta: Conta): Promise<number>;
  buscar(ownerId: number, id: number, fimMesAtual?: string): Promise<ContaComSaldos | null>;
  atualizar(conta: Conta): Promise<void>;
  /** 0 linhas → `NaoEncontradoError`; FK em uso → `ConflitoDeEstadoError`. */
  remover(ownerId: number, id: number): Promise<void>;
  listar(
    ownerId: number,
    paginacao: Paginacao,
    fimMesAtual?: string,
  ): Promise<{ itens: ContaComSaldos[]; total: number }>;
  extrato(filtro: FiltroExtratoConta): Promise<DadosExtratoContaBruto | null>;
  chavesDedupExistentes(ownerId: number, chaves: string[]): Promise<Set<string>>;
  listarCandidatosConciliacao(
    ownerId: number,
    contaId: number,
    dataInicio: string,
    dataFim: string,
  ): Promise<CandidatosConciliacaoExtrato>;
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
      conciliarComId?: number;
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

// ─── Assistente de IA & Radar Financeiro ─────────────────────────────────────

export interface ExecutorTransacional {
  executar<T>(fn: () => Promise<T>): Promise<T>;
}

export interface RadarItemLancamento {
  id: number;
  tipo: TipoLancamento;
  descricao: string;
  valorCents: number;
  dataEfetiva: string;
  contaId: number;
  contaNome: string;
  categoriaId: number;
  categoriaNome: string;
}

export interface RadarFaturaFechada {
  cartaoId: number;
  cartaoNome: string;
  competencia: string;
  dataFechamento: string;
  dataVencimento: string | null;
  pendenteCents: number;
  qtdItensPendentes: number;
}

export interface RadarImportacaoFaltante {
  origemTipo: "conta" | "cartao";
  origemId: number;
  origemNome: string;
  competencia: string;
}

export interface RadarFinanceiro {
  referenciaData: string;
  referenciaCompetencia: string;
  atrasados: RadarItemLancamento[];
  vencendoEm7Dias: RadarItemLancamento[];
  faturasFechadasNaoPagas: RadarFaturaFechada[];
  importacoesFaltantes: RadarImportacaoFaltante[];
}

export interface RadarRepositorio {
  consultar(ownerId: number, hoje: string): Promise<RadarFinanceiro>;
}

export type AcaoPropostaHitl = "criar_lancamento" | "pagar_lancamento" | "pagar_fatura";

export type StatusPropostaHitl =
  | "pendente"
  | "confirmada"
  | "cancelada"
  | "expirada"
  | "falhou";

export type PapelMensagemIa = "usuario" | "assistente";

export type TipoEventoAuditoriaIa =
  | "execucao"
  | "recusa"
  | "expiracao"
  | "bloqueio_guardrail"
  | "erro_execucao";

export interface ConversaIa {
  id: number;
  usuarioId: number;
  titulo: string | null;
  criadoEm: string;
  atualizadoEm: string;
}

export interface MensagemIa {
  id: number;
  conversaId: number;
  usuarioId: number;
  papel: PapelMensagemIa;
  conteudo: string;
  modelo: string | null;
  tokensEntrada: number | null;
  tokensSaida: number | null;
  custoEstimadoCentavos: number;
  latenciaMs: number | null;
  criadoEm: string;
}

export interface PropostaHitl {
  id: number;
  conversaId: number | null;
  usuarioId: number;
  acao: AcaoPropostaHitl;
  payloadSnapshot: Record<string, unknown>;
  payloadHash: string;
  resumoLegivel: string;
  destaqueAtencao: boolean;
  status: StatusPropostaHitl;
  chaveIdempotencia: string;
  expiraEm: string;
  executadaEm: string | null;
  criadoEm: string;
}

export interface ContextoMensagemAssistente {
  rota?: string;
  competencia?: string;
  contaId?: number;
  cartaoId?: number;
}

export type EtapaProgressoAssistente =
  | "consultando_dados"
  | "executando_ferramenta"
  | "montando_resposta";

export interface ProgressoAssistente {
  etapa: EtapaProgressoAssistente;
  detalhe?: string;
}

export type AoProgressoAssistente = (evento: ProgressoAssistente) => void;

export interface RegistroAuditoriaIa {
  usuarioId: number;
  propostaId: number | null;
  tipoEvento: TipoEventoAuditoriaIa;
  acao: string | null;
  resumoPayload: Record<string, unknown>;
  resultado: string;
  criadoEm: string;
}

export interface AssistenteRepositorio {
  criarConversa(
    ownerId: number,
    titulo: string | null,
    agoraIso: string,
  ): Promise<ConversaIa>;
  listarConversas(ownerId: number): Promise<ConversaIa[]>;
  buscarConversa(ownerId: number, conversaId: number): Promise<ConversaIa | null>;
  atualizarConversa(
    ownerId: number,
    conversaId: number,
    dados: { titulo?: string | null; atualizadoEm: string },
  ): Promise<void>;
  removerConversa(ownerId: number, conversaId: number): Promise<boolean>;

  inserirMensagem(dados: Omit<MensagemIa, "id">): Promise<MensagemIa>;
  listarMensagens(
    ownerId: number,
    conversaId: number,
    limite?: number,
  ): Promise<MensagemIa[]>;
  somarCustoMesCentavos(
    ownerId: number,
    inicioMesIso: string,
    fimMesIso: string,
  ): Promise<number>;

  criarProposta(dados: Omit<PropostaHitl, "id">): Promise<PropostaHitl>;
  buscarProposta(ownerId: number, propostaId: number): Promise<PropostaHitl | null>;
  buscarPropostaPorIdempotencia(
    ownerId: number,
    chaveIdempotencia: string,
  ): Promise<PropostaHitl | null>;
  listarPropostasPorConversa(
    ownerId: number,
    conversaId: number,
  ): Promise<PropostaHitl[]>;
  transicionarPropostaPendente(
    ownerId: number,
    propostaId: number,
    novoStatus: Exclude<StatusPropostaHitl, "pendente">,
    executadaEm: string | null,
  ): Promise<PropostaHitl | null>;
  atualizarPayloadPropostaPendente(
    ownerId: number,
    propostaId: number,
    dados: {
      payloadSnapshot: Record<string, unknown>;
      payloadHash: string;
      resumoLegivel: string;
      destaqueAtencao: boolean;
    },
  ): Promise<PropostaHitl | null>;

  registrarAuditoria(dados: RegistroAuditoriaIa): Promise<void>;
  expurgarAntigos(
    corteIso: string,
    tamanhoLote?: number,
  ): Promise<{ mensagensRemovidas: number; propostasRemovidas: number }>;
}

export interface ChamadaToolLLM {
  id: string;
  nome: string;
  argumentosJson: string;
  extraContent?: Record<string, unknown>;
}

export interface MensagemLLM {
  papel: "system" | "user" | "assistant" | "tool";
  conteudo: string;
  nomeTool?: string;
  toolCallId?: string;
  toolCalls?: ChamadaToolLLM[];
}

export interface DefinicaoToolLLM {
  nome: string;
  descricao: string;
  parametrosJsonSchema: Record<string, unknown>;
}

export interface RespostaLLM {
  conteudo: string;
  chamadasTool: ChamadaToolLLM[];
  modelo: string;
  tokensEntrada: number;
  tokensSaida: number;
  custoEstimadoCentavos: number;
  latenciaMs: number;
}

export interface ProvedorLLM {
  gerarResposta(entrada: {
    mensagens: MensagemLLM[];
    tools: DefinicaoToolLLM[];
    modelo?: string;
    maxTokens?: number;
  }): Promise<RespostaLLM>;
}

export type ResultadoValidacaoTool<T = Record<string, unknown>> =
  | { valido: true; dados: T }
  | { valido: false; erros: Array<{ campo: string; mensagem: string }> };

export interface ValidadorTool {
  validar(nomeTool: string, payload: unknown): ResultadoValidacaoTool;
}

export interface FiltroOperacoesInvestimento extends Paginacao {
  ownerId: number;
  ordem: "data_asc" | "data_desc";
  ativoId?: number;
  tipo?: TipoOperacaoInvestimento;
  dataInicio?: string;
  dataFim?: string;
}

export interface LinhaOperacaoInvestimento {
  operacao: OperacaoInvestimento;
  codigoAtivo: string;
  nomeAtivo: string;
}

export interface CarteiraRepositorio {
  inserirAtivo(ativo: AtivoCarteira): Promise<number>;
  buscarAtivo(ownerId: number, id: number): Promise<AtivoCarteira | null>;
  buscarAtivoPorCodigo(ownerId: number, codigo: string): Promise<AtivoCarteira | null>;
  atualizarAtivo(ativo: AtivoCarteira): Promise<void>;
  removerAtivo(ownerId: number, id: number): Promise<void>;
  listarAtivos(
    ownerId: number,
    paginacao: Paginacao,
  ): Promise<{ itens: AtivoCarteira[]; total: number }>;
  listarTodosAtivos(ownerId: number): Promise<AtivoCarteira[]>;

  inserirOperacao(operacao: OperacaoInvestimento): Promise<number>;
  buscarOperacao(ownerId: number, id: number): Promise<OperacaoInvestimento | null>;
  removerOperacao(ownerId: number, id: number): Promise<void>;
  listarOperacoes(
    filtro: FiltroOperacoesInvestimento,
  ): Promise<{ itens: LinhaOperacaoInvestimento[]; total: number }>;
  listarTodasOperacoes(ownerId: number): Promise<OperacaoInvestimento[]>;

  obterCustoVidaMensalMedioCents(ownerId: number, dataReferencia: string): Promise<number>;
}

export interface SerieMercadoRepositorio {
  salvarPontos(
    fonte: string,
    codigo: string,
    pontos: readonly PontoSerieMercado[],
    atualizadoEmIso: string,
  ): Promise<void>;
  buscarSerie(codigo: string, dataInicio: string, dataFim: string): Promise<PontoSerieMercado[]>;
  buscarSeries(
    codigos: readonly string[],
    dataInicio: string,
    dataFim: string,
  ): Promise<Map<string, PontoSerieMercado[]>>;
}

export interface CotacaoAtivoMercado {
  codigo: string;
  precoCentavos: number;
  cotacaoAtualizadaEm: string;
  historico: PontoSerieMercado[];
}

export interface ResultadoColetaMercado {
  seriesMacro: {
    cdi: PontoSerieMercado[];
    selic: PontoSerieMercado[];
    ipca: PontoSerieMercado[];
    igpm: PontoSerieMercado[];
    ibov: PontoSerieMercado[];
    usdBrl: PontoSerieMercado[];
  };
  cotacoesAtivos: CotacaoAtivoMercado[];
  avisos: string[];
}

export interface ProvedorDadosMercado {
  coletarDados(entrada: {
    ativos: ReadonlyArray<{ codigo: string; classe: ClasseAtivo; moeda: MoedaAtivo }>;
    dataInicio: string;
    dataFim: string;
  }): Promise<ResultadoColetaMercado>;
}
