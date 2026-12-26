/**
 * Casos de uso — classes puras com portas no construtor (nenhuma é
 * `@Injectable` — R4/D5; binding via `useFactory` no composition root).
 * Só casos de uso escrevem estado (ADR-07, seam de mutação).
 */
import {
  AutenticacaoFalhouError,
  CATEGORIAS_PADRAO,
  Cartao,
  Categoria,
  Competencia,
  ConflitoDeEstadoError,
  Conta,
  Data,
  Lancamento,
  NOME_USUARIO_PADRAO,
  NaoEncontradoError,
  RegraDeNegocioError,
  avancarMesesData,
  dividirParcelasCents,
} from "../domain/index.js";
import type { Ator } from "./ator.js";
import type {
  AtualizarCartaoCmd,
  AtualizarCategoriaCmd,
  AtualizarContaCmd,
  ConfirmarImportacaoCmd,
  ConfirmarImportacaoExtratoCmd,
  CriarCartaoCmd,
  CriarCategoriaCmd,
  CriarContaCmd,
  EscopoSerie,
  ExtratoContaCmd,
  FormatoExportacaoExtrato,
  ListarLancamentosCmd,
  LoginCmd,
  PrimeiroAcessoCmd,
  RegistrarLancamentoCmd,
} from "./comandos.js";
import type {
  ArquivoExportado,
  AuthGateway,
  CartaoComResumo,
  CartaoRepositorio,
  CategoriaRepositorio,
  Clock,
  ContaComSaldos,
  ContaRepositorio,
  ExportadorExtrato,
  ExtratoContaResultado,
  ExtratorExtrato,
  ExtratorFatura,
  FaturaDoCartao,
  FaturaDoCartaoDetalhada,
  GraficosDoMes,
  ItemExtraidoFatura,
  LancamentoRepositorio,
  LinhaLancamentoLista,
  MapeamentoXlsx,
  Paginacao,
  ResultadoImportacaoExtrato,
  ResultadoImportacaoFatura,
  ResumoDoMes,
} from "./portas.js";

/** Sessão criada — o adaptador HTTP vira cookie `sessao` (HttpOnly, 7 dias). */
export interface SessaoCriada {
  token: string;
  expiraEm: string;
}

export class AuthCasos {
  constructor(
    private readonly gateway: AuthGateway,
    private readonly relogio: Clock,
  ) {}

  async status(): Promise<{ configurado: boolean }> {
    return { configurado: await this.gateway.configurado() };
  }

  /** One-shot INC-7: usuário + 8 categorias na MESMA transação + login automático (SPEC-UI §2.4). */
  async primeiroAcesso(cmd: PrimeiroAcessoCmd): Promise<SessaoCriada> {
    await this.gateway.criarUsuarioComCategorias(
      NOME_USUARIO_PADRAO,
      cmd.senha,
      CATEGORIAS_PADRAO,
    );
    const sessao = await this.gateway.login(NOME_USUARIO_PADRAO, cmd.senha);
    if (sessao === null) {
      throw new AutenticacaoFalhouError();
    }
    return { token: sessao.token, expiraEm: sessao.expiraEm };
  }

  async login(cmd: LoginCmd): Promise<SessaoCriada> {
    const sessao = await this.gateway.login(cmd.usuario, cmd.senha);
    if (sessao === null) {
      throw new AutenticacaoFalhouError();
    }
    return { token: sessao.token, expiraEm: sessao.expiraEm };
  }

  /** Usado pelo guard: 401 genérico quando não há sessão válida. */
  async verificarSessao(token: string): Promise<Ator> {
    const sessao = await this.gateway.sessao(token);
    if (sessao === null) {
      throw new AutenticacaoFalhouError("sessão expirada ou inválida");
    }
    return { usuarioId: sessao.usuarioId };
  }

  async sessao(token: string): Promise<{ autenticado: true }> {
    await this.verificarSessao(token);
    return { autenticado: true };
  }

  async logout(token: string): Promise<void> {
    await this.gateway.logout(token);
  }

  /** Instante "agora" para o adaptador de cookie (`expires`). */
  agora(): string {
    return this.relogio.agora();
  }
}

export interface PreviaImportacaoExtratoResultado {
  arquivoHash: string;
  arquivoNome: string;
  fonte: "ofx" | "csv" | "xlsx";
  totalLidos: number;
  totalDuplicados: number;
  totalConciliaveis: number;
  totalFaturasCartao: number;
  saldoExtratoCents: number | null;
  itens: Array<{
    chaveDedup: string;
    data: string;
    tipo: "entrada" | "saida";
    descricao: string;
    valorCents: number;
    categoriaSugeridaId: number;
    duplicado: boolean;
    classificacao: "novo" | "duplicado" | "possivel_duplicata_manual" | "pagamento_fatura";
    matchExistente: {
      id: number;
      descricao: string;
      data: string;
      valorCents: number;
      status: "pago" | "pendente";
    } | null;
    matchFatura: {
      cartaoId: number;
      cartaoNome: string;
      competencia: string;
      valorCents: number;
      paga: boolean;
    } | null;
  }>;
}

export class ContasCasos {
  constructor(
    private readonly contas: ContaRepositorio,
    private readonly relogio: Clock,
    private readonly exportador?: ExportadorExtrato,
    private readonly extrator?: ExtratorExtrato,
    private readonly categorias?: CategoriaRepositorio,
  ) {}

