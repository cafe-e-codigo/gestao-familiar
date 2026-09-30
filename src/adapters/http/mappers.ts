/**
 * Mapeadores da borda (§5.1-4): resultado do caso de uso → DTO do contrato.
 * Nomes de contrato importados com sufixo `Dto` para não colidir com as
 * entidades; cada função é verificada estruturalmente pelo TypeScript — divergir
 * do `z.infer` do contracts quebra a build.
 */
import type {
  Categoria as CategoriaDto,
  Conta as ContaDto,
  LancamentoLista as LancamentoDto,
  Resumo as ResumoDto,
} from "@orcamento-familiar/contracts";
import type {
  Categoria,
  ContaComSaldos,
  LinhaLancamentoLista,
  ResumoDoMes,
} from "../../application";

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
});

export const paraLancamento = (linha: LinhaLancamentoLista): LancamentoDto => ({
  id: linha.id,
  tipo: linha.tipo,
  descricao: linha.descricao,
  valorCents: linha.valorCents,
  data: linha.data,
  status: linha.status,
  pagoEm: linha.pagoEm,
  conta: linha.conta,
  contaDestino: linha.contaDestino,
  categoria: linha.categoria,
});

/** Shape P0 do resumo — divergiu do contrato? erro de tipo aqui (§8). */
export const paraResumo = (resumo: ResumoDoMes): ResumoDto => resumo;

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
