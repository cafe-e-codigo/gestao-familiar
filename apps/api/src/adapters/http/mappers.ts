/**
 * Mapeadores da borda (§5.1-4): resultado do caso de uso → DTO do contrato.
 * Nomes de contrato importados com sufixo `Dto` para não colidir com as
 * entidades; cada função é verificada estruturalmente pelo TypeScript — divergir
 * do `z.infer` do contracts quebra a build.
 */
import type {
  Cartao as CartaoDto,
  Categoria as CategoriaDto,
  Conta as ContaDto,
  ExtratoConta as ExtratoContaDto,
  FaturaResumo as FaturaDto,
  LancamentoLista as LancamentoDto,
  Resumo as ResumoDto,
} from "orcamento-familiar-contracts";
import type {
  CartaoComResumo,
  Categoria,
  ContaComSaldos,
  ExtratoContaResultado,
  FaturaDoCartaoDetalhada,
  LinhaLancamentoLista,
  ResumoDoMes,
} from "../../application/index.js";

export const paraCategoria = (categoria: Categoria): CategoriaDto => ({
  id: categoria.id,
  nome: categoria.nome,
  padrao: categoria.padrao,
});

export const paraConta = (conta: ContaComSaldos): ContaDto => ({
  id: conta.conta.id,
  nome: conta.conta.nome,
  tipo: conta.conta.tipo,
  saldoInicialCents: conta.conta.saldoInicial.centavos,
  saldoDisponivelCents: conta.saldoDisponivelCents,
  saldoProjetadoCents: conta.saldoProjetadoCents,
  principal: conta.conta.principal,
});

export const paraExtratoConta = (extrato: ExtratoContaResultado): ExtratoContaDto => ({
  conta: paraConta(extrato.conta),
  periodo: extrato.periodo,
  filtros: extrato.filtros,
  resumo: extrato.resumo,
  movimentos: extrato.movimentos,
});

export const paraLancamento = (linha: LinhaLancamentoLista): LancamentoDto => ({
  id: linha.id,
  tipo: linha.tipo,
  descricao: linha.descricao,
  valorCents: linha.valorCents,
  data: linha.data,
  dataVencimento: linha.dataVencimento ?? linha.data,
  status: linha.status,
  pagoEm: linha.pagoEm,
  conta: linha.conta,
  contaDestino: linha.contaDestino,
  categoria: linha.categoria,
  recorrente: linha.recorrente ?? false,
  parcelaAtual: linha.parcelaAtual ?? null,
  parcelaTotal: linha.parcelaTotal ?? null,
  serieId: linha.serieId ?? null,
  faturaAgrupada: linha.faturaAgrupada ?? null,
});

/** Shape P0 do resumo — divergiu do contrato? erro de tipo aqui (§8). */
export const paraResumo = (resumo: ResumoDoMes): ResumoDto => resumo;

export const paraCartao = (c: CartaoComResumo): CartaoDto => ({
  id: c.cartao.id,
  nome: c.cartao.nome,
  bandeira: c.cartao.bandeira,
  ultimosDigitos: c.cartao.ultimosDigitos,
  limiteCents: c.cartao.limite.centavos,
  diaFechamento: c.cartao.diaFechamento,
  contaPagamentoId: c.cartao.contaPagamentoId,
  contaPagamentoNome: c.contaPagamentoNome,
  limiteUtilizadoCents: c.limiteUtilizadoCents,
  limiteDisponivelCents: c.limiteDisponivelCents,
  faturaAtualCents: c.faturaAtualCents,
  faturaAtualPendenteCents: c.faturaAtualPendenteCents,
  faturaAtualCompetencia: c.faturaAtualCompetencia,
  faturaAtualStatus: c.faturaAtualStatus,
});

export const paraFatura = (f: FaturaDoCartaoDetalhada): FaturaDto => ({
  cartaoId: f.cartaoId,
  competencia: f.competencia,
  status: f.status,
  dataFechamento: f.dataFechamento,
  dataVencimento: f.dataVencimento,
  fechada: f.fechada,
  totalCents: f.totalCents,
  pagoCents: f.pagoCents,
  pendenteCents: f.pendenteCents,
  itens: f.itens.map((item) => ({
    ...paraLancamento(item),
    parcelaAtual: item.parcelaAtual,
    parcelaTotal: item.parcelaTotal,
    cartaoTipo: item.cartaoTipo,
    cartaoFinal: item.cartaoFinal,
  })),
});

/** Envelope de `GET` de lista (§5.4): `{ itens, total, page, pageSize }`. */
export const pagina = <T>(
  itens: T[],
  total: number,
  page: number,
  pageSize: number,
): { itens: T[]; total: number; page: number; pageSize: number } => ({
  itens,
  total,
  page,
  pageSize,
});