  private fimMesAtual(): string {
    return Competencia.de(this.relogio.hoje().slice(0, 7)).fim().toString();
  }

  async listar(ator: Ator, paginacao: Paginacao): Promise<{ itens: ContaComSaldos[]; total: number }> {
    return this.contas.listar(ator.usuarioId, paginacao, this.fimMesAtual());
  }

  async criar(ator: Ator, cmd: CriarContaCmd): Promise<ContaComSaldos> {
    const conta = Conta.criar(
      {
        usuarioId: ator.usuarioId,
        nome: cmd.nome,
        tipo: cmd.tipo,
        saldoInicialCents: cmd.saldoInicialCents,
        principal: cmd.principal,
      },
      this.relogio.agora(),
    );
    const id = await this.contas.inserir(conta);
    const criada = await this.contas.buscar(ator.usuarioId, id, this.fimMesAtual());
    if (criada === null) throw new NaoEncontradoError("Conta");
    return criada;
  }

  async atualizar(ator: Ator, cmd: AtualizarContaCmd): Promise<ContaComSaldos> {
    const atual = await this.contas.buscar(ator.usuarioId, cmd.id, this.fimMesAtual());
    if (atual === null) throw new NaoEncontradoError("Conta");
    const editada = atual.conta.editar(
      {
        nome: cmd.nome,
        tipo: cmd.tipo,
        saldoInicialCents: cmd.saldoInicialCents,
        principal: cmd.principal,
      },
      this.relogio.agora(),
    );
    await this.contas.atualizar(editada);
    const depois = await this.contas.buscar(ator.usuarioId, cmd.id, this.fimMesAtual());
    if (depois === null) throw new NaoEncontradoError("Conta");
    return depois;
  }

  async remover(ator: Ator, id: number): Promise<void> {
    await this.contas.remover(ator.usuarioId, id);
  }

  async extrato(ator: Ator, cmd: ExtratoContaCmd): Promise<ExtratoContaResultado> {
    let modo: "mes" | "periodo";
    let m: string | null;
    let dataInicio: string;
    let dataFim: string;

    if (cmd.dataInicio !== undefined && cmd.dataFim !== undefined) {
      modo = "periodo";
      m = null;
      dataInicio = cmd.dataInicio;
      dataFim = cmd.dataFim;
    } else {
      modo = "mes";
      m = cmd.m ?? this.relogio.hoje().slice(0, 7);
      const comp = Competencia.de(m);
      dataInicio = comp.inicio().toString();
      dataFim = comp.fim().toString();
    }

    if (dataInicio > dataFim) {
      throw new RegraDeNegocioError("dataFim deve ser maior ou igual a dataInicio");
    }

    const status = cmd.status ?? "todos";
    const bruto = await this.contas.extrato({
      ownerId: ator.usuarioId,
      contaId: cmd.contaId,
      dataInicio,
      dataFim,
      status,
      tipo: cmd.tipo,
    });
    if (bruto === null) throw new NaoEncontradoError("Conta");

    let saldo = bruto.saldoAnteriorCents;
    let totalEntradasCents = 0;
    let totalSaidasCents = 0;

    const movimentos = bruto.movimentos.map((mov) => {
      saldo += mov.valorAssinadoCents;
      if (mov.valorAssinadoCents > 0) {
        totalEntradasCents += mov.valorAssinadoCents;
      } else {
        totalSaidasCents += Math.abs(mov.valorAssinadoCents);
      }
      return {
        ...mov,
        saldoAposCents: saldo,
      };
    });

    return {
      conta: bruto.conta,
      periodo: { modo, m, dataInicio, dataFim },
      filtros: { status, tipo: cmd.tipo ?? null },
      resumo: {
        saldoAnteriorCents: bruto.saldoAnteriorCents,
        totalEntradasCents,
        totalSaidasCents,
        resultadoPeriodoCents: totalEntradasCents - totalSaidasCents,
        saldoFinalCents: saldo,
        quantidadeMovimentos: movimentos.length,
      },
      movimentos,
    };
  }

  async exportarExtrato(
    ator: Ator,
    cmd: ExtratoContaCmd,
    formato: FormatoExportacaoExtrato,
  ): Promise<ArquivoExportado> {
    if (!this.exportador) {
      throw new RegraDeNegocioError("Exportador de extrato indisponível");
    }
    const extrato = await this.extrato(ator, cmd);
    return this.exportador.exportar(extrato, formato, this.relogio.agora());
  }

