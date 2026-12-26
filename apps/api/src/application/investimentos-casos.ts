/**
 * Casos de uso da Carteira de Investimentos e Análise Quantitativa de Riscos.
 * Classe pura (R2/R4): importa apenas `../domain` e tipos de portas.
 */
import {
  AtivoCarteira,
  NaoEncontradoError,
  OperacaoInvestimento,
  RegistroDuplicadoError,
  ServicoIndisponivelError,
  calcularPosicaoAtivo,
  calcularRelatorioRisco,
} from "../domain/index.js";
import type {
  ClasseAtivo,
  IndexadorAtivo,
  JanelaRisco,
  MoedaAtivo,
  PontoSerieMercado,
  PosicaoAtivo,
  RelatorioRiscoCarteira,
  TipoOperacaoInvestimento,
} from "../domain/index.js";
import type { Ator } from "./ator.js";
import type {
  CarteiraRepositorio,
  Clock,
  LinhaOperacaoInvestimento,
  Paginacao,
  ProvedorDadosMercado,
  SerieMercadoRepositorio,
} from "./portas.js";

export interface CriarAtivoCmd {
  codigo: string;
  nome: string;
  classe: ClasseAtivo;
  indexador: IndexadorAtivo;
  taxaContratadaBps?: number;
  liquidezDias?: number;
  dataVencimento?: string | null;
  emissorNome?: string | null;
  emissorCnpj?: string | null;
  cobertoFgc?: boolean;
  moeda?: MoedaAtivo;
  precoAtualCentavos?: number | null;
}

export interface AtualizarAtivoCmd {
  codigo: string;
  nome: string;
  classe: ClasseAtivo;
  indexador: IndexadorAtivo;
  taxaContratadaBps: number;
  liquidezDias: number;
  dataVencimento?: string | null;
  emissorNome?: string | null;
  emissorCnpj?: string | null;
  cobertoFgc: boolean;
  moeda: MoedaAtivo;
  precoAtualCentavos?: number | null;
}

export interface CriarOperacaoCmd {
  ativoId: number;
  tipo: TipoOperacaoInvestimento;
  data: string;
  quantidadeMicro: number;
  precoUnitarioCentavos: number;
  taxasCentavos?: number;
  valorTotalCentavos?: number;
}

export interface ListarOperacoesInvestimentoCmd extends Paginacao {
  ordem: "data_asc" | "data_desc";
  ativoId?: number;
  tipo?: TipoOperacaoInvestimento;
  dataInicio?: string;
  dataFim?: string;
}

export interface PosicaoAtivoComPeso extends PosicaoAtivo {
  pesoPct: number;
}

export interface ResumoCarteiraResultado {
  dataReferencia: string;
  valorTotalMercadoCents: number;
  valorTotalInvestidoCents: number;
  proventosAcumuladosCents: number;
  rentabilidadeTotalCents: number;
  rentabilidadeTotalPct: number;
  posicoes: PosicaoAtivoComPeso[];
  alocacaoPorClasse: Array<{
    classe: ClasseAtivo;
    valorMercadoCents: number;
    pesoPct: number;
  }>;
  alocacaoPorIndexador: Array<{
    indexador: IndexadorAtivo;
    valorMercadoCents: number;
    pesoPct: number;
  }>;
}

export interface ResultadoSincronizacaoResultado {
  atualizadoEm: string;
  ativosAtualizados: number;
  seriesAtualizadas: string[];
  avisos: string[];
}

