/**
 * AssistenteModule — composition root do Assistente de IA & Radar Financeiro.
 */
import { Module } from "@nestjs/common";
import {
  AssistenteCasos,
  CartoesCasos,
  CategoriasCasos,
  ContasCasos,
  LancamentosCasos,
  PORTA_ASSISTENTE,
  PORTA_CARTOES,
  PORTA_CATEGORIAS,
  PORTA_CLOCK,
  PORTA_CONTAS,
  PORTA_EXECUTOR_TRANSACIONAL,
  PORTA_EXTRATOR_FATURA,
  PORTA_LANCAMENTOS,
  PORTA_PROVEDOR_LLM,
  PORTA_RADAR,
  PORTA_VALIDADOR_TOOL,
  RelatoriosCasos,
} from "../application";
import type {
  AssistenteRepositorio,
  CartaoRepositorio,
  CategoriaRepositorio,
  Clock,
  ContaRepositorio,
  ExecutorTransacional,
  ExtratorFatura,
  LancamentoRepositorio,
  ProvedorLLM,
  RadarRepositorio,
  ValidadorTool,
} from "../application";
import {
  AssistenteSegurancaGuard,
  ConfigAssistenteSeguranca,
} from "../adapters/http/assistente-seguranca.guard";
import { CircuitBreaker } from "../adapters/http/circuit-breaker";
import { AssistenteController } from "../adapters/http/controllers/assistente.controller";
import { carregarConfigProvedorLLM } from "../adapters/http/provedor-llm-config";
import type { ConfigProvedorLLM } from "../adapters/http/provedor-llm-config";
import { ProvedorLLMOpenAIAdapter } from "../adapters/http/provedor-llm-openai.adapter";
import { ValidadorToolZod } from "../adapters/http/validador-tool";
import {
  AssistenteRepositorioPostgres,
  ExecutorTransacionalPostgres,
  RadarRepositorioPostgres,
} from "../adapters/persistence/assistente-repositorio";
import { Conexao } from "../adapters/persistence/conexao";
import { AssistenteExpurgoService } from "./assistente-expurgo.service";
import { CoreModule } from "./core.module";

const TOKEN_CONFIG_LLM = Symbol.for("@orcamento-familiar/ConfigProvedorLLM");

@Module({
  imports: [CoreModule],
  controllers: [AssistenteController],
  providers: [
    {
      provide: TOKEN_CONFIG_LLM,
      useFactory: () => carregarConfigProvedorLLM(),
    },
    {
      provide: PORTA_EXECUTOR_TRANSACIONAL,
      useFactory: (conexao: Conexao) => new ExecutorTransacionalPostgres(conexao),
      inject: [Conexao],
    },
    {
      provide: PORTA_RADAR,
      useFactory: (conexao: Conexao) => new RadarRepositorioPostgres(conexao),
      inject: [Conexao],
    },
    {
      provide: PORTA_ASSISTENTE,
      useFactory: (conexao: Conexao) => new AssistenteRepositorioPostgres(conexao),
      inject: [Conexao],
    },
    {
      provide: PORTA_PROVEDOR_LLM,
      useFactory: (config: ConfigProvedorLLM) =>
        new ProvedorLLMOpenAIAdapter(config, new CircuitBreaker()),
      inject: [TOKEN_CONFIG_LLM],
    },
    {
      provide: PORTA_VALIDADOR_TOOL,
      useClass: ValidadorToolZod,
    },
    {
      provide: ConfigAssistenteSeguranca,
      useFactory: (config: ConfigProvedorLLM) =>
        new ConfigAssistenteSeguranca(config.appOrigins),
      inject: [TOKEN_CONFIG_LLM],
    },
    AssistenteSegurancaGuard,
    AssistenteExpurgoService,
    {
      provide: AssistenteCasos,
      useFactory: (
        radarRepo: RadarRepositorio,
        assistenteRepo: AssistenteRepositorio,
        executorTransacional: ExecutorTransacional,
        provedorLlm: ProvedorLLM,
        validadorTool: ValidadorTool,
        relogio: Clock,
        lancamentosRepo: LancamentoRepositorio,
        contasRepo: ContaRepositorio,
        categoriasRepo: CategoriaRepositorio,
        cartoesRepo: CartaoRepositorio,
        extratorFatura: ExtratorFatura,
        config: ConfigProvedorLLM,
      ) => {
        const relatorios = new RelatoriosCasos(lancamentosRepo, relogio);
        const lancamentos = new LancamentosCasos(
          lancamentosRepo,
          contasRepo,
          categoriasRepo,
          relogio,
        );
        const contas = new ContasCasos(contasRepo, relogio);
        const cartoes = new CartoesCasos(
          cartoesRepo,
          contasRepo,
          categoriasRepo,
          extratorFatura,
          relogio,
        );
        const categorias = new CategoriasCasos(categoriasRepo, relogio);
        return new AssistenteCasos(
          radarRepo,
          assistenteRepo,
          executorTransacional,
          provedorLlm,
          validadorTool,
          relogio,
          relatorios,
          lancamentos,
          contas,
          cartoes,
          categorias,
          {
            aiEnabled: config.enabled,
            monthlyBudgetCents: config.monthlyBudgetCents,
          },
        );
      },
      inject: [
        PORTA_RADAR,
        PORTA_ASSISTENTE,
        PORTA_EXECUTOR_TRANSACIONAL,
        PORTA_PROVEDOR_LLM,
        PORTA_VALIDADOR_TOOL,
        PORTA_CLOCK,
        PORTA_LANCAMENTOS,
        PORTA_CONTAS,
        PORTA_CATEGORIAS,
        PORTA_CARTOES,
        PORTA_EXTRATOR_FATURA,
        TOKEN_CONFIG_LLM,
      ],
    },
  ],
})
export class AssistenteModule {}
