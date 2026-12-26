import { describe, expect, it } from "vitest";
import type { MensagemIa } from "orcamento-familiar-contracts";
import {
  juntarTextoVoz,
  limparMarkdownParaLeitura,
  montarTranscricaoVoz,
  suportaDitadoVoz,
  suportaLeituraVoz,
  traduzirErroVoz,
  transicionarLeituraRespostas,
  type EstadoLeituraRespostas,
} from "../src/composables/assistenteVoz";

function mensagem(id: number, papel: MensagemIa["papel"], conteudo: string): MensagemIa {
  return {
    id,
    conversaId: 1,
    papel,
    conteudo,
    modelo: null,
    tokensEntrada: null,
    tokensSaida: null,
    custoEstimadoCentavos: 0,
    latenciaMs: null,
    criadoEm: "2026-12-26T10:00:00Z",
  };
}

describe("assistenteVoz — helpers puros", () => {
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

  it("limpa marcações Markdown para leitura em voz alta", () => {
    const texto = limparMarkdownParaLeitura(
      "## Resumo\n\n- **Saldo**: `R$ 100,00`\n- Veja [o extrato](https://example.com)\n\n```ts\nconst x = 1\n```",
    );
    expect(texto).not.toContain("**");
    expect(texto).not.toContain("`");
    expect(texto).not.toContain("##");
    expect(texto).not.toContain("https://example.com");
    expect(texto).toContain("Resumo");
    expect(texto).toContain("Saldo");
    expect(texto).toContain("o extrato");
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
    expect(suportaLeituraVoz()).toBe(false);
  });
});

describe("useLeituraRespostas — transições de lifecycle", () => {
  const base: EstadoLeituraRespostas = {
    ativo: true,
    suportado: true,
    conversaId: 1,
    conversaAnterior: undefined,
    iniciado: false,
    ultimaLidaId: 0,
  };

  it("marca o histórico existente como lido ao ativar e fala apenas respostas novas", () => {
    const historico = [mensagem(1, "usuario", "oi"), mensagem(5, "assistente", "**Olá**")];
    const ativacao = transicionarLeituraRespostas(base, historico);
    expect(ativacao.tipo).toBe("nada");
    expect(ativacao.estado.iniciado).toBe(true);
    expect(ativacao.estado.ultimaLidaId).toBe(5);

    const nova = [...historico, mensagem(8, "assistente", "## Novo saldo")];
    const resposta = transicionarLeituraRespostas(ativacao.estado, nova);
    expect(resposta.tipo).toBe("falar");
    if (resposta.tipo === "falar") expect(resposta.texto).toBe("Novo saldo");
    expect(resposta.estado.ultimaLidaId).toBe(8);
  });

  it("cancela fala e marca a última mensagem da nova conversa como conhecida ao trocar", () => {
    const estadoAtivo: EstadoLeituraRespostas = {
      ...base,
      iniciado: true,
      conversaAnterior: 1,
      ultimaLidaId: 5,
    };
    const novaConversa = [
      mensagem(20, "usuario", "pergunta"),
      mensagem(21, "assistente", "resposta antiga da conversa 2"),
    ];
    const troca = transicionarLeituraRespostas(
      { ...estadoAtivo, conversaId: 2 },
      novaConversa,
    );
    expect(troca.tipo).toBe("cancelar");
    expect(troca.estado.conversaAnterior).toBe(2);
    expect(troca.estado.ultimaLidaId).toBe(21);

    const nova = [...novaConversa, mensagem(22, "assistente", "resposta nova")];
    const fala = transicionarLeituraRespostas(troca.estado, nova);
    expect(fala.tipo).toBe("falar");
    if (fala.tipo === "falar") expect(fala.texto).toBe("resposta nova");
  });

  it("cancela a fala ao desativar e não relê ao reativar", () => {
    const ativo: EstadoLeituraRespostas = {
      ...base,
      iniciado: true,
      conversaAnterior: 1,
      ultimaLidaId: 5,
    };
    const desativado = transicionarLeituraRespostas({ ...ativo, ativo: false }, [
      mensagem(6, "assistente", "não deve falar"),
    ]);
    expect(desativado.tipo).toBe("cancelar");
    expect(desativado.estado.iniciado).toBe(false);

    const reativado = transicionarLeituraRespostas(
      { ...desativado.estado, ativo: true },
      [mensagem(6, "assistente", "não deve falar")],
    );
    expect(reativado.tipo).toBe("nada");
    expect(reativado.estado.ultimaLidaId).toBe(6);
  });
});