function recuarAnos(dataIso: string, anos: number): string {
  const [ano, mes, dia] = dataIso.split("-").map(Number);
  return `${ano - anos}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

export class InvestimentosCasos {
  constructor(
    private readonly carteira: CarteiraRepositorio,
    private readonly series: SerieMercadoRepositorio,
    private readonly provedor: ProvedorDadosMercado,
    private readonly relogio: Clock,
  ) {}

  async listarAtivos(
    ator: Ator,
    paginacao: Paginacao,
  ): Promise<{ itens: AtivoCarteira[]; total: number }> {
    return this.carteira.listarAtivos(ator.usuarioId, paginacao);
  }

  async criarAtivo(ator: Ator, cmd: CriarAtivoCmd): Promise<AtivoCarteira> {
    const agoraIso = this.relogio.agora();
    const existente = await this.carteira.buscarAtivoPorCodigo(
      ator.usuarioId,
      cmd.codigo.trim().toUpperCase(),
    );
    if (existente !== null) {
      throw new RegistroDuplicadoError("Já existe um ativo com esse código na carteira");
    }

    const ativo = AtivoCarteira.criar(
      {
        usuarioId: ator.usuarioId,
        codigo: cmd.codigo,
        nome: cmd.nome,
        classe: cmd.classe,
        indexador: cmd.indexador,
        taxaContratadaBps: cmd.taxaContratadaBps,
        liquidezDias: cmd.liquidezDias,
        dataVencimento: cmd.dataVencimento,
        emissorNome: cmd.emissorNome,
        emissorCnpj: cmd.emissorCnpj,
        cobertoFgc: cmd.cobertoFgc,
        moeda: cmd.moeda,
        precoAtualCentavos: cmd.precoAtualCentavos,
        cotacaoAtualizadaEm:
          cmd.precoAtualCentavos !== null && cmd.precoAtualCentavos !== undefined
            ? agoraIso
            : null,
      },
      agoraIso,
    );

    const id = await this.carteira.inserirAtivo(ativo);
    const criado = await this.carteira.buscarAtivo(ator.usuarioId, id);
    if (criado === null) {
      throw new NaoEncontradoError("Ativo");
    }
    return criado;
  }

  async atualizarAtivo(
    ator: Ator,
    id: number,
    cmd: AtualizarAtivoCmd,
  ): Promise<AtivoCarteira> {
    const atual = await this.carteira.buscarAtivo(ator.usuarioId, id);
    if (atual === null) {
      throw new NaoEncontradoError("Ativo");
    }

    const codigoNormalizado = cmd.codigo.trim().toUpperCase();
    if (codigoNormalizado !== atual.codigo) {
      const outro = await this.carteira.buscarAtivoPorCodigo(
        ator.usuarioId,
        codigoNormalizado,
      );
      if (outro !== null && outro.id !== id) {
        throw new RegistroDuplicadoError("Já existe um ativo com esse código na carteira");
      }
    }

    const agoraIso = this.relogio.agora();
    const editado = atual.editar(
      {
        codigo: cmd.codigo,
        nome: cmd.nome,
        classe: cmd.classe,
        indexador: cmd.indexador,
        taxaContratadaBps: cmd.taxaContratadaBps,
        liquidezDias: cmd.liquidezDias,
        dataVencimento: cmd.dataVencimento ?? null,
        emissorNome: cmd.emissorNome ?? null,
        emissorCnpj: cmd.emissorCnpj ?? null,
        cobertoFgc: cmd.cobertoFgc,
        moeda: cmd.moeda,
        precoAtualCentavos:
          cmd.precoAtualCentavos !== undefined ? cmd.precoAtualCentavos : atual.precoAtualCentavos,
        cotacaoAtualizadaEm:
          cmd.precoAtualCentavos !== undefined &&
          cmd.precoAtualCentavos !== atual.precoAtualCentavos
            ? agoraIso
            : atual.cotacaoAtualizadaEm,
      },
      agoraIso,
    );

    await this.carteira.atualizarAtivo(editado);
    const atualizado = await this.carteira.buscarAtivo(ator.usuarioId, id);
    if (atualizado === null) {
      throw new NaoEncontradoError("Ativo");
    }
    return atualizado;
  }

  async removerAtivo(ator: Ator, id: number): Promise<void> {
    await this.carteira.removerAtivo(ator.usuarioId, id);
  }

  async listarOperacoes(
    ator: Ator,
    cmd: ListarOperacoesInvestimentoCmd,
  ): Promise<{ itens: LinhaOperacaoInvestimento[]; total: number }> {
    return this.carteira.listarOperacoes({
      ownerId: ator.usuarioId,
      page: cmd.page,
      pageSize: cmd.pageSize,
      ordem: cmd.ordem,
      ativoId: cmd.ativoId,
      tipo: cmd.tipo,
      dataInicio: cmd.dataInicio,
      dataFim: cmd.dataFim,
    });
  }

  async criarOperacao(
    ator: Ator,
    cmd: CriarOperacaoCmd,
  ): Promise<LinhaOperacaoInvestimento> {
    const ativo = await this.carteira.buscarAtivo(ator.usuarioId, cmd.ativoId);
    if (ativo === null) {
      throw new NaoEncontradoError("Ativo");
    }

    const agoraIso = this.relogio.agora();
    const operacao = OperacaoInvestimento.criar(
      {
        usuarioId: ator.usuarioId,
        ativoId: cmd.ativoId,
        tipo: cmd.tipo,
        data: cmd.data,
        quantidadeMicro: cmd.quantidadeMicro,
        precoUnitarioCentavos: cmd.precoUnitarioCentavos,
        taxasCentavos: cmd.taxasCentavos,
        valorTotalCentavos: cmd.valorTotalCentavos,
      },
      agoraIso,
    );

    const id = await this.carteira.inserirOperacao(operacao);
    const criada = await this.carteira.buscarOperacao(ator.usuarioId, id);
    if (criada === null) {
      throw new NaoEncontradoError("Operação");
    }
    return {
      operacao: criada,
      codigoAtivo: ativo.codigo,
      nomeAtivo: ativo.nome,
    };
  }

  async removerOperacao(ator: Ator, id: number): Promise<void> {
    await this.carteira.removerOperacao(ator.usuarioId, id);
  }

  async obterResumoCarteira(ator: Ator): Promise<ResumoCarteiraResultado> {
    const hoje = this.relogio.hoje();
    const ativos = await this.carteira.listarTodosAtivos(ator.usuarioId);
    const operacoes = await this.carteira.listarTodasOperacoes(ator.usuarioId);

    const dataInicioSeries = this.determinarInicioSeries(operacoes, hoje);
    const codigosSeries = ["CDI", "SELIC", "IPCA", "USD_BRL", ...ativos.map((a) => a.codigo)];
    const mapaSeries = await this.series.buscarSeries(codigosSeries, dataInicioSeries, hoje);

    const opsPorAtivo = new Map<number, OperacaoInvestimento[]>();
    for (const op of operacoes) {
      const lista = opsPorAtivo.get(op.ativoId) ?? [];
      lista.push(op);
      opsPorAtivo.set(op.ativoId, lista);
    }

    const posicoesBase: PosicaoAtivo[] = [];
    for (const ativo of ativos) {
      const ops = opsPorAtivo.get(ativo.id) ?? [];
      if (ops.length === 0) continue;
      const pos = calcularPosicaoAtivo(
        ativo,
        ops,
        {
          cdi: mapaSeries.get("CDI") ?? [],
          selic: mapaSeries.get("SELIC") ?? [],
          ipca: mapaSeries.get("IPCA") ?? [],
          usdBrl: mapaSeries.get("USD_BRL") ?? [],
          ativo: mapaSeries.get(ativo.codigo) ?? [],
        },
        hoje,
      );
      if (pos.quantidadeMicro > 0 || pos.proventosCents > 0) {
        posicoesBase.push(pos);
      }
    }

    let valorTotalMercadoCents = 0;
    let valorTotalInvestidoCents = 0;
    let proventosAcumuladosCents = 0;

    for (const p of posicoesBase) {
      valorTotalMercadoCents += p.valorMercadoCents;
      valorTotalInvestidoCents += p.valorInvestidoCents;
      proventosAcumuladosCents += p.proventosCents;
    }

    const posicoes: PosicaoAtivoComPeso[] = posicoesBase
      .map((p) => ({
        ...p,
        pesoPct:
          valorTotalMercadoCents > 0
            ? (p.valorMercadoCents / valorTotalMercadoCents) * 100
            : 0,
      }))
      .sort((a, b) => b.valorMercadoCents - a.valorMercadoCents);

    const porClasse = new Map<ClasseAtivo, number>();
    const porIndexador = new Map<IndexadorAtivo, number>();
    for (const p of posicoes) {
      porClasse.set(p.classe, (porClasse.get(p.classe) ?? 0) + p.valorMercadoCents);
      porIndexador.set(p.indexador, (porIndexador.get(p.indexador) ?? 0) + p.valorMercadoCents);
    }

    const alocacaoPorClasse = [...porClasse.entries()]
      .map(([classe, valorMercadoCents]) => ({
        classe,
        valorMercadoCents,
        pesoPct:
          valorTotalMercadoCents > 0 ? (valorMercadoCents / valorTotalMercadoCents) * 100 : 0,
      }))
      .sort((a, b) => b.valorMercadoCents - a.valorMercadoCents);

    const alocacaoPorIndexador = [...porIndexador.entries()]
      .map(([indexador, valorMercadoCents]) => ({
        indexador,
        valorMercadoCents,
        pesoPct:
          valorTotalMercadoCents > 0 ? (valorMercadoCents / valorTotalMercadoCents) * 100 : 0,
      }))
      .sort((a, b) => b.valorMercadoCents - a.valorMercadoCents);

    const rentabilidadeTotalCents =
      valorTotalMercadoCents + proventosAcumuladosCents - valorTotalInvestidoCents;
    const rentabilidadeTotalPct =
      valorTotalInvestidoCents > 0
        ? (rentabilidadeTotalCents / valorTotalInvestidoCents) * 100
        : 0;

    return {
      dataReferencia: hoje,
      valorTotalMercadoCents,
      valorTotalInvestidoCents,
      proventosAcumuladosCents,
      rentabilidadeTotalCents,
      rentabilidadeTotalPct,
      posicoes,
      alocacaoPorClasse,
      alocacaoPorIndexador,
    };
  }

  async calcularRelatorioRisco(
    ator: Ator,
    janela: JanelaRisco,
  ): Promise<RelatorioRiscoCarteira> {
    const hoje = this.relogio.hoje();
    const ativos = await this.carteira.listarTodosAtivos(ator.usuarioId);
    const operacoes = await this.carteira.listarTodasOperacoes(ator.usuarioId);
    const custoVidaMensalMedioCents =
      await this.carteira.obterCustoVidaMensalMedioCents(ator.usuarioId, hoje);

    const dataInicio = recuarAnos(hoje, 2);
    const codigosSeries = [
      "CDI",
      "SELIC",
      "IPCA",
      "IGP_M",
      "IBOV",
      "USD_BRL",
      ...ativos.map((a) => a.codigo),
    ];
    const mapaSeries = await this.series.buscarSeries(codigosSeries, dataInicio, hoje);

    const opsPorAtivo = new Map<number, OperacaoInvestimento[]>();
    for (const op of operacoes) {
      const lista = opsPorAtivo.get(op.ativoId) ?? [];
      lista.push(op);
      opsPorAtivo.set(op.ativoId, lista);
    }

    const posicoes: PosicaoAtivo[] = [];
    const seriesPorAtivoId = new Map<number, readonly PontoSerieMercado[]>();

    for (const ativo of ativos) {
      const ops = opsPorAtivo.get(ativo.id) ?? [];
      const serieAtivo = mapaSeries.get(ativo.codigo) ?? [];
      seriesPorAtivoId.set(ativo.id, serieAtivo);
      if (ops.length === 0) continue;

      posicoes.push(
        calcularPosicaoAtivo(
          ativo,
          ops,
          {
            cdi: mapaSeries.get("CDI") ?? [],
            selic: mapaSeries.get("SELIC") ?? [],
            ipca: mapaSeries.get("IPCA") ?? [],
            usdBrl: mapaSeries.get("USD_BRL") ?? [],
            ativo: serieAtivo,
          },
          hoje,
        ),
      );
    }

    return calcularRelatorioRisco({
      ativos,
      posicoes,
      seriesPorAtivoId,
      seriesMacro: {
        cdi: mapaSeries.get("CDI") ?? [],
        selic: mapaSeries.get("SELIC") ?? [],
        ipca: mapaSeries.get("IPCA") ?? [],
        igpm: mapaSeries.get("IGP_M") ?? [],
        ibov: mapaSeries.get("IBOV") ?? [],
        usdBrl: mapaSeries.get("USD_BRL") ?? [],
      },
      janela,
      custoVidaMensalMedioCents,
      dataReferencia: hoje,
    });
  }

  async sincronizarDadosMercado(ator: Ator): Promise<ResultadoSincronizacaoResultado> {
    const hoje = this.relogio.hoje();
    const agoraIso = this.relogio.agora();
    const dataInicio = recuarAnos(hoje, 2);
    const ativos = await this.carteira.listarTodosAtivos(ator.usuarioId);

    let coleta;
    try {
      coleta = await this.provedor.coletarDados({
        ativos: ativos.map((a) => ({ codigo: a.codigo, classe: a.classe, moeda: a.moeda })),
        dataInicio,
        dataFim: hoje,
      });
    } catch {
      throw new ServicoIndisponivelError(
        "Provedor de dados de mercado temporariamente indisponível",
        "mercado-indisponivel",
      );
    }

    const seriesAtualizadas: string[] = [];
    const salvarMacro = async (fonte: string, codigo: string, pontos: PontoSerieMercado[]) => {
      if (pontos.length === 0) return;
      await this.series.salvarPontos(fonte, codigo, pontos, agoraIso);
      seriesAtualizadas.push(codigo);
    };

    await salvarMacro("bcb", "CDI", coleta.seriesMacro.cdi);
    await salvarMacro("bcb", "SELIC", coleta.seriesMacro.selic);
    await salvarMacro("bcb", "IPCA", coleta.seriesMacro.ipca);
    await salvarMacro("bcb", "IGP_M", coleta.seriesMacro.igpm);
    await salvarMacro("bcb", "USD_BRL", coleta.seriesMacro.usdBrl);
    await salvarMacro("mercado", "IBOV", coleta.seriesMacro.ibov);

    const mapaAtivos = new Map<string, AtivoCarteira>();
    for (const a of ativos) {
      mapaAtivos.set(a.codigo, a);
    }

    let ativosAtualizados = 0;
    for (const cot of coleta.cotacoesAtivos) {
      const ativo = mapaAtivos.get(cot.codigo.toUpperCase());
      if (!ativo) continue;

      if (cot.historico.length > 0) {
        await this.series.salvarPontos("mercado", ativo.codigo, cot.historico, agoraIso);
        seriesAtualizadas.push(ativo.codigo);
      }

      if (cot.precoCentavos >= 0) {
        const atualizado = ativo.atualizarCotacao(
          cot.precoCentavos,
          cot.cotacaoAtualizadaEm,
          agoraIso,
        );
        await this.carteira.atualizarAtivo(atualizado);
        ativosAtualizados++;
      }
    }

    return {
      atualizadoEm: agoraIso,
      ativosAtualizados,
      seriesAtualizadas,
      avisos: coleta.avisos,
    };
  }

  private determinarInicioSeries(
    operacoes: readonly OperacaoInvestimento[],
    hoje: string,
  ): string {
    let menor = recuarAnos(hoje, 2);
    for (const op of operacoes) {
      if (op.data < menor) {
        menor = op.data;
      }
    }
    return menor;
  }
}
