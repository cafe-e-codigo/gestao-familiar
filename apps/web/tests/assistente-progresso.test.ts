import { describe, expect, it } from "vitest";
import { descreverProgressoAssistente } from "../src/composables/assistenteProgresso";

describe("assistenteProgresso — rótulos pt-BR das novas tools", () => {
  const casos: Array<[string, string]> = [
    ["buscar_capacidades", "Consultando capacidades do sistema"],
    ["consultar_carteira_investimentos", "Consultando carteira de investimentos"],
    ["consultar_risco_carteira", "Analisando risco da carteira"],
    ["consultar_indicadores_mercado", "Consultando indicadores de mercado"],
    ["consultar_graficos", "Consultando gráficos financeiros"],
    ["consultar_extrato_conta", "Consultando extrato da conta"],
  ];

  it.each(casos)("mapeia %s para rótulo legível", (tool, rotulo) => {
    expect(descreverProgressoAssistente("executando_ferramenta", tool)).toBe(rotulo);
  });
});
