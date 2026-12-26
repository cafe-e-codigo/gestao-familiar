/**
 * ProvedorDadosMercado composto com degradação graciosa:
 * falhas externas viram `avisos` e preservam o cache do PostgreSQL, nunca 500.
 */
import type {
  ClasseAtivo,
  CotacaoAtivoMercado,
  MoedaAtivo,
  PontoSerieMercado,
  ProvedorDadosMercado,
  ResultadoColetaMercado,
} from "../../../application/index.js";
import { BcbSgsOlindaAdapter } from "./bcb-sgs-olinda.adapter.js";
import { CotacoesMercadoAdapter, resolverSimboloYahoo } from "./cotacoes-mercado.adapter.js";
import { normalizarChaveTesouro, TesouroDiretoAdapter } from "./tesouro-direto.adapter.js";

const CLASSES_YAHOO = new Set<ClasseAtivo>([
  "acao",
  "fii",
  "etf",
  "bdr",
  "cripto",
  "exterior",
]);

export interface DependenciasProvedorMercado {
  bcb?: BcbSgsOlindaAdapter;
  tesouro?: TesouroDiretoAdapter;
  cotacoes?: CotacoesMercadoAdapter;
  brapiToken?: string;
}

export class ProvedorMercadoCompostoAdapter implements ProvedorDadosMercado {
  private readonly bcb: BcbSgsOlindaAdapter;
  private readonly tesouro: TesouroDiretoAdapter;
  private readonly cotacoes: CotacoesMercadoAdapter;
  private readonly brapiToken: string;

  constructor(deps: DependenciasProvedorMercado = {}) {
    this.bcb = deps.bcb ?? new BcbSgsOlindaAdapter();
    this.tesouro = deps.tesouro ?? new TesouroDiretoAdapter();
    this.cotacoes = deps.cotacoes ?? new CotacoesMercadoAdapter();
    this.brapiToken = (deps.brapiToken ?? process.env.BRAPI_TOKEN ?? "").trim();
  }