  async previaImportacaoExtrato(
    ator: Ator,
    contaId: number,
    arquivo: { nome: string; buffer: Buffer },
  ): Promise<PreviaImportacaoExtratoResultado> {
    if (!this.extrator || !this.categorias) {
      throw new RegraDeNegocioError("Importador de extrato indisponível");
    }
    const conta = await this.contas.buscar(ator.usuarioId, contaId);
    if (conta === null) throw new NaoEncontradoError("Conta");

    const extraido = await this.extrator.extrair({
      arquivoNome: arquivo.nome,
      buffer: arquivo.buffer,
    });
    const datas = extraido.itens.map((i) => i.data).sort();
    const minData = datas[0]!;
    const maxData = datas[datas.length - 1]!;

    const [existentes, candidatos, catsResp] = await Promise.all([
      this.contas.chavesDedupExistentes(
        ator.usuarioId,
        extraido.itens.map((i) => i.chaveDedup),
      ),
      this.contas.listarCandidatosConciliacao(ator.usuarioId, contaId, minData, maxData),
      this.categorias.listar(ator.usuarioId, { page: 1, pageSize: 100 }),
    ]);

    const cats = catsResp.itens;
    const catEntrada =
      cats.find((c) => c.nome.toLowerCase() === "renda")?.id ?? cats[0]?.id ?? 1;
    const catSaida =
      cats.find((c) => c.nome.toLowerCase() === "outros")?.id ?? cats[0]?.id ?? 1;

    const diffDias = (a: string, b: string): number =>
      Math.round(Math.abs(Date.parse(`${a}T12:00:00Z`) - Date.parse(`${b}T12:00:00Z`)) / 86_400_000);
    const norm = (s: string): string =>
      s
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toUpperCase();

    const lancamentosUsados = new Set<number>();
    const faturasUsadas = new Set<string>();

    let totalDuplicados = 0;
    let totalConciliaveis = 0;
    let totalFaturasCartao = 0;

    const itens = extraido.itens.map((i) => {
      const categoriaSugeridaId = i.tipo === "entrada" ? catEntrada : catSaida;
      const duplicado = existentes.has(i.chaveDedup);
      if (duplicado) {
        totalDuplicados += 1;
        return {
          ...i,
          categoriaSugeridaId,
          duplicado: true,
          classificacao: "duplicado" as const,
          matchExistente: null,
          matchFatura: null,
        };
      }

      if (i.tipo === "saida") {
        const descNorm = norm(i.descricao);
        const faturaMatch = candidatos.faturas.find((f) => {
          const chaveFat = `${f.cartaoId}:${f.competencia}`;
          if (faturasUsadas.has(chaveFat)) return false;
          const dataRef = f.pagoEm ? f.pagoEm.slice(0, 10) : f.dataVencimento;
          const pertoDaData = dataRef !== null && diffDias(i.data, dataRef) <= 7;
          if (!pertoDaData) return false;
          if (f.totalCents === i.valorCents) return true;
          const pareceFatura =
            descNorm.includes("FATURA") ||
            norm(f.cartaoNome)
              .split(/\s+/)
              .some((parte) => parte.length >= 4 && descNorm.includes(parte));
          const diferencaRelativa = Math.abs(f.totalCents - i.valorCents) / Math.max(1, f.totalCents);
          return pareceFatura && diferencaRelativa <= 0.05;
        });

        if (faturaMatch) {
          faturasUsadas.add(`${faturaMatch.cartaoId}:${faturaMatch.competencia}`);
          totalFaturasCartao += 1;
          return {
            ...i,
            categoriaSugeridaId,
            duplicado: false,
            classificacao: "pagamento_fatura" as const,
            matchExistente: null,
            matchFatura: {
              cartaoId: faturaMatch.cartaoId,
              cartaoNome: faturaMatch.cartaoNome,
              competencia: faturaMatch.competencia,
              valorCents: faturaMatch.totalCents,
              paga: faturaMatch.paga,
            },
          };
        }
      }

      const candidatosManuais = candidatos.lancamentos
        .filter((l) => {
          if (lancamentosUsados.has(l.id)) return false;
          if (l.tipo !== i.tipo || l.valorCents !== i.valorCents) return false;
          const distData = diffDias(i.data, l.data);
          const distPago = l.pagoEm ? diffDias(i.data, l.pagoEm.slice(0, 10)) : distData;
          return Math.min(distData, distPago) <= 5;
        })
        .sort((a, b) => diffDias(i.data, a.data) - diffDias(i.data, b.data));

      const matchManual = candidatosManuais[0];
      if (matchManual) {
        lancamentosUsados.add(matchManual.id);
        totalConciliaveis += 1;
        return {
          ...i,
          categoriaSugeridaId,
          duplicado: false,
          classificacao: "possivel_duplicata_manual" as const,
          matchExistente: {
            id: matchManual.id,
            descricao: matchManual.descricao,
            data: matchManual.data,
            valorCents: matchManual.valorCents,
            status: matchManual.pagoEm !== null ? ("pago" as const) : ("pendente" as const),
          },
          matchFatura: null,
        };
      }

      return {
        ...i,
        categoriaSugeridaId,
        duplicado: false,
        classificacao: "novo" as const,
        matchExistente: null,
        matchFatura: null,
      };
    });

    return {
      arquivoHash: extraido.arquivoHash,
      arquivoNome: arquivo.nome,
      fonte: extraido.fonte,
      totalLidos: itens.length,
      totalDuplicados,
      totalConciliaveis,
      totalFaturasCartao,
      saldoExtratoCents: extraido.saldoExtratoCents,
      itens,
    };
  }

