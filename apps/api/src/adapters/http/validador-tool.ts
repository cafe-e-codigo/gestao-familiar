/**
 * ValidadorToolZod — valida argumentos de tools do Assistente de IA contra
 * os schemas Zod de `orcamento-familiar-contracts` (ADR-05).
 */
import { toolSchemasEntrada } from "orcamento-familiar-contracts";
import type { NomeToolAssistente } from "orcamento-familiar-contracts";
import type { ResultadoValidacaoTool, ValidadorTool } from "../../application/index.js";

export class ValidadorToolZod implements ValidadorTool {
  validar(nomeTool: string, payload: unknown): ResultadoValidacaoTool {
    if (!Object.prototype.hasOwnProperty.call(toolSchemasEntrada, nomeTool)) {
      return {
        valido: false,
        erros: [{ campo: "tool", mensagem: `Tool "${nomeTool}" não permitida no catálogo` }],
      };
    }

    const schema = toolSchemasEntrada[nomeTool as NomeToolAssistente];
    const resultado = schema.safeParse(payload);

    if (!resultado.success) {
      return {
        valido: false,
        erros: resultado.error.issues.map((issue) => ({
          campo: issue.path.length > 0 ? issue.path.join(".") : "payload",
          mensagem: issue.message,
        })),
      };
    }

    return {
      valido: true,
      dados: resultado.data as Record<string, unknown>,
    };
  }
}
