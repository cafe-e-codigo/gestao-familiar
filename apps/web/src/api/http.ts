import type { Problem } from "orcamento-familiar-contracts";

/**
 * INV-A.1 (SPEC-UI §1.1): `fetch` vive SÓ neste arquivo.
 * http.ts é importado apenas por `src/api/modules/*`; stores, composables e
 * componentes falam com `modules/*`.
 *
 * INV-A.2: tipos vêm de `import type` do pacote `contracts/` (ADR-05).
 * baseURL relativa `''` + `credentials: 'include'` (SPEC-UI §5.5 · SPEC-TECH §9).
 */

const BASE = import.meta.env.VITE_API_BASE ?? "";
const TEMPO_LIMITE_MS = 15_000;

export type MetodoHttp = "GET" | "POST" | "PUT" | "DELETE";

export interface OpcoesRequisicao {
  metodo?: MetodoHttp;
  corpo?: unknown;
  sinal?: AbortSignal;
  tempoLimiteMs?: number;
}

/** Falha de requisição: RFC 9457 (`Problem`) ou rede/timeout (ramo 5xx, §7). */
export class ErroApi extends Error {
  readonly status: number;
  readonly problema: Problem | null;
  readonly ehRede: boolean;

  constructor(status: number, problema: Problem | null, ehRede = false) {
    super(problema?.detail ?? (ehRede ? "Sem conexão com o servidor." : "Falha na requisição."));
    this.name = "ErroApi";
    this.status = status;
    this.problema = problema;
    this.ehRede = ehRede;
  }

  get type(): string | undefined {
    return this.problema?.type;
  }

  get code(): Problem["code"] {
    return this.problema?.code;
  }

  get detail(): string | undefined {
    return this.problema?.detail;
  }

  /** `errors[]` — só no 400, campo a campo (SPEC-UI §7). */
  get errosCampo(): NonNullable<Problem["errors"]> {
    return this.problema?.errors ?? [];
  }

  get ehValidacao(): boolean {
    return this.status === 400;
  }

  get ehSessaoExpirada(): boolean {
    return this.status === 401;
  }
}

type Manipulador401 = (caminho: string) => void;

let manipulador401: Manipulador401 | null = null;

/**
 * INV-UI-1.4 (SPEC-UI §5.3): 401 com form aberto NÃO redireciona.
 * O registrador (store de sessão) decide: banner "sessão expirada" ou
 * `router.push('/login?redirect=...')`.
 */
export function aoReceber401(manipulador: Manipulador401): () => void {
  manipulador401 = manipulador;
  return () => {
    if (manipulador401 === manipulador) manipulador401 = null;
  };
}

async function lerProblema(resposta: Response): Promise<Problem | null> {
  const tipo = resposta.headers.get("content-type") ?? "";
  if (!tipo.includes("json")) return null;
  try {
    return (await resposta.json()) as Problem;
  } catch {
    return null;
  }
}