  async coletarDados(entrada: {
    ativos: ReadonlyArray<{ codigo: string; classe: ClasseAtivo; moeda: MoedaAtivo }>;
    dataInicio: string;
    dataFim: string;
  }): Promise<ResultadoColetaMercado> {
    const avisos: string[] = [];

    const [cdiRes, selicRes, ipcaRes, igpmRes, ptaxRes, ibovRes] = await Promise.allSettled([
      this.bcb.buscarCdi(entrada.dataInicio, entrada.dataFim),
      this.bcb.buscarSelicDiaria(entrada.dataInicio, entrada.dataFim),
      this.bcb.buscarIpcaMensal(entrada.dataInicio, entrada.dataFim),
      this.bcb.buscarIgpmMensal(entrada.dataInicio, entrada.dataFim),
      this.bcb.buscarPtax(entrada.dataInicio, entrada.dataFim),
      this.cotacoes.buscarYahoo("^BVSP"),
    ]);

    const cdi = cdiRes.status === "fulfilled" ? cdiRes.value : [];
    if (cdiRes.status === "rejected") {
      avisos.push(`BCB SGS CDI indisponível: ${mensagemErro(cdiRes.reason)}`);
    }

    const selic = selicRes.status === "fulfilled" ? selicRes.value : [];
    if (selicRes.status === "rejected") {
      avisos.push(`BCB SGS Selic indisponível: ${mensagemErro(selicRes.reason)}`);
    }

    const ipca = ipcaRes.status === "fulfilled" ? ipcaRes.value : [];
    if (ipcaRes.status === "rejected") {
      avisos.push(`BCB SGS IPCA indisponível: ${mensagemErro(ipcaRes.reason)}`);
    }

    const igpm = igpmRes.status === "fulfilled" ? igpmRes.value : [];
    if (igpmRes.status === "rejected") {
      avisos.push(`BCB SGS IGP-M indisponível: ${mensagemErro(igpmRes.reason)}`);
    }

    const usdBrl = ptaxRes.status === "fulfilled" ? ptaxRes.value : [];
    if (ptaxRes.status === "rejected") {
      avisos.push(`BCB Olinda PTAX indisponível: ${mensagemErro(ptaxRes.reason)}`);
    }

    const ibov: PontoSerieMercado[] =
      ibovRes.status === "fulfilled" ? ibovRes.value.historico : [];
    if (ibovRes.status === "rejected") {
      avisos.push(`Ibovespa (^BVSP) indisponível: ${mensagemErro(ibovRes.reason)}`);
    }

    // Fallback BrasilAPI caso alguma série macro do BCB falhe
    if (cdi.length === 0 || selic.length === 0 || ipca.length === 0) {
      try {
        await this.cotacoes.buscarTaxasBrasilApi();
      } catch (erro) {
        avisos.push(`BrasilAPI taxas indisponível: ${mensagemErro(erro)}`);
      }
    }

    const cotacoesAtivos: CotacaoAtivoMercado[] = [];

    // Tesouro Direto: consulta apenas se houver ativos `tesouro_direto`
    const ativosTesouro = entrada.ativos.filter((a) => a.classe === "tesouro_direto");
    if (ativosTesouro.length > 0) {
      try {
        const mapaTesouro = await this.tesouro.buscarPrecos();
        for (const ativo of ativosTesouro) {
          const chave = normalizarChaveTesouro(ativo.codigo);
          const encontrado =
            mapaTesouro.get(chave) ??
            [...mapaTesouro.entries()].find(([k]) => k.includes(chave))?.[1];
          if (encontrado) {
            cotacoesAtivos.push({
              codigo: ativo.codigo,
              precoCentavos: encontrado.precoCentavos,
              cotacaoAtualizadaEm: `${encontrado.dataBase}T00:00:00.000Z`,
              historico: [
                { data: encontrado.dataBase, valorNum: encontrado.precoCentavos / 100 },
              ],
            });
          } else {
            avisos.push(`Título Tesouro Direto não encontrado no CSV: ${ativo.codigo}`);
          }
        }
      } catch (erro) {
        avisos.push(`Tesouro Transparente indisponível: ${mensagemErro(erro)}`);
      }
    }

    // Renda variável / cripto / exterior via Yahoo Finance (+ fallback opcional Brapi)
    const ativosMercado = entrada.ativos.filter((a) => CLASSES_YAHOO.has(a.classe));
    const resultadosAtivos = await Promise.allSettled(
      ativosMercado.map(async (ativo): Promise<CotacaoAtivoMercado | null> => {
        const simbolo = resolverSimboloYahoo(ativo.codigo, ativo.classe);
        try {
          const yahoo = await this.cotacoes.buscarYahoo(simbolo);
          if (yahoo.precoCentavos !== null) {
            return {
              codigo: ativo.codigo,
              precoCentavos: yahoo.precoCentavos,
              cotacaoAtualizadaEm: yahoo.cotacaoAtualizadaEm ?? new Date().toISOString(),
              historico: yahoo.historico,
            };
          }
        } catch (erro) {
          if (
            this.brapiToken.length > 0 &&
            ativo.classe !== "exterior" &&
            ativo.classe !== "cripto"
          ) {
            try {
              const brapi = await this.cotacoes.buscarBrapi(ativo.codigo, this.brapiToken);
              if (brapi.precoCentavos !== null) {
                return {
                  codigo: ativo.codigo,
                  precoCentavos: brapi.precoCentavos,
                  cotacaoAtualizadaEm: brapi.cotacaoAtualizadaEm ?? new Date().toISOString(),
                  historico: [],
                };
              }
            } catch (erroBrapi) {
              throw new Error(
                `${mensagemErro(erro)}; fallback Brapi: ${mensagemErro(erroBrapi)}`,
              );
            }
          }
          throw erro;
        }
        return null;
      }),
    );

    for (let i = 0; i < resultadosAtivos.length; i++) {
      const res = resultadosAtivos[i];
      const ativo = ativosMercado[i];
      if (res.status === "fulfilled" && res.value !== null) {
        cotacoesAtivos.push(res.value);
      } else if (res.status === "rejected") {
        avisos.push(`Cotação de ${ativo.codigo} indisponível: ${mensagemErro(res.reason)}`);
      }
    }

    return {
      seriesMacro: { cdi, selic, ipca, igpm, ibov, usdBrl },
      cotacoesAtivos,
      avisos,
    };
  }
}

function mensagemErro(erro: unknown): string {
  return erro instanceof Error ? erro.message : String(erro);
}