  async confirmarImportacaoExtrato(
    ator: Ator,
    contaId: number,
    cmd: ConfirmarImportacaoExtratoCmd,
  ): Promise<ResultadoImportacaoExtrato> {
    const conta = await this.contas.buscar(ator.usuarioId, contaId);
    if (conta === null) throw new NaoEncontradoError("Conta");

    return this.contas.confirmarImportacaoExtrato({
      ownerId: ator.usuarioId,
      contaId,
      arquivoHash: cmd.arquivoHash,
      arquivoNome: cmd.arquivoNome,
      fonte: cmd.fonte,
      jaPago: cmd.jaPago,
      agoraIso: this.relogio.agora(),
      itens: cmd.itens,
    });
  }
}

export class CategoriasCasos {
  constructor(
    private readonly categorias: CategoriaRepositorio,
    private readonly relogio: Clock,
  ) {}

  async listar(ator: Ator, paginacao: Paginacao): Promise<{ itens: Categoria[]; total: number }> {
    return this.categorias.listar(ator.usuarioId, paginacao);
  }

  async criar(ator: Ator, cmd: CriarCategoriaCmd): Promise<Categoria> {
    const categoria = Categoria.criar(
      { usuarioId: ator.usuarioId, nome: cmd.nome },
      this.relogio.agora(),
    );
    const id = await this.categorias.inserir(categoria);
    const criada = await this.categorias.buscar(ator.usuarioId, id);
    if (criada === null) throw new NaoEncontradoError("Categoria");
    return criada;
  }

  async atualizar(ator: Ator, cmd: AtualizarCategoriaCmd): Promise<Categoria> {
    const atual = await this.categorias.buscar(ator.usuarioId, cmd.id);
    if (atual === null) throw new NaoEncontradoError("Categoria");
    const editada = atual.editar(cmd.nome, this.relogio.agora());
    await this.categorias.atualizar(editada);
    return editada;
  }

  async remover(ator: Ator, id: number): Promise<void> {
    await this.categorias.remover(ator.usuarioId, id);
  }
}

export class LancamentosCasos {
  constructor(
    private readonly lancamentos: LancamentoRepositorio,
    private readonly contas: ContaRepositorio,
    private readonly categorias: CategoriaRepositorio,
    private readonly relogio: Clock,
  ) {}

  async listar(
    ator: Ator,
    cmd: ListarLancamentosCmd,
  ): Promise<{ itens: LinhaLancamentoLista[]; total: number }> {
    return this.lancamentos.listar({
      ownerId: ator.usuarioId,
      page: cmd.page,
      pageSize: cmd.pageSize,
      ordem: cmd.ordem,
      status: cmd.status,
      tipo: cmd.tipo,
      competencia: cmd.m,
      contaId: cmd.contaId,
      incluirItensCartao: cmd.incluirItensCartao ?? false,
    });
  }

  async criar(ator: Ator, cmd: RegistrarLancamentoCmd): Promise<LinhaLancamentoLista> {
    await this.garantirReferenciasDoDono(ator.usuarioId, cmd);
    const agora = this.relogio.agora();
    const repeticao = cmd.repeticao ?? "unico";

    if (repeticao === "unico") {
      const base = Lancamento.criar({ usuarioId: ator.usuarioId, ...cmd }, agora);
      const lancamento = cmd.jaPago ? base.pagar(agora) : base;
      const id = await this.lancamentos.inserir(lancamento);
      return this.buscarParaLista(ator, id);
    }

    const total = cmd.quantidadeRepeticoes;
    if (total === undefined || !Number.isInteger(total) || total < 2 || total > 120) {
      throw new RegraDeNegocioError("informe a quantidade de vezes (2 a 120)");
    }

    const vencimentoBase = cmd.dataVencimento ?? cmd.data;
    const isRecorrente = repeticao === "recorrente";
    const valoresParcelas = isRecorrente
      ? Array.from({ length: total }, () => cmd.valorCents)
      : (cmd.modoValorParcelado ?? "total") === "parcela"
        ? Array.from({ length: total }, () => cmd.valorCents)
        : dividirParcelasCents(cmd.valorCents, total);

    const serie: Lancamento[] = [];
    for (let i = 0; i < total; i++) {
      const dataLanc = isRecorrente ? avancarMesesData(cmd.data, i).toString() : cmd.data;
      const dataVenc = avancarMesesData(vencimentoBase, i).toString();
      const item = Lancamento.criar(
        {
          usuarioId: ator.usuarioId,
          contaId: cmd.contaId,
          categoriaId: cmd.categoriaId,
          contaDestinoId: cmd.contaDestinoId,
          tipo: cmd.tipo,
          descricao: cmd.descricao,
          valorCents: valoresParcelas[i]!,
          data: dataLanc,
          dataVencimento: dataVenc,
          recorrente: isRecorrente,
          parcelaAtual: i + 1,
          parcelaTotal: total,
        },
        agora,
      );
      serie.push(i === 0 && cmd.jaPago ? item.pagar(agora) : item);
    }

    const ids = await this.lancamentos.inserirVarios(serie);
    return this.buscarParaLista(ator, ids[0]!);
  }

  async atualizar(
    ator: Ator,
    id: number,
    cmd: RegistrarLancamentoCmd,
    escopo: EscopoSerie = "unico",
  ): Promise<LinhaLancamentoLista> {
    const atual = await this.lancamentos.buscar(ator.usuarioId, id);
    if (atual === null) throw new NaoEncontradoError("Lançamento");
    await this.garantirReferenciasDoDono(ator.usuarioId, cmd);
    const editado = atual.editar({ usuarioId: ator.usuarioId, ...cmd }, this.relogio.agora());
    if (escopo === "proximos" && atual.serieId !== null) {
      await this.lancamentos.atualizarSerieProximos(ator.usuarioId, atual, editado);
    } else {
      await this.lancamentos.atualizar(editado);
    }
    return this.buscarParaLista(ator, id);
  }

