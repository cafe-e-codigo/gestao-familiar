/**
 * Adaptador OpenAI-compatible para ProvedorLLM.
 * Único local autorizado a usar `fetch` (regra R6).
 * Timeout de 15s por chamada HTTP, circuit breaker e logs apenas de metadados.
 */
import {
  ServicoIndisponivelError,
  TempoEsgotadoError,
} from "../../application/index.js";
import type {
  ChamadaToolLLM,
  DefinicaoToolLLM,
  MensagemLLM,
  ProvedorLLM,
  RespostaLLM,
} from "../../application/index.js";
import { CircuitBreaker } from "./circuit-breaker.js";
import type { ConfigProvedorLLM } from "./provedor-llm-config.js";

const TIMEOUT_CHAMADA_MS = 15_000;

interface OpenAIToolCall {
  id?: string;
  type?: string;
  function?: {
    name?: string;
    arguments?: string;
  };
  extra_content?: Record<string, unknown>;
}

interface OpenAIChatResponse {
  model?: string;
  choices?: Array<{
    message?: {
      content?: string | null;
      tool_calls?: OpenAIToolCall[];
    };
  }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
  };
}

function mapearMensagens(mensagens: MensagemLLM[]): Array<Record<string, unknown>> {
  return mensagens.map((m) => {
    if (m.papel === "tool") {
      return {
        role: "tool",
        tool_call_id: m.toolCallId ?? "",
        content: m.conteudo,
      };
    }
    if (m.papel === "assistant" && m.toolCalls && m.toolCalls.length > 0) {
      return {
        role: "assistant",
        content: m.conteudo || null,
        tool_calls: m.toolCalls.map((tc) => ({
          id: tc.id,
          type: "function",
          function: {
            name: tc.nome,
            arguments: tc.argumentosJson,
          },
          ...(tc.extraContent ? { extra_content: tc.extraContent } : {}),
        })),
      };
    }
    return {
      role: m.papel,
      content: m.conteudo,
    };
  });
}

function mapearTools(tools: DefinicaoToolLLM[]): Array<Record<string, unknown>> {
  return tools.map((t) => ({
    type: "function",
    function: {
      name: t.nome,
      description: t.descricao,
      parameters: t.parametrosJsonSchema,
    },
  }));
}

function ehErroTimeout(erro: unknown): boolean {
  if (!(erro instanceof Error)) return false;
  return erro.name === "TimeoutError" || erro.name === "AbortError";
}

export class ProvedorLLMOpenAIAdapter implements ProvedorLLM {
  constructor(
    private readonly config: ConfigProvedorLLM,
    private readonly circuitBreaker: CircuitBreaker = new CircuitBreaker(),
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async gerarResposta(entrada: {
    mensagens: MensagemLLM[];
    tools: DefinicaoToolLLM[];
    modelo?: string;
    maxTokens?: number;
  }): Promise<RespostaLLM> {
    if (!this.config.enabled) {
      throw new ServicoIndisponivelError(
        "Assistente de IA desabilitado neste ambiente.",
        "ia-indisponivel",
      );
    }

    if (!this.config.baseUrl) {
      throw new ServicoIndisponivelError(
        "URL do provedor de IA não configurada.",
        "ia-indisponivel",
      );
    }

    this.circuitBreaker.antesDeExecutar();

    const modelo = entrada.modelo || this.config.model;
    const inicio = Date.now();
    const url = `${this.config.baseUrl}/chat/completions`;

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      ...this.config.extraHeaders,
    };
    if (this.config.apiKey) {
      headers.Authorization = `Bearer ${this.config.apiKey}`;
    }

    const body: Record<string, unknown> = {
      model: modelo,
      messages: mapearMensagens(entrada.mensagens),
      max_tokens: entrada.maxTokens ?? 1024,
      temperature: 0.2,
    };
    if (entrada.tools.length > 0) {
      body.tools = mapearTools(entrada.tools);
      body.tool_choice = "auto";
    }

    let statusHttp = 0;
    try {
      const resposta = await this.fetchImpl(url, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_CHAMADA_MS),
      });

