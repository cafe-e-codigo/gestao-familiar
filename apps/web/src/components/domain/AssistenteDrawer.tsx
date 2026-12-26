import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { icones } from "@/app/icons";
import { useDate } from "@/composables/useDate";
import { useAssistenteStore } from "@/stores/assistente";
import { AssistenteCartaoHitl } from "@/components/domain/AssistenteCartaoHitl";
import { AssistenteRadar } from "@/components/domain/AssistenteRadar";
import { UiSelect, type OpcaoSelect } from "@/components/ui/UiSelect";

const SUGESTOES_RAPIDAS = [
  "Resumo do mês",
  "Existe faturas abertas?",
  "Contas a vencer",
] as const;

export function AssistenteDrawer() {
  const store = useAssistenteStore();
  const { formatarTimestampUTC } = useDate();

  const [texto, setTexto] = useState("");
  const [confirmandoExclusao, setConfirmandoExclusao] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const valorConversaSelect = store.conversaAtiva ? String(store.conversaAtiva.id) : "";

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
    }
  }, [store.aberta]);

  useEffect(() => {
    if (store.aberta) rolarParaFim();
  }, [store.aberta, store.mensagens.length, store.propostas.length, store.enviandoMensagem]);

  useEffect(() => {
    setConfirmandoExclusao(false);
  }, [store.conversaAtiva?.id]);

  async function enviar(perguntaOpcional?: string) {
    const conteudo = (perguntaOpcional ?? texto).trim();
    if (!conteudo || store.enviandoMensagem) return;
    const enviado = await store.enviarMensagem(conteudo);
    if (enviado && perguntaOpcional === undefined) {
      setTexto("");
      requestAnimationFrame(() => {
        ajustarAlturaInput();
        inputRef.current?.focus();
      });
    }
  }

  function aoTrocarConversa(valor: string | number) {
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
    const ativa = store.conversaAtiva;
    if (!ativa) return;
    const ok = await store.removerConversa(ativa.id);
    if (ok) setConfirmandoExclusao(false);
  }

  async function excluirOutrasConversas() {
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
    if (e.key === "Escape") {
      if (confirmandoExclusao) {
        e.preventDefault();
        setConfirmandoExclusao(false);
        return;
      }
      e.preventDefault();
      store.fechar();
    }
  }

  if (!store.aberta) return null;

  return (
    <aside
      role="dialog"
      aria-modal="false"
      aria-label="Assistente financeiro"
      className="paper-grid fixed inset-x-2 bottom-2 top-14 z-[55] flex flex-col rounded-2xl border-2 border-[#1f1f23] bg-[#faf7f0] shadow-[5px_5px_0_0_#1f1f23] outline-none sm:inset-x-auto sm:bottom-4 sm:right-4 sm:top-16 sm:w-[min(28rem,calc(100vw-2rem))]"
      onKeyDown={aoTeclarDrawer}
    >
      <div className="flex items-center justify-between gap-2 rounded-t-[14px] border-b-2 border-[#1f1f23] bg-[#fde68a] px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 border-[#1f1f23] bg-white shadow-[1px_1px_0_0_#1f1f23]">
            <icones.assistente className="h-4 w-4 text-zinc-950" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="truncate font-display text-lg font-normal leading-tight text-zinc-950">
              Assistente financeiro
            </h2>
          </div>
          <span className="hidden rounded-md border border-[#1f1f23]/40 bg-white/75 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[.14em] text-zinc-800 sm:inline-block">
            HITL
          </span>
        </div>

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

      <div className="border-b-2 border-dashed border-[#1f1f23]/25 bg-white/80 px-3 py-2">
        <div className="flex items-center gap-1.5">
          <div className="min-w-0 flex-1">
            <UiSelect
              id="assistente-conversa-select"
              value={valorConversaSelect}
              opcoes={opcoesConversas}
              compacto
              searchable={store.conversas.length > 5}
              ariaLabel="Selecionar conversa"
              onChange={aoTrocarConversa}
            />
          </div>

          <button
            type="button"
            className="inline-flex h-[38px] shrink-0 items-center gap-1 rounded-xl border-2 border-[#1f1f23] bg-white px-2.5 text-xs font-bold text-zinc-950 shadow-[2px_2px_0_0_#1f1f23] transition hover:bg-[#f2ede1]"
            title="Iniciar nova conversa"
            onClick={() => store.novaConversa()}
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
                  disabled={store.removendoConversa}
                  onClick={excluirConversaAtual}
                >
                  Atual
                </button>
              )}
              {quantidadeOutrasConversas > 0 && (
                <button
                  type="button"
                  className="rounded-lg border border-[#1f1f23] bg-amber-100 px-2 py-1 font-bold text-zinc-950 transition hover:bg-amber-200 disabled:opacity-50"
                  disabled={store.removendoConversa}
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
              {SUGESTOES_RAPIDAS.map((sugestao) => (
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
            {store.mensagens.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.papel === "usuario" ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[88%] rounded-xl border-2 border-[#1f1f23] px-3 py-2 text-xs leading-relaxed shadow-[2px_2px_0_0_#1f1f23] ${
                    msg.papel === "usuario"
                      ? "bg-[#a7f3d0] text-zinc-950"
                      : "bg-white text-zinc-900"
                  }`}
                >
                  <p className="whitespace-pre-wrap break-words">{msg.conteudo}</p>
                </div>
                <span className="mt-0.5 px-1 font-mono-num text-[10px] text-zinc-500">
                  {formatarTimestampUTC(msg.criadoEm)}
                </span>
              </div>
            ))}
          </div>
        )}

        {store.propostas.length > 0 && (
          <div className="space-y-2">
            {store.erroProposta && (
              <p
                className="rounded-xl border-2 border-rose-800 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-900"
                role="alert"
              >
                {store.erroProposta}
              </p>
            )}

            {store.propostas.map((proposta) => (
              <AssistenteCartaoHitl
                key={proposta.id}
                proposta={proposta}
                processando={store.processandoPropostaId === proposta.id}
                onConfirmar={(id) => void store.confirmarProposta(id)}
                onCancelar={(id) => void store.cancelarProposta(id)}
              />
            ))}
          </div>
        )}

        {store.enviandoMensagem && (
          <div
            className="inline-flex self-start items-center gap-2 rounded-xl border-2 border-[#1f1f23] bg-white px-3 py-2 text-xs font-semibold text-zinc-700 shadow-[2px_2px_0_0_#1f1f23]"
            role="status"
          >
            Analisando sua solicitação…
          </div>
        )}
      </div>

      {store.erroChat && (
        <div
          className="mx-3.5 mb-2 rounded-xl border-2 border-rose-800 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-900"
          role="alert"
        >
          {store.erroChat}
        </div>
      )}

      <form
        className="rounded-b-[14px] border-t-2 border-[#1f1f23] bg-white p-2.5"
        onSubmit={(evento) => {
          evento.preventDefault();
          void enviar();
        }}
      >
        <div className="flex items-end gap-2">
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
            className="min-h-[44px] max-h-28 flex-1 resize-none rounded-xl border-2 border-[#1f1f23] bg-[#faf7f0] px-3 py-2.5 text-xs leading-5 text-zinc-900 placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            disabled={store.enviandoMensagem}
            onInput={ajustarAlturaInput}
            onKeyDown={aoTeclarInput}
          />
          <button
            type="submit"
            className="inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-xl border-2 border-[#1f1f23] bg-[#a7f3d0] text-zinc-950 shadow-[2px_2px_0_0_#1f1f23] transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={store.enviandoMensagem || !texto.trim()}
            aria-label="Enviar mensagem"
          >
            <icones.enviar className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </form>
    </aside>
  );
}