  /** Impede IDOR cross-owner ao referenciar conta/categoria/destino de outro usuário. */
  private async garantirReferenciasDoDono(
    ownerId: number,
    cmd: RegistrarLancamentoCmd,
  ): Promise<void> {
    const [conta, categoria, destino] = await Promise.all([
      this.contas.buscar(ownerId, cmd.contaId),
      this.categorias.buscar(ownerId, cmd.categoriaId),
      cmd.contaDestinoId !== null
        ? this.contas.buscar(ownerId, cmd.contaDestinoId)
        : Promise.resolve(null),
    ]);
    if (conta === null || categoria === null) {
      throw new NaoEncontradoError("Conta ou categoria");
    }
    if (cmd.contaDestinoId !== null && destino === null) {
      throw new NaoEncontradoError("Conta de destino");
    }
  }

  async remover(ator: Ator, id: number, escopo: EscopoSerie = "unico"): Promise<void> {
    const atual = await this.lancamentos.buscar(ator.usuarioId, id);
    if (atual === null) throw new NaoEncontradoError("Lançamento");
    atual.garantirExclusivel();
    if (escopo === "proximos" && atual.serieId !== null) {
      await this.lancamentos.removerSerieProximos(ator.usuarioId, atual);
      return;
    }
    await this.lancamentos.remover(ator.usuarioId, id);
  }

  async pagar(
    ator: Ator,
    id: number,
    pagoEmDia?: string,
  ): Promise<LinhaLancamentoLista> {
    return this.transicao(ator, id, (l, agora) => l.pagar(agora, pagoEmDia));
  }

  async desfazerPagamento(ator: Ator, id: number): Promise<LinhaLancamentoLista> {
    return this.transicao(ator, id, (l, agora) => l.desfazerPagamento(agora));
  }

  private async transicao(
    ator: Ator,
    id: number,
    aplicar: (lancamento: Lancamento, agoraIso: string) => Lancamento,
  ): Promise<LinhaLancamentoLista> {
    const atual = await this.lancamentos.buscar(ator.usuarioId, id);
    if (atual === null) throw new NaoEncontradoError("Lançamento");
    const transicionado = aplicar(atual, this.relogio.agora());
    await this.lancamentos.atualizar(transicionado);
    return this.buscarParaLista(ator, id);
  }

  private async buscarParaLista(ator: Ator, id: number): Promise<LinhaLancamentoLista> {
    const linha = await this.lancamentos.buscarParaLista(ator.usuarioId, id);
    if (linha === null) throw new NaoEncontradoError("Lançamento");
    return linha;
  }
}

/** `GET /relatorios/resumo` — leitura pura (§8); sem `m`, o mês vem do Clock. */
export class RelatoriosCasos {
  constructor(
    private readonly lancamentos: LancamentoRepositorio,
    private readonly relogio: Clock,
  ) {}

  async resumo(ator: Ator, m?: string, contaId?: number): Promise<ResumoDoMes> {
    const hoje = this.relogio.hoje();
    const competencia = m === undefined ? Data.de(hoje).competencia() : Competencia.de(m);
    return this.lancamentos.resumo(ator.usuarioId, competencia.toString(), hoje, contaId);
  }

  async graficos(ator: Ator, m?: string, contaId?: number): Promise<GraficosDoMes> {
    const hoje = this.relogio.hoje();
    const competencia = m === undefined ? Data.de(hoje).competencia() : Competencia.de(m);
    return this.lancamentos.graficos(ator.usuarioId, competencia.toString(), contaId);
  }
}

export interface ItemPreviaComSugestao extends ItemExtraidoFatura {
  categoriaSugeridaId: number | null;
  duplicado: boolean;
  atualizavel: boolean;
}

export interface ItemParaConciliacao {
  chaveDedup: string;
  data: string;
  descricao: string;
  valorCents: number;
  parcelaAtual: number | null;
  parcelaTotal: number | null;
}