      statusHttp = resposta.status;
      const latenciaMs = Date.now() - inicio;

      if (!resposta.ok) {
        this.circuitBreaker.registrarFalha();
        this.logarMetadados({
          provider: this.config.provider,
          modelo,
          tokensIn: 0,
          tokensOut: 0,
          latenciaMs,
          status: `http_${statusHttp}`,
        });
        throw new ServicoIndisponivelError(
          "O provedor de IA retornou um erro inesperado.",
          "ia-indisponivel",
        );
      }

      const json = (await resposta.json()) as OpenAIChatResponse;
      const escolha = json.choices?.[0]?.message;
      if (!escolha) {
        this.circuitBreaker.registrarFalha();
        this.logarMetadados({
          provider: this.config.provider,
          modelo,
          tokensIn: 0,
          tokensOut: 0,
          latenciaMs,
          status: "resposta_vazia",
        });
        throw new ServicoIndisponivelError(
          "Resposta inválida do provedor de IA.",
          "ia-indisponivel",
        );
      }

      const chamadasTool: ChamadaToolLLM[] = (escolha.tool_calls ?? [])
        .filter((tc) => tc.function?.name)
        .map((tc, idx) => ({
          id: tc.id || `call_${idx + 1}`,
          nome: tc.function!.name!,
          argumentosJson: tc.function?.arguments ?? "{}",
          ...(tc.extra_content ? { extraContent: tc.extra_content } : {}),
        }));

      const tokensEntrada = Math.max(0, Math.trunc(json.usage?.prompt_tokens ?? 0));
      const tokensSaida = Math.max(0, Math.trunc(json.usage?.completion_tokens ?? 0));
      const custoEstimadoCentavos = this.calcularCustoCentavos(tokensEntrada, tokensSaida);
      const modeloReal = json.model || modelo;

      this.circuitBreaker.registrarSucesso();
      this.logarMetadados({
        provider: this.config.provider,
        modelo: modeloReal,
        tokensIn: tokensEntrada,
        tokensOut: tokensSaida,
        latenciaMs,
        status: "ok",
      });

      return {
        conteudo: escolha.content ?? "",
        chamadasTool,
        modelo: modeloReal,
        tokensEntrada,
        tokensSaida,
        custoEstimadoCentavos,
        latenciaMs,
      };
    } catch (erro) {
      if (erro instanceof ServicoIndisponivelError || erro instanceof TempoEsgotadoError) {
        throw erro;
      }
      const latenciaMs = Date.now() - inicio;
      this.circuitBreaker.registrarFalha();

      if (ehErroTimeout(erro)) {
        this.logarMetadados({
          provider: this.config.provider,
          modelo,
          tokensIn: 0,
          tokensOut: 0,
          latenciaMs,
          status: "timeout",
        });
        throw new TempoEsgotadoError(
          "O provedor de IA excedeu o tempo limite de 15s.",
          "ia-timeout",
        );
      }

      this.logarMetadados({
        provider: this.config.provider,
        modelo,
        tokensIn: 0,
        tokensOut: 0,
        latenciaMs,
        status: "erro_rede",
      });
      throw new ServicoIndisponivelError(
        "Não foi possível conectar ao provedor de IA.",
        "ia-indisponivel",
      );
    }
  }

  private calcularCustoCentavos(tokensIn: number, tokensOut: number): number {
    const bruto =
      (tokensIn * this.config.priceInputPer1MCents +
        tokensOut * this.config.priceOutputPer1MCents) /
      1_000_000;
    return Math.round(bruto);
  }

  private logarMetadados(meta: {
    provider: string;
    modelo: string;
    tokensIn: number;
    tokensOut: number;
    latenciaMs: number;
    status: string;
  }): void {
    console.info(
      JSON.stringify({
        evento: "ia_llm_chamada",
        ...meta,
      }),
    );
  }
}