export async function requisitar<T>(caminho: string, opcoes: OpcoesRequisicao = {}): Promise<T> {
  const { metodo = "GET", corpo, sinal, tempoLimiteMs = TEMPO_LIMITE_MS } = opcoes;
  const controlador = new AbortController();
  const relogio = setTimeout(() => controlador.abort(), tempoLimiteMs);
  const aoAbortar = () => controlador.abort();
  if (sinal) {
    if (sinal.aborted) controlador.abort();
    else sinal.addEventListener("abort", aoAbortar, { once: true });
  }

  try {
    const resposta = await fetch(`${BASE}${caminho}`, {
      method: metodo,
      credentials: "include",
      headers: {
        Accept: "application/json",
        ...(corpo !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: corpo !== undefined ? JSON.stringify(corpo) : undefined,
      signal: controlador.signal,
    });

    if (resposta.ok) {
      if (resposta.status === 204) return undefined as T;
      return (await resposta.json()) as T;
    }

    const problema = await lerProblema(resposta);
    if (resposta.status === 401) manipulador401?.(caminho);
    throw new ErroApi(resposta.status, problema);
  } catch (erro) {
    if (erro instanceof ErroApi) throw erro;
    // rede/offline/timeout (AbortController) → mesmo ramo do 5xx (SPEC-UI §7)
    throw new ErroApi(0, null, true);
  } finally {
    clearTimeout(relogio);
    sinal?.removeEventListener("abort", aoAbortar);
  }
}

export interface OpcoesStreamNdjson<T> {
  corpo?: unknown;
  sinal?: AbortSignal;
  tempoLimiteMs?: number;
  validarEvento: (valor: unknown) => T | null;
  onEvento: (evento: T) => void;
}

/**
 * POST NDJSON incremental (stream do assistente) — `fetch`/`ReadableStream`
 * continuam isolados em `http.ts`. Linhas inválidas são ignoradas.
 */
export async function requisitarStreamNdjson<T>(
  caminho: string,
  opcoes: OpcoesStreamNdjson<T>,
): Promise<void> {
  const {
    corpo,
    sinal,
    tempoLimiteMs = 45_000,
    validarEvento,
    onEvento,
  } = opcoes;
  const controlador = new AbortController();
  const relogio = setTimeout(() => controlador.abort(), tempoLimiteMs);
  const aoAbortar = () => controlador.abort();
  if (sinal) {
    if (sinal.aborted) controlador.abort();
    else sinal.addEventListener("abort", aoAbortar, { once: true });
  }

  try {
    const resposta = await fetch(`${BASE}${caminho}`, {
      method: "POST",
      credentials: "include",
      headers: {
        Accept: "application/x-ndjson",
        ...(corpo !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: corpo !== undefined ? JSON.stringify(corpo) : undefined,
      signal: controlador.signal,
    });

    if (!resposta.ok) {
      const problema = await lerProblema(resposta);
      if (resposta.status === 401) manipulador401?.(caminho);
      throw new ErroApi(resposta.status, problema);
    }

    if (!resposta.body) {
      throw new ErroApi(0, null, true);
    }

    const leitor = resposta.body.getReader();
    const decodificador = new TextDecoder();
    let buffer = "";

    const processarLinha = (linha: string) => {
      const limpa = linha.trim();
      if (!limpa) return;
      let bruto: unknown;
      try {
        bruto = JSON.parse(limpa);
      } catch {
        return;
      }
      const evento = validarEvento(bruto);
      if (evento !== null) onEvento(evento);
    };

    try {
      while (true) {
        const { value, done } = await leitor.read();
        if (value) buffer += decodificador.decode(value, { stream: true });
        let indice = buffer.indexOf("\n");
        while (indice >= 0) {
          processarLinha(buffer.slice(0, indice));
          buffer = buffer.slice(indice + 1);
          indice = buffer.indexOf("\n");
        }
        if (done) break;
      }
      buffer += decodificador.decode();
      if (buffer.trim()) processarLinha(buffer);
    } finally {
      leitor.releaseLock();
    }
  } catch (erro) {
    if (erro instanceof ErroApi) throw erro;
    throw new ErroApi(0, null, true);
  } finally {
    clearTimeout(relogio);
    sinal?.removeEventListener("abort", aoAbortar);
  }
}

/** Upload multipart/form-data (faturas PDF/XLSX) — `fetch` permanece isolado em `http.ts`. */
export async function requisitarMultipart<T>(
  caminho: string,
  formData: FormData,
  tempoLimiteMs = 30_000,
): Promise<T> {
  const controlador = new AbortController();
  const relogio = setTimeout(() => controlador.abort(), tempoLimiteMs);
  try {
    const resposta = await fetch(`${BASE}${caminho}`, {
      method: "POST",
      credentials: "include",
      headers: { Accept: "application/json" },
      body: formData,
      signal: controlador.signal,
    });
    if (resposta.ok) {
      return (await resposta.json()) as T;
    }
    const problema = await lerProblema(resposta);
    if (resposta.status === 401) manipulador401?.(caminho);
    throw new ErroApi(resposta.status, problema);
  } catch (erro) {
    if (erro instanceof ErroApi) throw erro;
    throw new ErroApi(0, null, true);
  } finally {
    clearTimeout(relogio);
  }
}

/** Monta querystring omitindo vazios — nenhum `m` fora do regex sai do cliente. */
export function consulta(parametros: Record<string, string | number | undefined>): string {
  const busca = new URLSearchParams();
  for (const [chave, valor] of Object.entries(parametros)) {
    if (valor === undefined || valor === "") continue;
    busca.set(chave, String(valor));
  }
  const texto = busca.toString();
  return texto ? `?${texto}` : "";
}