export function normalizarDescricaoConciliacao(desc: string): string {
  return desc
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\b(?:parcela\s*)?\d{1,2}\s*(?:\/|de)\s*\d{1,2}\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export interface IndiceConciliacao<T> {
  porChave: Map<string, T[]>;
  porAssinatura: Map<string, T[]>;
}

export function calcularJanelaDatas(
  itens: ReadonlyArray<{ data: string }>,
): { minData: string; maxData: string } | undefined {
  if (itens.length === 0) return undefined;
  let minData = itens[0]!.data;
  let maxData = itens[0]!.data;
  for (let i = 1; i < itens.length; i += 1) {
    const d = itens[i]!.data;
    if (d < minData) minData = d;
    if (d > maxData) maxData = d;
  }
  return { minData, maxData };
}

export function criarIndiceConciliacao<
  T extends {
    id: number;
    chaveDedup: string | null;
    data: string;
    descricao: string;
    valorCents: number;
    parcelaAtual: number | null;
    parcelaTotal: number | null;
  },
>(existentes: T[]): IndiceConciliacao<T> {
  const porChave = new Map<string, T[]>();
  const porAssinatura = new Map<string, T[]>();
  for (const e of existentes) {
    if (e.chaveDedup !== null) {
      const lista = porChave.get(e.chaveDedup) ?? [];
      lista.push(e);
      porChave.set(e.chaveDedup, lista);
    }
    const chaveAss = `${e.data}|${e.valorCents}|${normalizarDescricaoConciliacao(e.descricao)}`;
    const listaAss = porAssinatura.get(chaveAss) ?? [];
    listaAss.push(e);
    porAssinatura.set(chaveAss, listaAss);
  }
  return { porChave, porAssinatura };
}

export function conciliarItemExistente<T extends {
  id: number;
  chaveDedup: string | null;
  data: string;
  descricao: string;
  valorCents: number;
  parcelaAtual: number | null;
  parcelaTotal: number | null;
}>(
  item: ItemParaConciliacao,
  existentesOuIndice: T[] | IndiceConciliacao<T>,
  usados: Set<number>,
): T | undefined {
  const indice = Array.isArray(existentesOuIndice)
    ? criarIndiceConciliacao(existentesOuIndice)
    : existentesOuIndice;

  const candidatosChave = indice.porChave.get(item.chaveDedup);
  if (candidatosChave) {
    const porChave = candidatosChave.find((e) => !usados.has(e.id));
    if (porChave) {
      usados.add(porChave.id);
      return porChave;
    }
  }

  const chaveAss = `${item.data}|${item.valorCents}|${normalizarDescricaoConciliacao(item.descricao)}`;
  const candidatosAss = indice.porAssinatura.get(chaveAss);
  if (!candidatosAss) return undefined;

  const porAssinatura = candidatosAss.find(
    (e) =>
      !usados.has(e.id) &&
      ((e.parcelaAtual === item.parcelaAtual && e.parcelaTotal === item.parcelaTotal) ||
        e.parcelaAtual === null),
  );
  if (porAssinatura) {
    usados.add(porAssinatura.id);
  }
  return porAssinatura;
}

export interface PreviaImportacaoResultado {
  arquivoHash: string;
  arquivoNome: string;
  fonte: "pdf" | "xlsx" | "csv";
  competencia: string;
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
  itens: ItemPreviaComSugestao[];
  totalCents: number;
  qtdDuplicados: number;
}

const PALAVRAS_CATEGORIA: ReadonlyArray<{ termo: RegExp; categoria: string }> = [
  { termo: /(ifood|restaurante|lanch|cafe|padaria|supermercado|mercado|atacad|pizza|burger|acai)/i, categoria: "Alimentação" },
  { termo: /(uber|99|posto|combustivel|gasolina|estacionamento|pedagio|metro|onibus|passagem)/i, categoria: "Transporte" },
  { termo: /(farmacia|drogaria|hospital|clinica|medico|odonto|exame|saude|unimed)/i, categoria: "Saúde" },
  { termo: /(netflix|spotify|amazon|prime|disney|hbo|max|youtube|apple|google|icloud|assinatura|internet|vivo|claro|tim)/i, categoria: "Assinaturas" },
  { termo: /(aluguel|condominio|energia|luz|agua|gas|iptu|leroy|construcao|moveis)/i, categoria: "Moradia" },
];

export function calcularDataFechamento(
  competencia: string,
  diaFechamento: number,
  dataVencimento: string | null,
): string {
  const [anoStr, mesStr] = competencia.split("-");
  const ano = Number(anoStr);
  const mes = Number(mesStr);
  const ultimoDia = (a: number, m: number): number => new Date(Date.UTC(a, m, 0)).getUTCDate();
  const pad2 = (n: number): string => String(n).padStart(2, "0");

  let anoFech = ano;
  let mesFech = mes;
  const vencimento = dataVencimento?.trim() ?? "";
  if (vencimento !== "") {
    const competenciaVencimento = vencimento.slice(0, 7);
    const diaVenc = Number(vencimento.slice(8, 10));
    const vencimentoNoMesmoMes = competenciaVencimento === competencia;
    const vencimentoEmMesPosterior = competenciaVencimento > competencia;
    if (
      !vencimentoEmMesPosterior &&
      (vencimentoNoMesmoMes ? diaFechamento >= diaVenc : true)
    ) {
      if (mes === 1) {
        anoFech = ano - 1;
        mesFech = 12;
      } else {
        mesFech = mes - 1;
      }
    }
  }
  const diaFechEfetivo = Math.min(diaFechamento, ultimoDia(anoFech, mesFech));
  return `${anoFech}-${pad2(mesFech)}-${pad2(diaFechEfetivo)}`;
}

export class CartoesCasos {
  constructor(
    private readonly cartoes: CartaoRepositorio,
    private readonly contas: ContaRepositorio,
    private readonly categorias: CategoriaRepositorio,
    private readonly extrator: ExtratorFatura,
    private readonly relogio: Clock,
  ) {}

  private competenciaAtual(): string {
    return Data.de(this.relogio.hoje()).competencia().toString();
  }

  private enriquecerFatura(
    fatura: FaturaDoCartao,
    cartao: CartaoComResumo,
  ): FaturaDoCartaoDetalhada {
    const dataFechamento = calcularDataFechamento(
      fatura.competencia,
      cartao.cartao.diaFechamento,
      fatura.dataVencimento,
    );
    const fechada = this.relogio.hoje() > dataFechamento;
    const status = fatura.status === "aberta" && fechada ? "fechada" : fatura.status;
    return {
      ...fatura,
      status,
      dataFechamento,
      dataVencimento: fatura.dataVencimento,
      fechada,
    };
  }

  async listar(ator: Ator, paginacao: Paginacao): Promise<{ itens: CartaoComResumo[]; total: number }> {
    return this.cartoes.listar(ator.usuarioId, paginacao, this.relogio.hoje());
  }

  async criar(ator: Ator, cmd: CriarCartaoCmd): Promise<CartaoComResumo> {
    const conta = await this.contas.buscar(ator.usuarioId, cmd.contaPagamentoId);
    if (conta === null) throw new NaoEncontradoError("Conta de pagamento");

    const cartao = Cartao.criar(
      { usuarioId: ator.usuarioId, ...cmd },
      this.relogio.agora(),
    );
    const id = await this.cartoes.inserir(cartao);
    const criado = await this.cartoes.buscar(ator.usuarioId, id, this.relogio.hoje());
    if (criado === null) throw new NaoEncontradoError("Cartão");
    return criado;
  }

  async atualizar(ator: Ator, cmd: AtualizarCartaoCmd): Promise<CartaoComResumo> {
    const hoje = this.relogio.hoje();
    const atual = await this.cartoes.buscar(ator.usuarioId, cmd.id, hoje);
    if (atual === null) throw new NaoEncontradoError("Cartão");

    const conta = await this.contas.buscar(ator.usuarioId, cmd.contaPagamentoId);
    if (conta === null) throw new NaoEncontradoError("Conta de pagamento");

    const editado = atual.cartao.editar(
      {
        nome: cmd.nome,
        bandeira: cmd.bandeira,
        ultimosDigitos: cmd.ultimosDigitos,
        limiteCents: cmd.limiteCents,
        diaFechamento: cmd.diaFechamento,
        contaPagamentoId: cmd.contaPagamentoId,
      },
      this.relogio.agora(),
    );
    await this.cartoes.atualizar(editado);
    const depois = await this.cartoes.buscar(ator.usuarioId, cmd.id, hoje);
    if (depois === null) throw new NaoEncontradoError("Cartão");
    return depois;
  }

  async remover(ator: Ator, id: number): Promise<void> {
    await this.cartoes.remover(ator.usuarioId, id);
  }

  async fatura(ator: Ator, cartaoId: number, m?: string): Promise<FaturaDoCartaoDetalhada> {
    const comp = m === undefined ? this.competenciaAtual() : Competencia.de(m).toString();
    const cartao = await this.cartoes.buscar(ator.usuarioId, cartaoId, this.relogio.hoje());
    if (cartao === null) throw new NaoEncontradoError("Cartão");
    const fatura = await this.cartoes.fatura(ator.usuarioId, cartaoId, comp);
    return this.enriquecerFatura(fatura, cartao);
  }

  async pagarFatura(
    ator: Ator,
    cartaoId: number,
    m: string,
    contaPagamentoId?: number,
  ): Promise<FaturaDoCartaoDetalhada> {
    const comp = Competencia.de(m).toString();
    const cartao = await this.cartoes.buscar(ator.usuarioId, cartaoId, this.relogio.hoje());
    if (cartao === null) throw new NaoEncontradoError("Cartão");

    if (contaPagamentoId !== undefined) {
      const conta = await this.contas.buscar(ator.usuarioId, contaPagamentoId);
      if (conta === null) throw new NaoEncontradoError("Conta de pagamento");
    }

    const alteradas = await this.cartoes.pagarFatura(
      ator.usuarioId,
      cartaoId,
      comp,
      this.relogio.agora(),
      contaPagamentoId,
    );
    if (alteradas === 0) {
      throw new ConflitoDeEstadoError("Não há lançamentos pendentes nesta fatura");
    }
    const fatura = await this.cartoes.fatura(ator.usuarioId, cartaoId, comp);
    return this.enriquecerFatura(fatura, cartao);
  }

  async desfazerPagamentoFatura(
    ator: Ator,
    cartaoId: number,
    m: string,
  ): Promise<FaturaDoCartaoDetalhada> {
    const comp = Competencia.de(m).toString();
    const cartao = await this.cartoes.buscar(ator.usuarioId, cartaoId, this.relogio.hoje());
    if (cartao === null) throw new NaoEncontradoError("Cartão");

    const alteradas = await this.cartoes.desfazerPagamentoFatura(
      ator.usuarioId,
      cartaoId,
      comp,
      this.relogio.agora(),
    );
    if (alteradas === 0) {
      throw new ConflitoDeEstadoError("Esta fatura não possui lançamentos pagos");
    }
    const fatura = await this.cartoes.fatura(ator.usuarioId, cartaoId, comp);
    return this.enriquecerFatura(fatura, cartao);
  }

  async previaImportacao(
    ator: Ator,
    cartaoId: number,
    opcoes: {
      competencia: string;
      arquivoNome: string;
      buffer: Buffer;
      senhaPdf?: string;
      mapeamento?: MapeamentoXlsx;
    },
  ): Promise<PreviaImportacaoResultado> {
    const comp = Competencia.de(opcoes.competencia).toString();
    const cartao = await this.cartoes.buscar(ator.usuarioId, cartaoId, this.relogio.hoje());
    if (cartao === null) throw new NaoEncontradoError("Cartão");

    const extraido = await this.extrator.extrair({
      cartaoId,
      competencia: comp,
      arquivoNome: opcoes.arquivoNome,
      buffer: opcoes.buffer,
      senhaPdf: opcoes.senhaPdf,
      mapeamento: opcoes.mapeamento,
    });

    const competenciaEfetiva = extraido.dataVencimentoDetectada
      ? extraido.dataVencimentoDetectada.slice(0, 7)
      : comp;

    const janela = calcularJanelaDatas(extraido.itens);
    const [existentes, listaCats] = await Promise.all([
      janela
        ? this.cartoes.listarItensExistentes(ator.usuarioId, cartaoId, janela)
        : Promise.resolve([]),
      this.categorias.listar(ator.usuarioId, { page: 1, pageSize: 100 }),
    ]);

    const catPorNome = new Map(listaCats.itens.map((c) => [c.nome.toLowerCase(), c.id]));
    const fallbackCatId =
      catPorNome.get("outros") ?? listaCats.itens[0]?.id ?? null;

    const sugerirCategoria = (desc: string): number | null => {
      for (const regra of PALAVRAS_CATEGORIA) {
        if (regra.termo.test(desc)) {
          const id = catPorNome.get(regra.categoria.toLowerCase());
          if (id !== undefined) return id;
        }
      }
      return fallbackCatId;
    };

    const indice = criarIndiceConciliacao(existentes);
    const usados = new Set<number>();
    let totalCents = 0;
    let qtdDuplicados = 0;
    const itens: ItemPreviaComSugestao[] = extraido.itens.map((item) => {
      const existente = conciliarItemExistente(item, indice, usados);
      const duplicado = Boolean(existente);
      const atualizavel = Boolean(
        existente &&
          (existente.faturaCompetencia !== competenciaEfetiva ||
            (extraido.dataVencimentoDetectada !== null &&
              existente.faturaVencimento !== extraido.dataVencimentoDetectada) ||
            (item.cartaoTipo !== null && existente.cartaoTipo !== item.cartaoTipo) ||
            (item.cartaoFinal !== null && existente.cartaoFinal !== item.cartaoFinal) ||
            (item.parcelaAtual !== null && existente.parcelaAtual !== item.parcelaAtual) ||
            (item.parcelaTotal !== null && existente.parcelaTotal !== item.parcelaTotal)),
      );
      if (duplicado) qtdDuplicados += 1;
      totalCents += item.valorCents;
      return {
        ...item,
        categoriaSugeridaId: sugerirCategoria(item.descricao),
        duplicado,
        atualizavel,
      };
    });

    return {
      arquivoHash: extraido.arquivoHash,
      arquivoNome: extraido.arquivoNome,
      fonte: extraido.fonte,
      competencia: competenciaEfetiva,
      dataVencimentoDetectada: extraido.dataVencimentoDetectada,
      abasDisponiveis: extraido.abasDisponiveis,
      colunasDisponiveis: extraido.colunasDisponiveis,
      mapeamentoUsado: extraido.mapeamentoUsado,
      itens,
      totalCents,
      qtdDuplicados,
    };
  }

  async confirmarImportacao(
    ator: Ator,
    cartaoId: number,
    cmd: ConfirmarImportacaoCmd,
  ): Promise<ResultadoImportacaoFatura> {
    const comp = Competencia.de(cmd.competencia).toString();
    const dataVencimento = Data.de(cmd.dataVencimento).toString();
    const cartao = await this.cartoes.buscar(ator.usuarioId, cartaoId, this.relogio.hoje());
    if (cartao === null) throw new NaoEncontradoError("Cartão");

    const catIdsUnicos = [...new Set(cmd.itens.map((i) => i.categoriaId))];
    const categoriasEncontradas = await Promise.all(
      catIdsUnicos.map((cid) => this.categorias.buscar(ator.usuarioId, cid)),
    );
    if (categoriasEncontradas.some((c) => c === null)) {
      throw new NaoEncontradoError("Categoria");
    }

    return this.cartoes.confirmarImportacao({
      ownerId: ator.usuarioId,
      cartaoId,
      contaPagamentoId: cartao.cartao.contaPagamentoId,
      competencia: comp,
      dataVencimento,
      arquivoHash: cmd.arquivoHash,
      arquivoNome: cmd.arquivoNome,
      fonte: cmd.fonte,
      agoraIso: this.relogio.agora(),
      itens: cmd.itens.map((i) => ({
        chaveDedup: i.chaveDedup,
        data: Data.de(i.data).toString(),
        descricao: i.descricao.trim(),
        valorCents: i.valorCents,
        categoriaId: i.categoriaId,
        parcelaAtual: i.parcelaAtual ?? null,
        parcelaTotal: i.parcelaTotal ?? null,
        cartaoTipo: i.cartaoTipo ?? null,
        cartaoFinal: i.cartaoFinal ?? null,
      })),
    });
  }
}
