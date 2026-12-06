/**
 * Configuração multi-provider OpenAI-compatible para o Assistente de IA.
 * Lê variáveis de ambiente (12-factor) com presets para Gemini, OpenAI,
 * OpenRouter, OpenCode, 9Router e custom.
 */

export type ProvedorIaTipo =
  | "gemini"
  | "openai"
  | "openrouter"
  | "opencode"
  | "9router"
  | "custom";

export interface PresetProvedorIa {
  readonly baseUrl: string;
  readonly model: string;
}

export const PRESETS_PROVEDOR_IA: Record<Exclude<ProvedorIaTipo, "custom">, PresetProvedorIa> = {
  gemini: {
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    model: "gemini-3.8-flash",
  },
  openai: {
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-4.1-mini",
  },
  openrouter: {
    baseUrl: "https://openrouter.ai/api/v1",
    model: "google/gemini-2.5-flash",
  },
  opencode: {
    baseUrl: "https://opencode.ai/zen/v1",
    model: "gpt-4.1-mini",
  },
  "9router": {
    baseUrl: "http://127.0.0.1:20128/v1",
    model: "default",
  },
};

export interface ConfigProvedorLLM {
  readonly enabled: boolean;
  readonly provider: ProvedorIaTipo;
  readonly baseUrl: string;
  readonly model: string;
  readonly apiKey: string;
  readonly extraHeaders: Record<string, string>;
  readonly monthlyBudgetCents: number;
  readonly priceInputPer1MCents: number;
  readonly priceOutputPer1MCents: number;
  readonly appOrigins: string[];
}

const PROVEDORES_VALIDOS = new Set<ProvedorIaTipo>([
  "gemini",
  "openai",
  "openrouter",
  "opencode",
  "9router",
  "custom",
]);

function parseInteiroNaoNegativo(valor: string | undefined, fallback: number, nome: string): number {
  if (valor === undefined || valor.trim() === "") return fallback;
  const num = Number(valor);
  if (!Number.isFinite(num) || num < 0 || !Number.isInteger(num)) {
    throw new Error(`${nome} inválido no ambiente: esperado inteiro >= 0`);
  }
  return num;
}

function parseHeadersExtras(raw: string | undefined): Record<string, string> {
  if (!raw || raw.trim() === "") return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("AI_EXTRA_HEADERS deve ser um JSON válido de objeto chave-valor");
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error("AI_EXTRA_HEADERS deve ser um objeto JSON chave-valor");
  }
  const resultado: Record<string, string> = {};
  for (const [k, v] of Object.entries(parsed)) {
    if (typeof v === "string") {
      resultado[k] = v;
    }
  }
  return resultado;
}

function parseOrigens(raw: string | undefined): string[] {
  if (!raw || raw.trim() === "") return [];
  return raw
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

export function carregarConfigProvedorLLM(
  env: Record<string, string | undefined> = process.env,
): ConfigProvedorLLM {
  const enabled = env.AI_ENABLED?.trim().toLowerCase() === "true";
  const providerRaw = (env.AI_PROVIDER?.trim().toLowerCase() || "gemini") as ProvedorIaTipo;

  if (!PROVEDORES_VALIDOS.has(providerRaw)) {
    throw new Error(
      `AI_PROVIDER inválido: "${providerRaw}". Valores aceitos: gemini, openai, openrouter, opencode, 9router, custom`,
    );
  }

  const baseUrlEnv = env.AI_PROVIDER_BASE_URL?.trim();
  const modelEnv = env.AI_MODEL?.trim();

  let baseUrl = "";
  let model = "";

  if (providerRaw === "custom") {
    if (enabled && !baseUrlEnv) {
      throw new Error("AI_PROVIDER_BASE_URL é obrigatório quando AI_PROVIDER=custom e AI_ENABLED=true");
    }
    baseUrl = baseUrlEnv ?? "";
    model = modelEnv || "default";
  } else {
    const preset = PRESETS_PROVEDOR_IA[providerRaw];
    baseUrl = baseUrlEnv || preset.baseUrl;
    model = modelEnv || preset.model;
  }

  return {
    enabled,
    provider: providerRaw,
    baseUrl: baseUrl.replace(/\/+$/, ""),
    model,
    apiKey: env.AI_PROVIDER_API_KEY?.trim() ?? "",
    extraHeaders: parseHeadersExtras(env.AI_EXTRA_HEADERS),
    monthlyBudgetCents: parseInteiroNaoNegativo(
      env.AI_MONTHLY_BUDGET_CENTS,
      3000,
      "AI_MONTHLY_BUDGET_CENTS",
    ),
    priceInputPer1MCents: parseInteiroNaoNegativo(
      env.AI_PRICE_INPUT_PER_1M_CENTS,
      15,
      "AI_PRICE_INPUT_PER_1M_CENTS",
    ),
    priceOutputPer1MCents: parseInteiroNaoNegativo(
      env.AI_PRICE_OUTPUT_PER_1M_CENTS,
      60,
      "AI_PRICE_OUTPUT_PER_1M_CENTS",
    ),
    appOrigins: parseOrigens(env.APP_ORIGINS),
  };
}
