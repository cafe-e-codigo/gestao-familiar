import { useEffect, useRef, useState } from "react";
import type { MensagemIa } from "orcamento-familiar-contracts";

interface AlternativaVoz {
  transcript: string;
}

interface ResultadoVoz {
  readonly isFinal: boolean;
  readonly length: number;
  readonly [indice: number]: AlternativaVoz;
}

interface ListaResultadosVoz {
  readonly length: number;
  readonly [indice: number]: ResultadoVoz;
}

interface EventoResultadoVoz {
  readonly resultIndex: number;
  readonly results: ListaResultadosVoz;
}

interface EventoErroVoz {
  readonly error: string;
}

interface ReconhecimentoVoz {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((evento: EventoResultadoVoz) => void) | null;
  onerror: ((evento: EventoErroVoz) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type ConstrutorReconhecimentoVoz = new () => ReconhecimentoVoz;

interface JanelaComVoz extends Window {
  SpeechRecognition?: ConstrutorReconhecimentoVoz;
  webkitSpeechRecognition?: ConstrutorReconhecimentoVoz;
}

function janelaVoz(): JanelaComVoz | null {
  if (typeof window === "undefined") return null;
  return window as JanelaComVoz;
}

/** Suporte ao ditado por voz (Web Speech API `SpeechRecognition`). */
export function suportaDitadoVoz(): boolean {
  const janela = janelaVoz();
  if (!janela) return false;
  return Boolean(janela.SpeechRecognition ?? janela.webkitSpeechRecognition);
}

/** Suporte à leitura por voz (`SpeechSynthesis`). */
export function suportaLeituraVoz(): boolean {
  if (typeof window === "undefined") return false;
  return "speechSynthesis" in window && typeof window.SpeechSynthesisUtterance !== "undefined";
}

/** Junta o texto já digitado com a transcrição reconhecida sem perder o rascunho. */
export function juntarTextoVoz(base: string, transcricao: string): string {
  const adicional = transcricao.trim();
  if (!adicional) return base;
  if (!base) return adicional;
  if (/\s$/.test(base)) return `${base}${adicional}`;
  return `${base} ${adicional}`;
}

export interface SegmentoTranscricaoVoz {
  readonly isFinal: boolean;
  readonly transcript: string;
}

/**
 * Agrega resultados consecutivos do `SpeechRecognition` com separador de espaço
 * controlado, acumulando os trechos finais já reconhecidos sem colar palavras.
 */
export function montarTranscricaoVoz(
  resultados: readonly SegmentoTranscricaoVoz[],
  acumuladoAnterior = "",
): { acumulado: string; interim: string; texto: string } {
  let acumulado = acumuladoAnterior;
  let interim = "";
  for (const resultado of resultados) {
    const transcricao = (resultado.transcript ?? "").trim();
    if (!transcricao) continue;
    if (resultado.isFinal) acumulado = juntarTextoVoz(acumulado, transcricao);
    else interim = juntarTextoVoz(interim, transcricao);
  }
  return {
    acumulado,
    interim,
    texto: juntarTextoVoz(acumulado, interim),
  };
}

export function traduzirErroVoz(codigo: string): string {
  switch (codigo) {
    case "not-allowed":
    case "service-not-allowed":
      return "Permissão de microfone negada. Autorize o microfone no navegador para usar o ditado.";
    case "audio-capture":
      return "Nenhum microfone disponível. Verifique o dispositivo e tente novamente.";
    case "no-speech":
      return "Nenhuma fala foi detectada. Tente falar novamente.";
    case "network":
      return "O serviço de voz do navegador está indisponível no momento.";
    case "aborted":
      return "Ditado por voz interrompido.";
    case "language-not-supported":
      return "O idioma português (Brasil) não é suportado pelo reconhecimento de voz deste navegador.";
    default:
      return "Não foi possível usar o ditado por voz neste navegador.";
  }
}

/** Remove marcações Markdown para uma leitura falada mais natural. */
export function limparMarkdownParaLeitura(texto: string): string {
  return (texto ?? "")
    .replace(/```[^\n]*\n?([\s\S]*?)```/g, " $1 ")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^\s*[-*+]\s+/gm, "")
    .replace(/^\s*\d+[.)]\s+/gm, "")
    .replace(/^\s*>\s?/gm, "")
    .replace(/[*_~]/g, "")
    .replace(/\|/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export interface OpcoesDitadoVoz {
  obterTextoBase: () => string;
  aoAlterarTexto: (texto: string) => void;
}

export function useDitadoVoz({ obterTextoBase, aoAlterarTexto }: OpcoesDitadoVoz) {
  const [ouvindo, setOuvindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const reconhecimentoRef = useRef<ReconhecimentoVoz | null>(null);
  const ativoRef = useRef(false);
  const textoBaseRef = useRef("");
  const finalAcumuladoRef = useRef("");
  const obterTextoBaseRef = useRef(obterTextoBase);
  const aoAlterarTextoRef = useRef(aoAlterarTexto);

  useEffect(() => {
    obterTextoBaseRef.current = obterTextoBase;
    aoAlterarTextoRef.current = aoAlterarTexto;
  }, [obterTextoBase, aoAlterarTexto]);

  const suportado = suportaDitadoVoz();

  function limparReconhecimento() {
    const rec = reconhecimentoRef.current;
    if (rec) {
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.stop();
      } catch {
        try {
          rec.abort();
        } catch {
          // ignora falha ao encerrar reconhecimento já finalizado
        }
      }
      reconhecimentoRef.current = null;
    }
  }

  function parar() {
    ativoRef.current = false;
    limparReconhecimento();
    setOuvindo(false);
  }

  function iniciar() {
    const janela = janelaVoz();
    const Construtor = janela?.SpeechRecognition ?? janela?.webkitSpeechRecognition;
    if (!Construtor) {
      setErro("Ditado por voz indisponível neste navegador.");
      return;
    }

    limparReconhecimento();
    setErro(null);
    textoBaseRef.current = obterTextoBaseRef.current();
    finalAcumuladoRef.current = "";

    const rec = new Construtor();
    rec.lang = "pt-BR";
    rec.continuous = true;
    rec.interimResults = true;

    rec.onresult = (evento) => {
      const segmentos: SegmentoTranscricaoVoz[] = [];
      for (let indice = evento.resultIndex; indice < evento.results.length; indice += 1) {
        const resultado = evento.results[indice];
        if (!resultado) continue;
        segmentos.push({
          isFinal: resultado.isFinal,
          transcript: resultado[0]?.transcript ?? "",
        });
      }
      const parcial = montarTranscricaoVoz(segmentos, finalAcumuladoRef.current);
      finalAcumuladoRef.current = parcial.acumulado;
      aoAlterarTextoRef.current(juntarTextoVoz(textoBaseRef.current, parcial.texto));
    };
    rec.onerror = (evento) => {
      setErro(traduzirErroVoz(evento.error));
      ativoRef.current = false;
      limparReconhecimento();
      setOuvindo(false);
    };
    rec.onend = () => {
      ativoRef.current = false;
      reconhecimentoRef.current = null;
      setOuvindo(false);
    };

    try {
      rec.start();
      reconhecimentoRef.current = rec;
      ativoRef.current = true;
      setOuvindo(true);
    } catch {
      setErro("Não foi possível iniciar o ditado por voz. Tente novamente.");
      setOuvindo(false);
    }
  }

  function alternar() {
    if (ativoRef.current) parar();
    else iniciar();
  }

  useEffect(
    () => () => {
      ativoRef.current = false;
      limparReconhecimento();
    },
    [],
  );

  return {
    suportado,
    ouvindo,
    erro,
    alternar,
    parar,
    limparErro: () => setErro(null),
  };
}

export interface EstadoLeituraRespostas {
  ativo: boolean;
  suportado: boolean;
  conversaId: number | null;
  conversaAnterior: number | null | undefined;
  iniciado: boolean;
  ultimaLidaId: number;
}

export type AcaoLeituraRespostas =
  | { tipo: "nada"; estado: EstadoLeituraRespostas }
  | { tipo: "cancelar"; estado: EstadoLeituraRespostas }
  | { tipo: "falar"; texto: string; estado: EstadoLeituraRespostas };

function ultimaMensagemAssistenteId(mensagens: readonly MensagemIa[]): number {
  for (let indice = mensagens.length - 1; indice >= 0; indice -= 1) {
    const mensagem = mensagens[indice];
    if (mensagem?.papel === "assistente") return mensagem.id;
  }
  return 0;
}

/**
 * Máquina de estados pura da leitura por voz. Ao ativar ou trocar de conversa,
 * marca a última resposta existente como conhecida (não relê histórico) e
 * cancela fala em andamento; apenas novas respostas da conversa atual são faladas.
 */
export function transicionarLeituraRespostas(
  estado: EstadoLeituraRespostas,
  mensagens: readonly MensagemIa[],
): AcaoLeituraRespostas {
  if (!estado.ativo) {
    const precisaCancelar = estado.iniciado && estado.suportado;
    return {
      tipo: precisaCancelar ? "cancelar" : "nada",
      estado: {
        ...estado,
        iniciado: false,
        conversaAnterior: estado.conversaId,
      },
    };
  }
  if (!estado.suportado) {
    return {
      tipo: "nada",
      estado: {
        ...estado,
        iniciado: false,
        conversaAnterior: estado.conversaId,
      },
    };
  }
  const mudouConversa = estado.iniciado && estado.conversaAnterior !== estado.conversaId;
  if (!estado.iniciado || mudouConversa) {
    return {
      tipo: mudouConversa ? "cancelar" : "nada",
      estado: {
        ...estado,
        iniciado: true,
        conversaAnterior: estado.conversaId,
        ultimaLidaId: ultimaMensagemAssistenteId(mensagens),
      },
    };
  }

  const novas = mensagens.filter(
    (mensagem) => mensagem.papel === "assistente" && mensagem.id > estado.ultimaLidaId,
  );
  const ultimaNova = novas[novas.length - 1];
  if (!ultimaNova) return { tipo: "nada", estado };
  const estadoAtualizado: EstadoLeituraRespostas = {
    ...estado,
    ultimaLidaId: ultimaNova.id,
  };
  const texto = limparMarkdownParaLeitura(ultimaNova.conteudo);
  if (!texto) return { tipo: "nada", estado: estadoAtualizado };
  return { tipo: "falar", texto, estado: estadoAtualizado };
}

/**
 * Lê apenas respostas NOVAS do assistente quando ativado. Ao ativar ou trocar
 * de conversa, marca a última resposta existente como já conhecida (não relê o
 * histórico) e cancela qualquer fala em andamento da conversa anterior.
 */
export function useLeituraRespostas(
  mensagens: MensagemIa[],
  ativo: boolean,
  conversaId: number | null = null,
) {
  const suportado = suportaLeituraVoz();
  const estadoRef = useRef<EstadoLeituraRespostas>({
    ativo: false,
    suportado: false,
    conversaId: null,
    conversaAnterior: undefined,
    iniciado: false,
    ultimaLidaId: 0,
  });
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    const estadoAnterior = estadoRef.current;
    const estadoAtual: EstadoLeituraRespostas = {
      ...estadoAnterior,
      ativo,
      suportado,
      conversaId,
    };
    const acao = transicionarLeituraRespostas(estadoAtual, mensagens);
    estadoRef.current = acao.estado;

    if (ativo && !suportado) {
      setErro("Leitura por voz indisponível neste navegador; as respostas continuam em texto.");
      return;
    }
    if (ativo && (!estadoAnterior.iniciado || estadoAnterior.conversaAnterior !== conversaId)) {
      setErro(null);
    }

    if (acao.tipo === "cancelar") {
      if (suportado) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignora falha ao cancelar síntese
        }
      }
      return;
    }
    if (acao.tipo !== "falar") return;

    try {
      const sintese = window.speechSynthesis;
      sintese.cancel();
      const fala = new SpeechSynthesisUtterance(acao.texto);
      fala.lang = "pt-BR";
      sintese.speak(fala);
    } catch {
      setErro("Não foi possível reproduzir a resposta por voz; o texto continua disponível.");
    }
  }, [mensagens, ativo, suportado, conversaId]);

  useEffect(
    () => () => {
      if (suportado) window.speechSynthesis.cancel();
    },
    [suportado],
  );

  return { suportado, erro };
}
