/**
 * Exception filter global — TODO não-2xx vira RFC 9457 `application/problem+json`
 * (SPEC-TECH II §7). `title` fixa por `type` em pt-BR; `errors[]` só no 400;
 * 5xx com `detail` genérico, nunca stacktrace (OWASP).
 */
import { Catch, HttpException } from "@nestjs/common";
import type { ArgumentsHost, ExceptionFilter } from "@nestjs/common";
import type { Response } from "express";
import { ErroDeDominio } from "../../application/index.js";
import type { Problem } from "orcamento-familiar-contracts";
import { mascararSegredosEmTexto } from "../persistence/conexao.js";
import { ErroDeValidacao } from "./validacao.js";

/** Mascara credenciais em URLs genéricas (ex.: `https://usuario:senha@host`). */
const mascararCredenciaisEmUrl = (texto: string): string =>
  texto.replace(
    /([a-z][a-z0-9+.-]*:\/\/[^@\s/]*):[^@\s]+@/gi,
    "$1:***@",
  );

/**
 * Formata uma exceção para log server-side sem expor credenciais/segredos:
 * aplica `mascararSegredosEmTexto` (URLs de banco) e mascaramento genérico de
 * userinfo em URLs à mensagem, stack e causa, preservando a stack útil.
 */
export function formatarExcecaoParaLog(exception: unknown): string {
  const mascarar = (texto: string): string =>
    mascararCredenciaisEmUrl(mascararSegredosEmTexto(texto));

  if (!(exception instanceof Error)) {
    if (typeof exception === "string") return mascarar(exception);
    try {
      return mascarar(JSON.stringify(exception) ?? String(exception));
    } catch {
      return mascarar(String(exception));
    }
  }

  const nome = exception.name || "Error";
  const mensagem = mascarar(exception.message);
  const stack = exception.stack
    ? mascarar(exception.stack)
    : `${nome}: ${mensagem}`;
  const causa =
    exception.cause === undefined
      ? ""
      : `\nCausa: ${formatarExcecaoParaLog(exception.cause)}`;
  return `${stack}${causa}`;
}

const TITULOS: Record<string, string> = {
  "/problems/validation-error": "Falha de validação",
  "/problems/unauthenticated": "Não autenticado",
  "/problems/forbidden": "Acesso proibido",
  "/problems/not-found": "Não encontrado",
  "/problems/conflict": "Conflito",
  "/problems/gone": "Recurso expirado",
  "/problems/domain-rule": "Regra de negócio",
  "/problems/rate-limited": "Muitas tentativas",
  "/problems/service-unavailable": "Serviço indisponível",
  "/problems/gateway-timeout": "Tempo esgotado",
  "/problems/internal-error": "Erro interno",
};

const typeDoStatus = (status: number): string => {
  if (status === 400) return "/problems/validation-error";
  if (status === 401) return "/problems/unauthenticated";
  if (status === 403) return "/problems/forbidden";
  if (status === 404) return "/problems/not-found";
  if (status === 409) return "/problems/conflict";
  if (status === 410) return "/problems/gone";
  if (status === 422) return "/problems/domain-rule";
  if (status === 429) return "/problems/rate-limited";
  if (status === 503) return "/problems/service-unavailable";
  if (status === 504) return "/problems/gateway-timeout";
  return "/problems/internal-error";
};

function montarProblem(
  status: number,
  instance: string,
  detail: string,
  extra: { code?: Problem["code"]; errors?: Problem["errors"] },
): Problem {
  const type = typeDoStatus(status);
  return {
    type,
    title: TITULOS[type] ?? "Erro",
    status,
    detail,
    instance,
    ...extra,
  };
}

/** Traduz qualquer exceção para o corpo RFC 9457 (reuso no stream NDJSON). */
export function traduzirParaProblem(exception: unknown, instance: string): Problem {
  if (exception instanceof ErroDeValidacao) {
    return montarProblem(400, instance, "Falha de validação da requisição", {
      errors: exception.errors,
    });
  }

  if (exception instanceof ErroDeDominio) {
    return montarProblem(exception.status, instance, exception.message, {
      code: exception.code,
    });
  }

  if (exception instanceof HttpException) {
    const status = exception.getStatus();
    const corpo = exception.getResponse();
    const detail =
      typeof corpo === "string"
        ? corpo
        : typeof corpo === "object" && corpo !== null && "message" in corpo
          ? String((corpo as { message: unknown }).message)
          : exception.message;
    return montarProblem(status, instance, detail, {});
  }

  return montarProblem(500, instance, "Erro interno do servidor", {});
}

@Catch()
export class FiltroDeExcecoes implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const resposta = host.switchToHttp().getResponse<Response>();
    const requisicao = host.switchToHttp().getRequest<{ originalUrl: string }>();

    const problem = traduzirParaProblem(exception, requisicao.originalUrl);

    if (problem.status >= 500) {
      // log server-side; o corpo nunca leva stacktrace (§7) e o log mascara segredos
      console.error("[erro-5xx]", formatarExcecaoParaLog(exception));
    }
    resposta
      .status(problem.status)
      .type("application/problem+json")
      .json(problem satisfies Problem);
  }
}
