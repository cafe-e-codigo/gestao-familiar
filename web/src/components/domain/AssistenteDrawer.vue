<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { icones } from "@/app/icons";
import { useDate } from "@/composables/useDate";
import { useAssistenteStore } from "@/stores/assistente";
import AssistenteCartaoHitl from "@/components/domain/AssistenteCartaoHitl.vue";
import AssistenteRadar from "@/components/domain/AssistenteRadar.vue";
import UiSelect, { type OpcaoSelect } from "@/components/ui/UiSelect.vue";

const store = useAssistenteStore();
const { formatarTimestampUTC } = useDate();

const texto = ref("");
const confirmandoExclusao = ref(false);
const inputRef = ref<HTMLTextAreaElement | null>(null);
const scrollRef = ref<HTMLElement | null>(null);

const SUGESTOES_RAPIDAS = [
  "Resumo do mês",
  "Existe faturas abertas?",
  "Contas a vencer",
] as const;

const valorConversaSelect = computed<string>(() =>
  store.conversaAtiva ? String(store.conversaAtiva.id) : "",
);

const opcoesConversas = computed<OpcaoSelect[]>(() => [
  {
    valor: "",
    rotulo: "Nova conversa",
    descricao: "Iniciar diálogo em branco",
  },
  ...store.conversas.map((conv) => ({
    valor: String(conv.id),
    rotulo: conv.titulo || `Conversa #${conv.id}`,
    descricao: formatarTimestampUTC(conv.atualizadoEm),
  })),
]);

const quantidadeOutrasConversas = computed(() => {
  const ativaId = store.conversaAtiva?.id ?? null;
  return store.conversas.filter((c) => c.id !== ativaId).length;
});

const podeExcluir = computed(
  () => store.conversaAtiva !== null || store.conversas.length > 0,
);

function ajustarAlturaInput() {
  const el = inputRef.value;
  if (!el) return;
  el.style.height = "auto";
  el.style.height = `${Math.min(el.scrollHeight, 112)}px`;
}

async function rolarParaFim() {
  await nextTick();
  const el = scrollRef.value;
  if (el) {
    el.scrollTop = el.scrollHeight;
  }
}

watch(
  () => store.aberta,
  async (aberta) => {
    confirmandoExclusao.value = false;
    if (aberta) {
      await nextTick();
      ajustarAlturaInput();
      inputRef.value?.focus();
      void rolarParaFim();
    }
  },
);

watch(
  () => [store.mensagens.length, store.propostas.length, store.enviandoMensagem] as const,
  () => {
    if (store.aberta) void rolarParaFim();
  },
);

watch(
  () => store.conversaAtiva?.id,
  () => {
    confirmandoExclusao.value = false;
  },
);

async function enviar(perguntaOpcional?: string) {
  const conteudo = (perguntaOpcional ?? texto.value).trim();
  if (!conteudo || store.enviandoMensagem) return;
  const enviado = await store.enviarMensagem(conteudo);
  if (enviado && perguntaOpcional === undefined) {
    texto.value = "";
    await nextTick();
    ajustarAlturaInput();
    inputRef.value?.focus();
  }
}

async function perguntarDoRadar(pergunta: string) {
  await enviar(pergunta);
}

function aoTrocarConversa(valor: string | number) {
  const textoValor = String(valor);
  confirmandoExclusao.value = false;
  if (!textoValor) {
    store.novaConversa();
    return;
  }
  const id = Number(textoValor);
  if (Number.isInteger(id) && id > 0) {
    void store.selecionarConversa(id);
  }
}

async function excluirConversaAtual() {
  const ativa = store.conversaAtiva;
  if (!ativa) return;
  const ok = await store.removerConversa(ativa.id);
  if (ok) confirmandoExclusao.value = false;
}

async function excluirOutrasConversas() {
  await store.limparConversasAntigas();
  confirmandoExclusao.value = false;
}

function aoTeclarInput(e: KeyboardEvent) {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    void enviar();
  }
}

function aoTeclarDrawer(e: KeyboardEvent) {
  if (e.key === "Escape") {
    if (confirmandoExclusao.value) {
      e.preventDefault();
      confirmandoExclusao.value = false;
      return;
    }
    e.preventDefault();
    store.fechar();
  }
}
</script>

