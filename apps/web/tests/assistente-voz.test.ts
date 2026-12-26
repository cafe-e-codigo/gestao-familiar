import { describe, expect, it } from "vitest";
import {
  juntarTextoVoz,
  montarTranscricaoVoz,
  suportaDitadoVoz,
  traduzirErroVoz,
} from "../src/composables/assistenteVoz";

describe("assistenteVoz — helpers puros de ditado", () => {
  it("junta a transcrição ao rascunho existente sem duplicar espaços", () => {
    expect(juntarTextoVoz("", "olá mundo")).toBe("olá mundo");
    expect(juntarTextoVoz("Pagar conta", "amanhã")).toBe("Pagar conta amanhã");
    expect(juntarTextoVoz("Pagar conta ", "amanhã")).toBe("Pagar conta amanhã");
    expect(juntarTextoVoz("texto", "   ")).toBe("texto");
  });

  it("traduz erros de permissão e disponibilidade de forma amigável", () => {
    expect(traduzirErroVoz("not-allowed")).toContain("Permissão de microfone negada");
    expect(traduzirErroVoz("no-speech")).toContain("Nenhuma fala");
    expect(traduzirErroVoz("network")).toContain("indisponível");
    expect(traduzirErroVoz("desconhecido")).toContain("Não foi possível");
  });

  it("acumula resultados consecutivos do ditado com espaço controlado", () => {
    expect(
      montarTranscricaoVoz([
        { isFinal: true, transcript: "olá" },
        { isFinal: true, transcript: "mundo" },
      ]),
    ).toEqual({ acumulado: "olá mundo", interim: "", texto: "olá mundo" });

    expect(
      montarTranscricaoVoz(
        [
          { isFinal: true, transcript: "tudo" },
          { isFinal: false, transcript: "bem" },
        ],
        "olá mundo",
      ),
    ).toEqual({ acumulado: "olá mundo tudo", interim: "bem", texto: "olá mundo tudo bem" });

    expect(montarTranscricaoVoz([{ isFinal: true, transcript: "   " }], "base")).toEqual({
      acumulado: "base",
      interim: "",
      texto: "base",
    });
  });

  it("não quebra quando a Web Speech API não existe no ambiente", () => {
    expect(suportaDitadoVoz()).toBe(false);
  });
});
