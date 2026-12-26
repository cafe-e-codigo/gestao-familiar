/**
 * Fronteira de validação — SPEC-TECH II §6.1: schema Zod de cada DTO de entrada
 * (body, query, params); chave não declarada rejeitada por `.strict()`; falha =
 * 400 `/problems/validation-error` com `errors[]` campo-a-campo ANTES do handler.
 *
 * Mecanismo: `StandardSchemaValidationPipe` aplicado pelos decorators `ZodBody/`
 * `ZodQuery/ZodParam` (o schema mora no decorator — Nest não expõe schema por
 * parâmetro para um único `APP_PIPE`; semântica idêntica à §6.1: handler nunca
 * executa em erro de shape).
 */
import { BadRequestException } from "@nestjs/common";
import type { ExecutionContext } from "@nestjs/common";
import { createParamDecorator } from "@nestjs/common";
import type { ZodType } from "zod";
import type { Ator } from "../../application/index.js";

export interface ErroCampo {
  field: string;
  message: string;
}

/** 400 com `errors[]` — o exception filter monta o problem+json (§7). */
export class ErroDeValidacao extends BadRequestException {
  private readonly detalhes: ErroCampo[];

  constructor(detalhes: ErroCampo[]) {
    super("Falha de validação da requisição");
    this.detalhes = detalhes;
  }

  get errors(): ErroCampo[] {
    return this.detalhes;
  }
}

export class StandardSchemaValidationPipe {
  constructor(
    private readonly schema: ZodType,
    private readonly origem: "body" | "query" | "params",
  ) {}

  transform(valor: unknown): unknown {
    const resultado = this.schema.safeParse(valor);
    if (!resultado.success) {
      throw new ErroDeValidacao(
        resultado.error.issues.map((issue) => ({
          field: issue.path.length > 0 ? issue.path.join(".") : this.origem,
          message: issue.message,
        })),
      );
    }
    return resultado.data;
  }
}

/**
 * ATENÇÃO (Nest 11 × Zod v4): o schema NÃO pode ser passado como `data` do
 * decorator — `ZodObject.transform` faz o Nest classificá-lo como
 * `PipeTransform` e zera o data (`create-route-param-metadata.decorator.js`).
 * Por isso o schema vive no closure da factory e o decorator é sem argumento.
 */
const zodEm =
  (chave: "body" | "query" | "params") =>
  (schema: ZodType): ParameterDecorator => {
    const fabrica = createParamDecorator(
      (_data: unknown, contexto: ExecutionContext): unknown => {
        const requisicao = contexto
          .switchToHttp()
          .getRequest<Record<string, unknown>>();
        const pipe = new StandardSchemaValidationPipe(schema, chave);
        return pipe.transform(requisicao[chave]);
      },
    );
    return fabrica();
  };

/** `@ZodBody(criarContaSchema)` — body validado; erro → 400 antes do handler. */
export const ZodBody = zodEm("body");

/**
 * Body opcional: requisição sem corpo/conteúdo é tratada como `{}` antes de
 * passar pelo schema (ideal para endpoints que aceitam body vazio + campos opcionais).
 */
export const ZodBodyOpcional = (schema: ZodType): ParameterDecorator => {
  const fabrica = createParamDecorator(
    (_data: unknown, contexto: ExecutionContext): unknown => {
      const requisicao = contexto
        .switchToHttp()
        .getRequest<Record<string, unknown>>();
      const valor = requisicao.body === undefined ? {} : requisicao.body;
      const pipe = new StandardSchemaValidationPipe(schema, "body");
      return pipe.transform(valor);
    },
  );
  return fabrica();
};
/** `@ZodQuery(listaQuerySchema)` — query string validada e tipada. */
export const ZodQuery = zodEm("query");
/** `@ZodParam(idParamSchema)` — params de rota (coerce do string). */
export const ZodParam = zodEm("params");

/**
 * `@AtorParam()` — ator injetado pelo `SessaoGuard` (identity vem do
 * AuthGateway, §5.6: nunca do corpo do request). Mesmo adapter (R3 ok).
 */
const fabricaAtor = createParamDecorator((_data: unknown, contexto: ExecutionContext): Ator => {
  const requisicao = contexto.switchToHttp().getRequest<{ ator?: Ator }>();
  if (requisicao.ator === undefined) {
    throw new Error("Sessão ausente — SessaoGuard não executou para esta rota");
  }
  return requisicao.ator;
});

export const AtorParam = (): ParameterDecorator => fabricaAtor();