<template>
  <aside
    v-if="store.aberta"
    role="dialog"
    aria-modal="false"
    aria-label="Assistente financeiro"
    class="paper-grid fixed inset-x-2 bottom-2 top-14 z-[55] flex flex-col rounded-2xl border-2 border-[#1f1f23] bg-[#faf7f0] shadow-[5px_5px_0_0_#1f1f23] outline-none sm:inset-x-auto sm:bottom-4 sm:right-4 sm:top-16 sm:w-[min(28rem,calc(100vw-2rem))]"
    @keydown="aoTeclarDrawer"
  >
    <!-- Cabeçalho Caderno -->
    <div
      class="flex items-center justify-between gap-2 rounded-t-[14px] border-b-2 border-[#1f1f23] bg-[#fde68a] px-3.5 py-2.5"
    >
      <div class="flex min-w-0 items-center gap-2">
        <span
          class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 border-[#1f1f23] bg-white shadow-[1px_1px_0_0_#1f1f23]"
        >
          <component :is="icones.assistente" class="h-4 w-4 text-zinc-950" aria-hidden="true" />
        </span>
        <div class="min-w-0">
          <h2 class="truncate font-display text-lg font-normal leading-tight text-zinc-950">
            Assistente financeiro
          </h2>
        </div>
        <span
          class="hidden rounded-md border border-[#1f1f23]/40 bg-white/75 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[.14em] text-zinc-800 sm:inline-block"
        >
          HITL
        </span>
      </div>

      <button
        type="button"
        class="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 border-[#1f1f23] bg-white text-zinc-950 shadow-[1px_1px_0_0_#1f1f23] transition hover:bg-rose-100"
        aria-label="Fechar assistente"
        title="Fechar (Esc)"
        @click="store.fechar()"
      >
        <component :is="icones.fechar" class="h-4 w-4" aria-hidden="true" />
      </button>
    </div>

    <!-- Barra de conversas com UiSelect do Design System -->
    <div class="border-b-2 border-dashed border-[#1f1f23]/25 bg-white/80 px-3 py-2">
      <div class="flex items-center gap-1.5">
        <div class="min-w-0 flex-1">
          <UiSelect
            id="assistente-conversa-select"
            :model-value="valorConversaSelect"
            :opcoes="opcoesConversas"
            :compacto="true"
            :searchable="store.conversas.length > 5"
            aria-label="Selecionar conversa"
            @update:model-value="aoTrocarConversa"
          />
        </div>

        <button
          type="button"
          class="inline-flex h-[38px] shrink-0 items-center gap-1 rounded-xl border-2 border-[#1f1f23] bg-white px-2.5 text-xs font-bold text-zinc-950 shadow-[2px_2px_0_0_#1f1f23] transition hover:bg-[#f2ede1]"
          title="Iniciar nova conversa"
          @click="store.novaConversa()"
        >
          <component :is="icones.adicionar" class="h-3.5 w-3.5" aria-hidden="true" />
          Nova
        </button>

        <button
          v-if="podeExcluir"
          type="button"
          class="inline-flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-xl border-2 border-[#1f1f23] bg-white text-zinc-800 shadow-[2px_2px_0_0_#1f1f23] transition hover:bg-rose-100 hover:text-rose-900 disabled:cursor-not-allowed disabled:opacity-45"
          :disabled="store.removendoConversa || store.enviandoMensagem"
          :aria-pressed="confirmandoExclusao"
          aria-label="Excluir conversas"
          title="Excluir conversa ou limpar antigas"
          @click="confirmandoExclusao = !confirmandoExclusao"
        >
          <component :is="icones.excluir" class="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <!-- Confirmação inline de exclusão (sem window.confirm) -->
      <div
        v-if="confirmandoExclusao"
        class="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-rose-800 bg-rose-50 px-2.5 py-2 text-[11px]"
        role="region"
        aria-label="Confirmar exclusão de conversas"
      >
        <span class="font-bold text-rose-950">
          {{
            store.conversaAtiva
              ? "Excluir conversa:"
              : `Limpar ${quantidadeOutrasConversas} conversa(s) antiga(s)?`
          }}
        </span>
        <div class="flex flex-wrap items-center gap-1.5">
          <button
            v-if="store.conversaAtiva"
            type="button"
            class="rounded-lg border border-rose-900 bg-rose-600 px-2 py-1 font-bold text-white transition hover:bg-rose-700 disabled:opacity-50"
            :disabled="store.removendoConversa"
            @click="excluirConversaAtual"
          >
            Atual
          </button>
          <button
            v-if="quantidadeOutrasConversas > 0"
            type="button"
            class="rounded-lg border border-[#1f1f23] bg-amber-100 px-2 py-1 font-bold text-zinc-950 transition hover:bg-amber-200 disabled:opacity-50"
            :disabled="store.removendoConversa"
            @click="excluirOutrasConversas"
          >
            {{ store.conversaAtiva ? `Antigas (${quantidadeOutrasConversas})` : "Excluir todas" }}
          </button>
          <button
            type="button"
            class="rounded-lg border border-[#1f1f23]/40 bg-white px-2 py-1 font-bold text-zinc-800 transition hover:bg-zinc-100"
            @click="confirmandoExclusao = false"
          >
            Cancelar
          </button>
        </div>
      </div>
    </div>

    <!-- Área rolável: Radar + Chat (com empty state centralizado) + Propostas HITL -->
    <div ref="scrollRef" class="flex flex-1 flex-col gap-3 overflow-y-auto p-3.5">
      <AssistenteRadar
        :radar="store.radar"
        :carregando="store.carregandoRadar"
        :erro="store.erroRadar"
        :total-pendencias="store.totalPendenciasRadar"
        @atualizar="store.carregarRadar()"
        @perguntar="perguntarDoRadar"
        @navegar="store.fechar()"
      />

      <!-- Carregando histórico -->
      <div
        v-if="store.carregandoConversa"
        class="flex flex-1 items-center justify-center py-6 text-center text-xs font-medium text-zinc-600"
      >
        Carregando conversa…
      </div>

      <!-- Placeholder centralizado quando não há mensagens -->
      <div
        v-else-if="store.mensagens.length === 0"
        class="flex flex-1 flex-col items-center justify-center px-3 py-6 text-center"
      >
        <div
          class="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-2xl border-2 border-[#1f1f23] bg-[#fde68a] shadow-[3px_3px_0_0_#1f1f23]"
        >
          <component :is="icones.assistente" class="h-5 w-5 text-zinc-950" aria-hidden="true" />
        </div>
        <p class="font-display text-xl leading-tight text-zinc-950">Como posso ajudar hoje?</p>
        <p class="mt-1.5 max-w-[18rem] text-xs leading-relaxed text-zinc-600">
          Consulte saldos, faturas ou peça lançamentos. Toda alteração financeira pede sua confirmação antes.
        </p>

        <div class="mt-4 flex flex-wrap items-center justify-center gap-1.5">
          <button
            v-for="sugestao in SUGESTOES_RAPIDAS"
            :key="sugestao"
            type="button"
            class="rounded-full border-2 border-[#1f1f23] bg-white px-2.5 py-1 text-[11px] font-bold text-zinc-900 shadow-[2px_2px_0_0_#1f1f23] transition hover:bg-[#a7f3d0] disabled:opacity-50"
            :disabled="store.enviandoMensagem"
            @click="enviar(sugestao)"
          >
            {{ sugestao }}
          </button>
        </div>
      </div>

      <!-- Feed de mensagens -->
      <div v-else class="space-y-2.5">
        <div
          v-for="msg in store.mensagens"
          :key="msg.id"
          class="flex flex-col"
          :class="msg.papel === 'usuario' ? 'items-end' : 'items-start'"
        >
          <div
            class="max-w-[88%] rounded-xl border-2 border-[#1f1f23] px-3 py-2 text-xs leading-relaxed shadow-[2px_2px_0_0_#1f1f23]"
            :class="
              msg.papel === 'usuario'
                ? 'bg-[#a7f3d0] text-zinc-950'
                : 'bg-white text-zinc-900'
            "
          >
            <p class="whitespace-pre-wrap break-words">{{ msg.conteudo }}</p>
          </div>
          <span class="mt-0.5 px-1 font-mono-num text-[10px] text-zinc-500">
            {{ formatarTimestampUTC(msg.criadoEm) }}
          </span>
        </div>
      </div>

      <!-- Propostas HITL -->
      <div v-if="store.propostas.length > 0" class="space-y-2">
        <p
          v-if="store.erroProposta"
          class="rounded-xl border-2 border-rose-800 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-900"
          role="alert"
        >
          {{ store.erroProposta }}
        </p>

        <AssistenteCartaoHitl
          v-for="proposta in store.propostas"
          :key="proposta.id"
          :proposta="proposta"
          :processando="store.processandoPropostaId === proposta.id"
          @confirmar="store.confirmarProposta"
          @cancelar="store.cancelarProposta"
        />
      </div>

      <div
        v-if="store.enviandoMensagem"
        class="inline-flex self-start items-center gap-2 rounded-xl border-2 border-[#1f1f23] bg-white px-3 py-2 text-xs font-semibold text-zinc-700 shadow-[2px_2px_0_0_#1f1f23]"
        role="status"
      >
        Analisando sua solicitação…
      </div>
    </div>

    <!-- Erro de chat -->
    <div
      v-if="store.erroChat"
      class="mx-3.5 mb-2 rounded-xl border-2 border-rose-800 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-900"
      role="alert"
    >
      {{ store.erroChat }}
    </div>

    <!-- Campo de envio com placeholder centralizado verticalmente -->
    <form
      class="rounded-b-[14px] border-t-2 border-[#1f1f23] bg-white p-2.5"
      @submit.prevent="enviar()"
    >
      <div class="flex items-end gap-2">
        <label class="sr-only" for="assistente-mensagem-input">Mensagem para o assistente</label>
        <textarea
          id="assistente-mensagem-input"
          ref="inputRef"
          v-model="texto"
          rows="1"
          maxlength="4000"
          placeholder="Pergunte algo ou peça um lançamento…"
          class="min-h-[44px] max-h-28 flex-1 resize-none rounded-xl border-2 border-[#1f1f23] bg-[#faf7f0] px-3 py-2.5 text-xs leading-5 text-zinc-900 placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-emerald-600"
          :disabled="store.enviandoMensagem"
          @input="ajustarAlturaInput"
          @keydown="aoTeclarInput"
        />
        <button
          type="submit"
          class="inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-xl border-2 border-[#1f1f23] bg-[#a7f3d0] text-zinc-950 shadow-[2px_2px_0_0_#1f1f23] transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50"
          :disabled="store.enviandoMensagem || !texto.trim()"
          aria-label="Enviar mensagem"
        >
          <component :is="icones.enviar" class="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </form>
  </aside>
</template>
