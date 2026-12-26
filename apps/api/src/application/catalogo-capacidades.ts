/**
 * Catálogo estático de capacidades do Assistente Financeiro (TS puro — R1/R2/R4).
 *
 * ZERO imports de `@nestjs/*`, `pg`, `zod`, `contracts/` ou adapters.
 * Descreve todas as tools do assistente por área, com título, descrição,
 * palavras-chave/sinônimos, tipo (`leitura|escrita`) e resumo de argumentos.
 * A busca é determinística: normaliza caixa/acentos, pontua por tokens e
 * sinônimos e devolve entradas ordenadas por relevância.
 */

export type TipoCapacidade = 'leitura' | 'escrita';

export type AreaCapacidade =
  | 'orcamento_radar'
  | 'contas'
  | 'cartoes_faturas'
  | 'lancamentos'
  | 'categorias'
  | 'relatorios'
  | 'investimentos'
  | 'capacidades';

export interface CapacidadeSistema {
  readonly id: string;
  readonly area: AreaCapacidade;
  readonly titulo: string;
  readonly descricao: string;
  readonly palavrasChave: readonly string[];
  readonly tipo: TipoCapacidade;
  readonly argumentos: string;
}

export interface ResultadoBuscaCapacidade {
  readonly capacidade: CapacidadeSistema;
  readonly pontuacao: number;
  readonly termosCorrespondidos: readonly string[];
}

export const NOME_AREA_CAPACIDADE: Record<AreaCapacidade, string> = {
  orcamento_radar: 'Orçamento e Radar',
  contas: 'Contas',
  cartoes_faturas: 'Cartões e Faturas',
  lancamentos: 'Lançamentos',
  categorias: 'Categorias',
  relatorios: 'Relatórios',
  investimentos: 'Investimentos',
  capacidades: 'Capacidades do Sistema',
};

export const ORDEM_AREAS_CAPACIDADE: readonly AreaCapacidade[] = [
  'orcamento_radar',
  'contas',
  'cartoes_faturas',
  'lancamentos',
  'categorias',
  'relatorios',
  'investimentos',
  'capacidades',
];

