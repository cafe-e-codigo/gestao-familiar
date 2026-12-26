import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { useLocation } from "react-router-dom";
import type { MensagemIa } from "orcamento-familiar-contracts";
import { icones } from "@/app/icons";
import { useDate } from "@/composables/useDate";
import { useAssistenteStore } from "@/stores/assistente";
import { useCompetenciaStore } from "@/stores/competencia";
import { montarContextoAssistente } from "@/composables/assistenteContexto";
import { obterSugestoesAssistente } from "@/composables/sugestoesAssistente";
import { descreverProgressoAssistente } from "@/composables/assistenteProgresso";
import { useDitadoVoz, useLeituraRespostas } from "@/composables/assistenteVoz";
import { AssistenteCartaoHitl } from "@/components/domain/AssistenteCartaoHitl";
import { AssistenteMarkdown } from "@/components/domain/AssistenteMarkdown";
import { AssistenteRadar } from "@/components/domain/AssistenteRadar";
import { UiSelect, type OpcaoSelect } from "@/components/ui/UiSelect";

export function AssistenteDrawer() {
  const store = useAssistenteStore();
  const { formatarTimestampUTC } = useDate();
  const location = useLocation();
  const competenciaStore = useCompetenciaStore();
  const contextoAtual = montarContextoAssistente(
    location.pathname,
    location.search,
    competenciaStore.m,
  );
  const sugestoes = obterSugestoesAssistente({
    rota: location.pathname,
    competencia: competenciaStore.m,
    radar: store.radar,
  });

  const [texto, setTexto] = useState("");
  const [confirmandoExclusao, setConfirmandoExclusao] = useState(false);
  const [expandido, setExpandido] = useState(false);
  const [copiadoId, setCopiadoId] = useState<number | null>(null);
  const [lerRespostas, setLerRespostas] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const copiarTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const ditado = useDitadoVoz({
    obterTextoBase: () => texto,
    aoAlterarTexto: setTexto,
  });
  const leitura = useLeituraRespostas(
    store.mensagens,
    lerRespostas && store.aberta,
    store.conversaAtiva?.id ?? null,
  );

  const valorConversaSelect = store.conversaAtiva ? String(store.conversaAtiva.id) : "";
  const tituloConversa = store.conversaAtiva?.titulo?.trim() || "Assistente financeiro";

  const opcoesConversas: OpcaoSelect[] = [
    { valor: "", rotulo: "Nova conversa", descricao: "Iniciar diálogo em branco" },
    ...store.conversas.map((conv) => ({
      valor: String(conv.id),
      rotulo: conv.titulo || `Conversa #${conv.id}`,
      descricao: formatarTimestampUTC(conv.atualizadoEm),
    })),
  ];

  const ativaId = store.conversaAtiva?.id ?? null;
  const quantidadeOutrasConversas = store.conversas.filter((c) => c.id !== ativaId).length;
  const podeExcluir = store.conversaAtiva !== null || store.conversas.length > 0;
  const conversaParaRecarregar =
    store.resultadoIncerto && store.conversaAtiva ? store.conversaAtiva.id : null;

  function ajustarAlturaInput() {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 112)}px`;
  }

  function rolarParaFim() {
    requestAnimationFrame(() => {
      const el = scrollRef.current;
      if (el) el.scrollTop = el.scrollHeight;
    });
  }

  useEffect(() => {
    setConfirmandoExclusao(false);
    if (store.aberta) {
      requestAnimationFrame(() => {
        ajustarAlturaInput();
        inputRef.current?.focus();
        rolarParaFim();
      });
    } else {
      ditado.parar();
      setLerRespostas(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store.aberta]);

  useEffect(() => {
    if (store.aberta) rolarParaFim();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    store.aberta,
    store.mensagens.length,
    store.propostas.length,
    store.enviandoMensagem,
    store.progresso?.etapa,
    store.progresso?.detalhe,
  ]);

  useEffect(() => {
    setConfirmandoExclusao(false);
  }, [store.conversaAtiva?.id]);

  useEffect(() => {
    if (store.aberta) ajustarAlturaInput();
  }, [texto, store.aberta]);

  useEffect(
    () => () => {
      if (copiarTimerRef.current) clearTimeout(copiarTimerRef.current);
    },
    [],
  );

  async function enviar(perguntaOpcional?: string) {
    const conteudo = (perguntaOpcional ?? texto).trim();
    if (!conteudo || store.enviandoMensagem) return;
    ditado.parar();
    ditado.limparErro();
    const enviado = await store.enviarMensagem(conteudo, contextoAtual);
    if (!enviado) return;
    if (perguntaOpcional === undefined) {
      setTexto("");
    } else {
      setTexto((atual) => (atual.trim() === conteudo ? "" : atual));
    }
    requestAnimationFrame(() => {
      ajustarAlturaInput();
      inputRef.current?.focus();
    });
  }

  async function copiarResposta(mensagem: MensagemIa) {
    let copiou = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(mensagem.conteudo);
        copiou = true;
      }
    } catch {
      copiou = false;
    }
    if (!copiou) {
      try {
        const area = document.createElement("textarea");
        area.value = mensagem.conteudo;
        area.setAttribute("readonly", "");
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();
        copiou = document.execCommand("copy");
        area.remove();
      } catch {
        copiou = false;
      }
    }
    if (!copiou) return;
    setCopiadoId(mensagem.id);
    if (copiarTimerRef.current) clearTimeout(copiarTimerRef.current);
    copiarTimerRef.current = setTimeout(() => setCopiadoId(null), 2000);
  }

  function aoTrocarConversa(valor: string | number) {
    if (store.enviandoMensagem) return;
    const textoValor = String(valor);
    setConfirmandoExclusao(false);
    if (!textoValor) {
      store.novaConversa();
      return;
    }
    const id = Number(textoValor);
    if (Number.isInteger(id) && id > 0) void store.selecionarConversa(id);
  }

  async function excluirConversaAtual() {
    if (store.enviandoMensagem) return;
    const ativa = store.conversaAtiva;
    if (!ativa) return;
    const ok = await store.removerConversa(ativa.id);
    if (ok) setConfirmandoExclusao(false);
  }

  async function excluirOutrasConversas() {
    if (store.enviandoMensagem) return;
    await store.limparConversasAntigas();
    setConfirmandoExclusao(false);
  }

  function aoTeclarInput(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void enviar();
    }
  }

  function aoTeclarDrawer(e: KeyboardEvent<HTMLElement>) {
    if (e.key !== "Escape") return;
    if (e.target instanceof Element && e.target.closest("dialog[open]")) return;
    if (confirmandoExclusao) {
      e.preventDefault();
      setConfirmandoExclusao(false);
      return;
    }
    e.preventDefault();
    store.fechar();
  }

  if (!store.aberta) return null;

  const avisoVozIndisponivel =
    !ditado.suportado && !leitura.suportado
      ? "Recursos de voz indisponíveis neste navegador."
      : !ditado.suportado
        ? "Ditado por voz indisponível neste navegador."
        : !leitura.suportado
          ? "Leitura por voz indisponível neste navegador."
          : null;

  return (
    <aside
      role="dialog"
      aria-modal="false"
      aria-label="Assistente financeiro"
      className={`paper-grid fixed inset-x-2 bottom-2 top-14 z-[55] flex flex-col rounded-2xl border-2 border-[#1f1f23] bg-[#faf7f0] shadow-[5px_5px_0_0_#1f1f23] outline-none sm:inset-x-auto sm:bottom-4 sm:right-4 sm:top-16 ${
        expandido
          ? "sm:w-[min(48rem,calc(100vw-2rem))] lg:w-[min(52rem,calc(100vw-18rem))]"
          : "sm:w-[min(28rem,calc(100vw-2rem))]"
      }`}
      onKeyDown={aoTeclarDrawer}
    >
      <div className="flex items-center justify-between gap-2 rounded-t-[14px] border-b-2 border-[#1f1f23] bg-[#fde68a] px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 border-[#1f1f23] bg-white shadow-[1px_1px_0_0_#1f1f23]">
            <icones.assistente className="h-4 w-4 text-zinc-950" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2
              className="truncate font-display text-lg font-normal leading-tight text-zinc-950"
              title={tituloConversa}
            >
              {tituloConversa}
            </h2>
          </div>
          <span className="hidden rounded-md border border-[#1f1f23]/40 bg-white/75 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[.14em] text-zinc-800 sm:inline-block">
            HITL
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 border-[#1f1f23] bg-white text-zinc-950 shadow-[1px_1px_0_0_#1f1f23] transition hover:bg-[#f2ede1] sm:inline-flex"
            aria-label={
              expandido ? "Reduzir largura do assistente" : "Expandir largura do assistente"
            }
            aria-pressed={expandido}
            title={expandido ? "Reduzir largura" : "Expandir largura"}
            onClick={() => setExpandido((v) => !v)}
          >
            {expandido ? (
              <icones.reduzir className="h-4 w-4" aria-hidden="true" />
            ) : (
              <icones.expandir className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 border-[#1f1f23] bg-white text-zinc-950 shadow-[1px_1px_0_0_#1f1f23] transition hover:bg-rose-100"
            aria-label="Fechar assistente"
            title="Fechar (Esc)"
            onClick={() => store.fechar()}
          >
            <icones.fechar className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="border-b-2 border-dashed border-[#1f1f23]/25 bg-white/80 px-3 py-2">
        <div className="flex items-center gap-1.5">
          <div className="min-w-0 flex-1">
            <UiSelect
              id="assistente-conversa-select"
              value={valorConversaSelect}
              opcoes={opcoesConversas}
              compacto
              searchable={store.conversas.length > 5}
              disabled={store.enviandoMensagem}
              ariaLabel="Selecionar conversa"
              onChange={aoTrocarConversa}
            />
          </div>

          <button
            type="button"
            className="inline-flex h-[38px] shrink-0 items-center gap-1 rounded-xl border-2 border-[#1f1f23] bg-white px-2.5 text-xs font-bold text-zinc-950 shadow-[2px_2px_0_0_#1f1f23] transition hover:bg-[#f2ede1] disabled:cursor-not-allowed disabled:opacity-45"
            title={
              store.enviandoMensagem
                ? "Aguarde a resposta antes de iniciar nova conversa"
                : "Iniciar nova conversa"
            }
            disabled={store.enviandoMensagem}
            onClick={() => {
              if (!store.enviandoMensagem) store.novaConversa();
            }}
          >
            <icones.adicionar className="h-3.5 w-3.5" aria-hidden="true" />
            Nova
          </button>

          {podeExcluir && (
            <button
              type="button"
              className="inline-flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-xl border-2 border-[#1f1f23] bg-white text-zinc-800 shadow-[2px_2px_0_0_#1f1f23] transition hover:bg-rose-100 hover:text-rose-900 disabled:cursor-not-allowed disabled:opacity-45"
              disabled={store.removendoConversa || store.enviandoMensagem}
              aria-pressed={confirmandoExclusao}
              aria-label="Excluir conversas"
              title="Excluir conversa ou limpar antigas"
              onClick={() => setConfirmandoExclusao((v) => !v)}
            >
              <icones.excluir className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {confirmandoExclusao && (
          <div
            className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-rose-800 bg-rose-50 px-2.5 py-2 text-[11px]"
            role="region"
            aria-label="Confirmar exclusão de conversas"
          >
            <span className="font-bold text-rose-950">
              {store.conversaAtiva
                ? "Excluir conversa:"
                : `Limpar ${quantidadeOutrasConversas} conversa(s) antiga(s)?`}
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {store.conversaAtiva && (
                <button
                  type="button"
                  className="rounded-lg border border-rose-900 bg-rose-600 px-2 py-1 font-bold text-white transition hover:bg-rose-700 disabled:opacity-50"
                  disabled={store.removendoConversa || store.enviandoMensagem}
                  onClick={excluirConversaAtual}
                >
                  Atual
                </button>
              )}
              {quantidadeOutrasConversas > 0 && (
                <button
                  type="button"
                  className="rounded-lg border border-[#1f1f23] bg-amber-100 px-2 py-1 font-bold text-zinc-950 transition hover:bg-amber-200 disabled:opacity-50"
                  disabled={store.removendoConversa || store.enviandoMensagem}
                  onClick={excluirOutrasConversas}
                >
                  {store.conversaAtiva
                    ? `Antigas (${quantidadeOutrasConversas})`
                    : "Excluir todas"}
                </button>
              )}
              <button
                type="button"
                className="rounded-lg border border-[#1f1f23]/40 bg-white px-2 py-1 font-bold text-zinc-800 transition hover:bg-zinc-100"
                onClick={() => setConfirmandoExclusao(false)}
              >
                Cancelar
              </button>
            </div>
          </div>
        )}
      </div>

      <div ref={scrollRef} className="flex flex-1 flex-col gap-3 overflow-y-auto p-3.5">
        <AssistenteRadar
          radar={store.radar}
          carregando={store.carregandoRadar}
          erro={store.erroRadar}
          totalPendencias={store.totalPendenciasRadar}
          onAtualizar={() => void store.carregarRadar()}
          onPerguntar={(pergunta) => void enviar(pergunta)}
          onNavegar={() => store.fechar()}
        />

        {store.carregandoConversa ? (
          <div className="flex flex-1 items-center justify-center py-6 text-center text-xs font-medium text-zinc-600">
            Carregando conversa…
          </div>
        ) : store.mensagens.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center px-3 py-6 text-center">
            <div className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-2xl border-2 border-[#1f1f23] bg-[#fde68a] shadow-[3px_3px_0_0_#1f1f23]">
              <icones.assistente className="h-5 w-5 text-zinc-950" aria-hidden="true" />
            </div>
            <p className="font-display text-xl leading-tight text-zinc-950">
              Como posso ajudar hoje?
            </p>
            <p className="mt-1.5 max-w-[18rem] text-xs leading-relaxed text-zinc-600">
              Consulte saldos, faturas ou peça lançamentos. Toda alteração financeira pede sua
              confirmação antes.
            </p>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5">
              {sugestoes.map((sugestao) => (
                <button
                  key={sugestao}
                  type="button"
                  className="rounded-full border-2 border-[#1f1f23] bg-white px-2.5 py-1 text-[11px] font-bold text-zinc-900 shadow-[2px_2px_0_0_#1f1f23] transition hover:bg-[#a7f3d0] disabled:opacity-50"
                  disabled={store.enviandoMensagem}
                  onClick={() => void enviar(sugestao)}
                >
                  {sugestao}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            {store.mensagens.map((msg) => {
              const ehAssistente = msg.papel === "assistente";
              return (
                <div
                  key={msg.id}
                  className={`flex min-w-0 flex-col ${ehAssistente ? "items-start" : "items-end"}`}
                >
                  <div
                    className={`min-w-0 max-w-[88%] rounded-xl border-2 border-[#1f1f23] px-3 py-2 text-xs leading-relaxed shadow-[2px_2px_0_0_#1f1f23] ${
                      ehAssistente ? "bg-white text-zinc-900" : "bg-[#a7f3d0] text-zinc-950"
                    }`}
                  >
                    {ehAssistente ? (
                      <AssistenteMarkdown conteudo={msg.conteudo} />
                    ) : (
                      <p className="whitespace-pre-wrap break-words">{msg.conteudo}</p>
                    )}
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 px-1">
                    <span className="font-mono-num text-[10px] text-zinc-500">
                      {formatarTimestampUTC(msg.criadoEm)}
                    </span>
                    {ehAssistente && (
                      <button
                        type="button"
                        className="inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[10px] font-bold text-zinc-600 transition hover:bg-white hover:text-zinc-950"
                        aria-label={copiadoId === msg.id ? "Resposta copiada" : "Copiar resposta"}
                        title="Copiar resposta"
                        onClick={() => void copiarResposta(msg)}
                      >
                        <icones.copiar className="h-3 w-3" aria-hidden="true" />
                        <span aria-live="polite">{copiadoId === msg.id ? "Copiado!" : "Copiar"}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {store.propostas.length > 0 && (
          <div className="space-y-2">
            {store.propostas.map((proposta) => (
              <AssistenteCartaoHitl
                key={proposta.id}
                proposta={proposta}
                processando={store.processandoPropostaId === proposta.id}
                erroServidor={
                  store.erroPropostaId === proposta.id ? store.erroProposta : null
                }
                onConfirmar={(id, payload) => store.confirmarProposta(id, payload)}
                onCancelar={(id) => void store.cancelarProposta(id)}
              />
            ))}
          </div>
        )}

        {store.enviandoMensagem && (
          <div
            className="inline-flex self-start items-center gap-2 rounded-xl border-2 border-[#1f1f23] bg-white px-3 py-2 text-xs font-semibold text-zinc-700 shadow-[2px_2px_0_0_#1f1f23]"
            role="status"
            aria-live="polite"
          >
            <span
              className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-zinc-900 border-t-transparent"
              aria-hidden="true"
            />
            <span>
              {store.progresso
                ? descreverProgressoAssistente(store.progresso.etapa, store.progresso.detalhe)
                : "Analisando sua solicitação…"}
            </span>
          </div>
        )}
      </div>

      {store.erroChat && (
        <div
          className="mx-3.5 mb-2 rounded-xl border-2 border-rose-800 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-900"
          role="alert"
        >
          <p>{store.erroChat}</p>
          {store.ultimaPergunta && (
            conversaParaRecarregar !== null ? (
              <button
                type="button"
                className="mt-1.5 inline-flex items-center gap-1 rounded-lg border-2 border-rose-900 bg-white px-2.5 py-1 text-[11px] font-bold text-rose-950 shadow-[1px_1px_0_0_#9f1239] transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50"
                disabled={store.enviandoMensagem || store.carregandoConversa}
                onClick={() => void store.selecionarConversa(conversaParaRecarregar)}
              >
                <icones.desfazer className="h-3 w-3" aria-hidden="true" />
                Recarregar conversa
              </button>
            ) : (
              <button
                type="button"
                className="mt-1.5 inline-flex items-center gap-1 rounded-lg border-2 border-rose-900 bg-white px-2.5 py-1 text-[11px] font-bold text-rose-950 shadow-[1px_1px_0_0_#9f1239] transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50"
                disabled={store.enviandoMensagem}
                onClick={() => void enviar(store.ultimaPergunta ?? undefined)}
              >
                <icones.desfazer className="h-3 w-3" aria-hidden="true" />
                Tentar novamente
              </button>
            )
          )}
        </div>
      )}

      <form
        className="rounded-b-[14px] border-t-2 border-[#1f1f23] bg-white p-2.5"
        onSubmit={(evento) => {
          evento.preventDefault();
          void enviar();
        }}
      >
        <div className="flex items-end gap-1.5">
          <label className="sr-only" htmlFor="assistente-mensagem-input">
            Mensagem para o assistente
          </label>
          <textarea
            id="assistente-mensagem-input"
            ref={inputRef}
            value={texto}
            onChange={(evento) => setTexto(evento.target.value)}
            rows={1}
            maxLength={4000}
            placeholder="Pergunte algo ou peça um lançamento…"
            className="min-h-[44px] max-h-28 min-w-0 flex-1 resize-none rounded-xl border-2 border-[#1f1f23] bg-[#faf7f0] px-3 py-2.5 text-xs leading-5 text-zinc-900 placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            disabled={store.enviandoMensagem}
            onInput={ajustarAlturaInput}
            onKeyDown={aoTeclarInput}
          />
          <button
            type="button"
            className={`inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-xl border-2 border-[#1f1f23] text-zinc-950 shadow-[2px_2px_0_0_#1f1f23] transition disabled:cursor-not-allowed disabled:opacity-50 ${
              ditado.ouvindo
                ? "animate-pulse bg-rose-200 hover:brightness-95"
                : "bg-white hover:bg-[#f2ede1]"
            }`}
            aria-label={
              ditado.ouvindo
                ? "Parar ditado por voz"
                : ditado.suportado
                  ? "Ditar mensagem por voz"
                  : "Ditado por voz indisponível neste navegador"
            }
            aria-pressed={ditado.ouvindo}
            aria-describedby={!ditado.suportado ? "assistente-voz-indisponivel" : undefined}
            title={
              ditado.ouvindo
                ? "Parar ditado"
                : ditado.suportado
                  ? "Ditar por voz (pt-BR)"
                  : "Ditado por voz indisponível neste navegador"
            }
            disabled={!ditado.suportado || store.enviandoMensagem}
            onClick={() => ditado.alternar()}
          >
            {ditado.ouvindo ? (
              <icones.microfoneDesligado className="h-4 w-4" aria-hidden="true" />
            ) : (
              <icones.microfone className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
          <button
            type="submit"
            className="inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-xl border-2 border-[#1f1f23] bg-[#a7f3d0] text-zinc-950 shadow-[2px_2px_0_0_#1f1f23] transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={store.enviandoMensagem || !texto.trim()}
            aria-label="Enviar mensagem"
          >
            <icones.enviar className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1.5">
          <button
            type="button"
            className={`inline-flex items-center gap-1 rounded-lg border-2 border-[#1f1f23] px-2 py-1 text-[10px] font-bold text-zinc-900 shadow-[1px_1px_0_0_#1f1f23] transition disabled:cursor-not-allowed disabled:opacity-50 ${
              lerRespostas ? "bg-[#fde68a]" : "bg-white hover:bg-[#f2ede1]"
            }`}
            aria-label={
              leitura.suportado
                ? lerRespostas
                  ? "Desligar leitura das respostas"
                  : "Ler respostas em voz alta"
                : "Leitura por voz indisponível neste navegador"
            }
            aria-pressed={lerRespostas}
            aria-describedby={!leitura.suportado ? "assistente-voz-indisponivel" : undefined}
            title={
              leitura.suportado
                ? "Ler novas respostas do assistente em voz alta (pt-BR)"
                : "Leitura por voz indisponível neste navegador"
            }
            disabled={!leitura.suportado}
            onClick={() => setLerRespostas((v) => !v)}
          >
            {lerRespostas ? (
              <icones.pararLeitura className="h-3 w-3" aria-hidden="true" />
            ) : (
              <icones.ler className="h-3 w-3" aria-hidden="true" />
            )}
            <span>Ler respostas</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {ditado.ouvindo && (
              <span className="text-[10px] font-bold text-rose-700" role="status">
                Ouvindo… fale agora.
              </span>
            )}
            {avisoVozIndisponivel && (
              <span id="assistente-voz-indisponivel" className="text-[10px] text-zinc-500">
                {avisoVozIndisponivel}
              </span>
            )}
          </div>
        </div>

        {ditado.erro && (
          <p
            className="mt-1.5 rounded-lg border border-rose-800 bg-rose-50 px-2 py-1.5 text-[11px] font-semibold text-rose-900"
            role="alert"
          >
            {ditado.erro}
          </p>
        )}
        {leitura.erro && (
          <p
            className="mt-1.5 rounded-lg border border-rose-800 bg-rose-50 px-2 py-1.5 text-[11px] font-semibold text-rose-900"
            role="alert"
          >
            {leitura.erro}
          </p>
        )}
      </form>
    </aside>
  );
}