export const CAPACIDADES_SISTEMA: readonly CapacidadeSistema[] = [
  {
    id: 'consultar_radar',
    area: 'orcamento_radar',
    titulo: 'Consultar radar financeiro',
    descricao:
      'Radar determinístico do orçamento: contas atrasadas, vencendo em 7 dias, faturas fechadas não pagas e importações faltantes.',
    palavrasChave: [
      'radar',
      'atrasados',
      'atraso',
      'vencendo',
      'vencimento',
      'alertas',
      'pendentes',
      'faturas fechadas',
      'importações faltantes',
      'orçamento',
    ],
    tipo: 'leitura',
    argumentos: '{}',
  },
  {
    id: 'consultar_resumo',
    area: 'relatorios',
    titulo: 'Consultar resumo do mês',
    descricao:
      'Resumo financeiro da competência: saldos disponível e projetado, entradas, saídas, margem, pendências e atrasados globais.',
    palavrasChave: [
      'resumo',
      'resumo do mês',
      'visão geral',
      'saldo',
      'saldos',
      'entradas',
      'saídas',
      'margem',
      'atrasados',
      'relatório',
    ],
    tipo: 'leitura',
    argumentos: '{ competencia?: "YYYY-MM" }',
  },
  {
    id: 'consultar_graficos',
    area: 'relatorios',
    titulo: 'Consultar gráficos financeiros',
    descricao:
      'Dados dos gráficos da visão geral: evolução mensal, gastos por categoria e comprometimento futuro do mês.',
    palavrasChave: [
      'gráficos',
      'gráfico',
      'evolução mensal',
      'gastos por categoria',
      'comprometimento futuro',
      'relatórios',
      'visão geral',
      'orçamento',
    ],
    tipo: 'leitura',
    argumentos: '{ mes?: "YYYY-MM", contaId?: inteiro }',
  },
  {
    id: 'listar_lancamentos',
    area: 'lancamentos',
    titulo: 'Listar lançamentos',
    descricao:
      'Lista lançamentos financeiros com filtros opcionais de competência, status (pago/pendente) e tipo (entrada/saída/transferência).',
    palavrasChave: [
      'lançamentos',
      'lançamento',
      'transações',
      'transações financeiras',
      'extrato',
      'despesas',
      'receitas',
      'entradas',
      'saídas',
      'pago',
      'pendente',
    ],
    tipo: 'leitura',
    argumentos:
      '{ competencia?: "YYYY-MM", status?: "pago"|"pendente", tipo?: "entrada"|"saida"|"transferencia", page?, pageSize? }',
  },
  {
    id: 'criar_lancamento',
    area: 'lancamentos',
    titulo: 'Propor criação de lançamento',
    descricao:
      'Propõe a criação de um lançamento financeiro (entrada, saída ou transferência), recorrente ou parcelado, gerando proposta HITL para confirmação do usuário.',
    palavrasChave: [
      'criar lançamento',
      'novo lançamento',
      'registrar despesa',
      'registrar receita',
      'adicionar gasto',
      'gastei',
      'paguei',
      'parcela',
      'recorrente',
      'transferência',
      'proposta',
    ],
    tipo: 'escrita',
    argumentos:
      '{ contaId, categoriaId, tipo, descricao, valorCents, data, dataVencimento?, contaDestinoId, jaPago?, repeticao?, quantidadeRepeticoes?, modoValorParcelado? }',
  },
  {
    id: 'pagar_lancamento',
    area: 'lancamentos',
    titulo: 'Propor pagamento de lançamento',
    descricao:
      'Propõe marcar um lançamento pendente como pago (com data opcional de pagamento), gerando proposta HITL para confirmação do usuário.',
    palavrasChave: [
      'pagar lançamento',
      'marcar como pago',
      'quitar conta',
      'confirmar pagamento',
      'paguei a conta',
      'lançamento pendente',
      'proposta',
    ],
    tipo: 'escrita',
    argumentos: '{ lancamentoId, pagoEm?: YYYY-MM-DD }',
  },
  {
    id: 'listar_contas',
    area: 'contas',
    titulo: 'Listar contas',
    descricao:
      'Lista contas bancárias, carteiras e dinheiro do usuário com saldos disponíveis e projetados.',
    palavrasChave: [
      'contas',
      'conta',
      'saldo da conta',
      'contas bancárias',
      'carteira',
      'saldo disponível',
      'saldo projetado',
    ],
    tipo: 'leitura',
    argumentos: '{}',
  },
  {
    id: 'consultar_extrato_conta',
    area: 'contas',
    titulo: 'Consultar extrato da conta',
    descricao:
      'Extrato de uma conta em uma competência ou período: saldo anterior, movimentações, entradas, saídas e saldo final.',
    palavrasChave: [
      'extrato',
      'extrato da conta',
      'extrato bancário',
      'movimentações',
      'movimentação',
      'saldo anterior',
      'saldo final',
      'conta',
      'lançamentos da conta',
    ],
    tipo: 'leitura',
    argumentos: '{ contaId, mes?: "YYYY-MM" }',
  },
  {
    id: 'listar_cartoes',
    area: 'cartoes_faturas',
    titulo: 'Listar cartões',
    descricao:
      'Lista os cartões de crédito do usuário com limite utilizado/disponível e resumo da fatura atual.',
    palavrasChave: [
      'cartões',
      'cartão',
      'cartão de crédito',
      'limite',
      'limite disponível',
      'fatura atual',
      'cartões de crédito',
    ],
    tipo: 'leitura',
    argumentos: '{}',
  },
  {
    id: 'consultar_fatura',
    area: 'cartoes_faturas',
    titulo: 'Consultar fatura do cartão',
    descricao:
      'Detalhes e itens de uma fatura de cartão de crédito em uma competência, incluindo total, pago e pendente.',
    palavrasChave: [
      'fatura',
      'fatura do cartão',
      'itens da fatura',
      'compra no cartão',
      'compras do cartão',
      'cartão',
      'cartão de crédito',
      'pendente',
    ],
    tipo: 'leitura',
    argumentos: '{ cartaoId, competencia?: "YYYY-MM" }',
  },
  {
    id: 'pagar_fatura',
    area: 'cartoes_faturas',
    titulo: 'Propor pagamento de fatura',
    descricao:
      'Propõe o pagamento integral de uma fatura de cartão de crédito com atenção reforçada, gerando proposta HITL para confirmação do usuário.',
    palavrasChave: [
      'pagar fatura',
      'pagamento de fatura',
      'quitar fatura',
      'pagar cartão',
      'fatura do cartão',
      'proposta',
    ],
    tipo: 'escrita',
    argumentos: '{ cartaoId, competencia: "YYYY-MM", contaPagamentoId? }',
  },
  {
    id: 'listar_categorias',
    area: 'categorias',
    titulo: 'Listar categorias',
    descricao: 'Lista as categorias de lançamento cadastradas pelo usuário.',
    palavrasChave: [
      'categorias',
      'categoria',
      'categorias de lançamento',
      'classificação',
      'classificação de despesas',
    ],
    tipo: 'leitura',
    argumentos: '{}',
  },
  {
    id: 'consultar_carteira_investimentos',
    area: 'investimentos',
    titulo: 'Consultar carteira de investimentos',
    descricao:
      'Resumo da carteira de investimentos: valor total de mercado e investido, rentabilidade, proventos, posições dos ativos, alocação por classe e por indexador.',
    palavrasChave: [
      'carteira',
      'carteira de investimentos',
      'investimentos',
      'posições',
      'posição',
      'ativos',
      'operações',
      'alocação',
      'alocação por classe',
      'rentabilidade',
      'proventos',
      'patrimônio',
      'renda fixa',
      'renda variável',
      'ações',
      'fii',
      'tesouro direto',
    ],
    tipo: 'leitura',
    argumentos: '{}',
  },
  {
    id: 'consultar_risco_carteira',
    area: 'investimentos',
    titulo: 'Consultar risco da carteira',
    descricao:
      'Relatório quantitativo de risco da carteira: volatilidade, Sharpe, Sortino, VaR/CVaR, max drawdown, beta, HHI, exposição FGC, reserva de emergência, choque de juros, série comparativa e IGP-M acumulado 12 meses.',
    palavrasChave: [
      'risco',
      'risco da carteira',
      'volatilidade',
      'var',
      'cvar',
      'drawdown',
      'max drawdown',
      'sharpe',
      'sortino',
      'beta',
      'hhi',
      'concentração',
      'fgc',
      'reserva de emergência',
      'choque de juros',
      'igp-m',
      'igpm',
      'inflação',
      'acumulado',
      'carteira',
      'igp-m 12 meses',
    ],
    tipo: 'leitura',
    argumentos: '{ janela?: "6m"|"12m"|"24m" }',
  },
  {
    id: 'consultar_indicadores_mercado',
    area: 'investimentos',
    titulo: 'Consultar indicadores de mercado',
    descricao:
      'Série mensal consolidada e acumulado percentual de indicadores de mercado sincronizados. IGP-M e IPCA são variação percentual mensal; CDI e SELIC são taxa percentual diária composta em variação mensal e depois na janela; IBOV e USD/BRL são níveis de preço convertidos em variação percentual mensal. meses[].variacaoPct e acumuladoPct são percentuais (não níveis); níveis de IBOV/USD ficam em nivelInicial/nivelFinal. serieCompleta indica todos os meses solicitados consecutivos presentes e acumulado calculado.',
    palavrasChave: [
      'indicadores',
      'indicadores de mercado',
      'mercado',
      'série de mercado',
      'série',
      'igp-m',
      'igpm',
      'ipca',
      'cdi',
      'selic',
      'ibov',
      'ibovespa',
      'usd_brl',
      'dólar',
      'dolar',
      'câmbio',
      'inflação',
      'índice',
      'indice',
      'acumulado',
      '12 meses',
      'variação',
      'juros',
      'bolsa',
    ],
    tipo: 'leitura',
    argumentos:
      '{ codigo: "IGP_M"|"IPCA"|"CDI"|"SELIC"|"IBOV"|"USD_BRL", meses?: 1..24 }',
  },
  {
    id: 'buscar_capacidades',
    area: 'capacidades',
    titulo: 'Buscar capacidades do sistema',
    descricao:
      'Consulta o catálogo de capacidades do assistente por palavra-chave e retorna as ferramentas/áreas correspondentes, sem dados de negócio.',
    palavrasChave: [
      'capacidades',
      'capacidade',
      'ferramentas',
      'ferramenta',
      'tools',
      'o que você faz',
      'o que o sistema faz',
      'o que é possível fazer',
      'ajuda',
      'áreas',
      'áreas do sistema',
      'buscar capacidades',
    ],
    tipo: 'leitura',
    argumentos: '{ consulta: string }',
  },
];

const STOPWORDS = new Set([
  'a',
  'o',
  'as',
  'os',
  'um',
  'uma',
  'uns',
  'umas',
  'de',
  'do',
  'da',
  'dos',
  'das',
  'em',
  'no',
  'na',
  'nos',
  'nas',
  'ao',
  'aos',
  'e',
  'ou',
  'que',
  'qual',
  'quais',
  'quanto',
  'quantos',
  'quantas',
  'me',
  'meu',
  'meus',
  'minha',
  'minhas',
  'para',
  'por',
  'com',
  'sobre',
  'ultimo',
  'ultimos',
  'ultima',
  'ultimas',
  'mes',
  'meses',
  'ano',
  'anos',
  'este',
  'esta',
  'isso',
  'favor',
  'pode',
  'poderia',
  'saber',
  'quero',
  'preciso',
  'onde',
  'como',
  'quando',
  'tem',
  'tenho',
  'ha',
  'ja',
]);

function normalizarSemAcento(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/** Normaliza caixa, acentos e pontuação preservando palavras separadas por espaço. */
export function normalizarTexto(texto: string): string {
  return normalizarSemAcento(texto)
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Tokens relevantes (sem stopwords) para a busca determinística. */
export function tokenizarTexto(texto: string): string[] {
  const normalizado = normalizarTexto(texto);
  if (normalizado.length === 0) return [];
  return normalizado
    .split(' ')
    .filter((token) => token.length >= 2 && !STOPWORDS.has(token));
}

interface IndiceCapacidade {
  readonly capacidade: CapacidadeSistema;
  readonly ordem: number;
  readonly idTokens: ReadonlySet<string>;
  readonly tituloTokens: ReadonlySet<string>;
  readonly descricaoTokens: ReadonlySet<string>;
  readonly areaTokens: ReadonlySet<string>;
  readonly palavraTokens: ReadonlySet<string>;
  readonly frases: readonly string[];
}

function tokensDe(texto: string): Set<string> {
  const normalizado = normalizarTexto(texto);
  if (normalizado.length === 0) return new Set();
  return new Set(normalizado.split(' ').filter((token) => token.length >= 2));
}

function construirIndice(
  capacidade: CapacidadeSistema,
  ordem: number,
): IndiceCapacidade {
  const palavraTokens = new Set<string>();
  const frases: string[] = [];
  for (const palavra of capacidade.palavrasChave) {
    const frase = normalizarTexto(palavra);
    if (frase.length > 0) frases.push(frase);
    for (const token of tokensDe(palavra)) {
      if (!STOPWORDS.has(token)) palavraTokens.add(token);
    }
  }
  return {
    capacidade,
    ordem,
    idTokens: tokensDe(capacidade.id.replace(/_/g, ' ')),
    tituloTokens: tokensDe(capacidade.titulo),
    descricaoTokens: tokensDe(capacidade.descricao),
    areaTokens: tokensDe(
      `${capacidade.area} ${NOME_AREA_CAPACIDADE[capacidade.area]}`,
    ),
    palavraTokens,
    frases,
  };
}

const INDICE_CAPACIDADES: readonly IndiceCapacidade[] = CAPACIDADES_SISTEMA.map(
  (capacidade, ordem) => construirIndice(capacidade, ordem),
);

function contemFrase(consultaNormalizada: string, frase: string): boolean {
  if (frase.length === 0) return false;
  return ` ${consultaNormalizada} `.includes(` ${frase} `);
}

/**
 * Busca determinística no catálogo: normaliza maiúsculas/acentos, pontua por
 * tokens e sinônimos/frases e retorna entradas ordenadas por relevância.
 * Consulta sem correspondência (ou vazia) retorna lista vazia.
 */
export function buscarCapacidades(
  consulta: string,
  limite = 6,
): ResultadoBuscaCapacidade[] {
  const consultaNormalizada = normalizarTexto(consulta);
  if (consultaNormalizada.length === 0) return [];
  const tokens = [...new Set(tokenizarTexto(consulta))];
  if (tokens.length === 0) return [];

  const resultados: Array<ResultadoBuscaCapacidade & { ordem: number }> = [];

  for (const indice of INDICE_CAPACIDADES) {
    const termos = new Set<string>();
    let pontuacao = 0;

    for (const token of tokens) {
      if (indice.palavraTokens.has(token)) {
        pontuacao += 3;
        termos.add(token);
      } else if (indice.idTokens.has(token) || indice.tituloTokens.has(token)) {
        pontuacao += 2;
        termos.add(token);
      } else if (
        indice.descricaoTokens.has(token) ||
        indice.areaTokens.has(token)
      ) {
        pontuacao += 1;
        termos.add(token);
      }
    }

    for (const frase of indice.frases) {
      if (contemFrase(consultaNormalizada, frase)) {
        pontuacao += 4;
        termos.add(frase);
      }
    }

    if (pontuacao > 0) {
      resultados.push({
        capacidade: indice.capacidade,
        pontuacao,
        termosCorrespondidos: [...termos],
        ordem: indice.ordem,
      });
    }
  }

  resultados.sort((a, b) => b.pontuacao - a.pontuacao || a.ordem - b.ordem);
  const limiteEfetivo = Math.max(0, Math.trunc(limite));
  return resultados
    .slice(0, limiteEfetivo)
    .map(({ ordem: _ordem, ...resultado }) => resultado);
}

/** Mapa compacto de áreas e capacidades gerado a partir do catálogo. */
export function gerarMapaCapacidadesCompacto(): string {
  const linhas = ['Mapa de áreas e capacidades do sistema:'];
  for (const area of ORDEM_AREAS_CAPACIDADE) {
    const capacidades = CAPACIDADES_SISTEMA.filter((c) => c.area === area);
    if (capacidades.length === 0) continue;
    const lista = capacidades.map((c) => `${c.id} (${c.tipo})`).join(', ');
    linhas.push(`- ${NOME_AREA_CAPACIDADE[area]}: ${lista}`);
  }
  return linhas.join('\n');
}

/** Bloco injetado no system prompt com as capacidades relacionadas à mensagem. */
export function montarBlocoCapacidadesRelacionadas(
  consulta: string,
  limite = 6,
): string {
  const linhas = ['Capacidades do sistema relacionadas a este pedido:'];
  const relacionadas = buscarCapacidades(consulta, limite);
  if (relacionadas.length === 0) {
    linhas.push(
      '- Nenhuma capacidade correspondente direta; consulte o mapa de áreas/capacidades e use buscar_capacidades se necessário. Se o pedido estiver fora do escopo financeiro/familiar, recuse educadamente.',
    );
    return linhas.join('\n');
  }
  for (const { capacidade } of relacionadas) {
    linhas.push(
      `- ${capacidade.id} (área: ${NOME_AREA_CAPACIDADE[capacidade.area]}, tipo: ${capacidade.tipo}) — argumentos: ${capacidade.argumentos}`,
    );
  }
  return linhas.join('\n');
}
