<script setup lang="ts">
import { computed, ref } from "vue";
import { RouterLink, RouterView, useRoute, useRouter } from "vue-router";
import { icones } from "@/app/icons";
import { useDate } from "@/composables/useDate";
import { useSessaoStore } from "@/stores/session";
import ToastLive from "@/components/ui/ToastLive.vue";
import UiButton from "@/components/ui/UiButton.vue";

/**
 * SPEC-UI §2 — moldura P0:
 *   §2.1 sidebar fixa `w-64` (lg+) · §2.2 header sticky (saudação + data por
 *   extenso + CTA) · §2.3 menu P0 (4 itens) + rodapé "Sair" · §2.4 context bar
 *   (breadcrumb + h1) · §6 A8 skip-link · bottom-nav 4 slots (§8-6) ·
 *   drawer em <dialog> nativo (Esc/foco grátis) · banner de sessão expirada
 *   (INV-UI-1.4).
 *
 * P0: `/fechamentos`, `/limites` e `/relatórios` NÃO existem no menu.
 */
const route = useRoute();
const router = useRouter();
const sessao = useSessaoStore();
const { dataPorExtenso } = useDate();

const itens = [
  { caminho: "/visao-geral", rotulo: "Visão geral", icone: icones.visaoGeral },
  { caminho: "/lancamentos", rotulo: "Lançamentos", icone: icones.lancamentos },
  { caminho: "/contas", rotulo: "Contas", icone: icones.contas },
  { caminho: "/categorias", rotulo: "Categorias", icone: icones.categorias },
] as const;

const menu = ref<HTMLDialogElement | null>(null);
const tituloRota = computed(() => {
  const titulo = route.meta.titulo;
  return typeof titulo === "string" ? titulo : "Visão geral";
});

function abrirMenu() {
  const elemento = menu.value;
  if (!elemento || elemento.open) return;
  elemento.showModal();
}

function fecharMenu() {
  const elemento = menu.value;
  if (elemento?.open) elemento.close();
}

function novoLancamento() {
  void router.push({ path: "/lancamentos", query: { novo: "1" } });
}

async function sair() {
  fecharMenu();
  await sessao.sair();
  void router.replace("/login");
}

function entrarNovamente() {
  sessao.dispensarBanner();
  const destino = typeof route.fullPath === "string" ? route.fullPath : "/visao-geral";
  void router.push({ path: "/login", query: { redirect: destino } });
}
</script>

<template>
  <div class="min-h-screen bg-background lg:pl-64">
    <a href="#conteudo" class="skip-link">Pular para o conteúdo</a>

    <!-- §2.1 — sidebar fixa (lg+) -->
    <aside
      class="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r-2 border-zinc-950 bg-white lg:flex"
    >
      <div class="border-b-2 border-zinc-950 px-6 py-5">
        <p class="font-display text-lg font-bold leading-tight">Orçamento Familiar</p>
        <p class="mt-1 text-[10px] font-bold uppercase tracking-[.18em] text-zinc-600">
          Workspace · MVP
        </p>
      </div>

      <nav class="flex-1 space-y-1 p-4" aria-label="Navegação principal">
        <RouterLink
          v-for="item in itens"
          :key="item.caminho"
          :to="item.caminho"
          class="link-nav flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm"
        >
          <component :is="item.icone" class="nav-icone h-5 w-5" aria-hidden="true" />
          {{ item.rotulo }}
        </RouterLink>
      </nav>

      <div class="border-t-2 border-zinc-950 p-4">
        <p class="truncate text-xs font-bold">{{ sessao.nomeUsuario }}</p>
        <button
          type="button"
          class="mt-2 inline-flex items-center gap-2 rounded-xl px-2 py-2 text-xs font-bold text-zinc-700 transition hover:bg-zinc-100"
          @click="sair"
        >
          <component :is="icones.sair" class="h-4 w-4" aria-hidden="true" />
          Sair
        </button>
      </div>
    </aside>

    <!-- §2.2 — header sticky -->
    <header
      class="sticky top-0 z-30 border-b-2 border-zinc-950 bg-background/85 backdrop-blur-md"
    >
      <div class="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div class="flex min-w-0 items-center gap-3">
          <button
            type="button"
            class="nb-button shrink-0 rounded-lg bg-white p-2 lg:hidden"
            aria-label="Abrir menu"
            @click="abrirMenu"
          >
            <component :is="icones.mais" class="h-5 w-5" aria-hidden="true" />
          </button>
          <div class="min-w-0">
            <p class="truncate font-display text-lg font-bold leading-tight">
              Olá, {{ sessao.nomeUsuario }}.
            </p>
            <p class="truncate text-xs text-zinc-600">{{ dataPorExtenso() }}</p>
          </div>
        </div>

        <UiButton
          variante="dark"
          aria-label="Novo lançamento"
          class="shrink-0"
          @click="novoLancamento"
        >
          <component :is="icones.adicionar" class="h-4 w-4" aria-hidden="true" />
          <span class="hidden sm:inline">Novo lançamento</span>
        </UiButton>
      </div>
    </header>

    <main id="conteudo" class="mx-auto max-w-6xl px-4 pb-28 pt-6 sm:px-6 lg:pb-14" tabindex="-1">
      <!-- INV-UI-1.4 — 401 com form aberto: banner, sem redirect -->
      <div
        v-if="sessao.bannerExpirado"
        class="nb-panel mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-100 px-4 py-3"
        role="status"
      >
        <p class="text-sm font-bold text-amber-950">
          Sua sessão expirou. Entre novamente para continuar.
        </p>
        <div class="flex gap-2">
          <UiButton variante="light" @click="entrarNovamente">Entrar novamente</UiButton>
          <UiButton variante="light" @click="sessao.dispensarBanner()">Dispensar</UiButton>
        </div>
      </div>

      <!-- §2.4 — context bar -->
      <p class="text-[10px] font-bold uppercase tracking-[.18em] text-zinc-600">
        Workspace <span aria-hidden="true">›</span>
        <span class="sr-only">página atual:</span> {{ tituloRota }}
      </p>
      <h1 class="mt-1 font-display text-[clamp(1.6rem,4vw,2.2rem)] font-bold leading-[1.1]">
        {{ tituloRota }}
      </h1>

      <div class="mt-6"><RouterView /></div>
    </main>

    <!-- §8-6 — bottom-nav: 4 slots, alvo ≥ 44px, ícone 24px, rótulo ≥ 11px -->
    <nav
      class="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t-2 border-zinc-950 bg-white lg:hidden"
      aria-label="Navegação"
    >
      <RouterLink
        v-for="item in itens.slice(0, 3)"
        :key="item.caminho"
        :to="item.caminho"
        class="link-nav flex min-h-[56px] flex-col items-center justify-center gap-1 text-[11px] font-bold"
      >
        <component :is="item.icone" class="nav-icone h-6 w-6" aria-hidden="true" />
        {{ item.rotulo }}
      </RouterLink>
      <button
        type="button"
        class="flex min-h-[56px] flex-col items-center justify-center gap-1 text-[11px] font-bold"
        aria-label="Abrir menu com mais páginas"
        @click="abrirMenu"
      >
        <component :is="icones.mais" class="h-6 w-6" aria-hidden="true" />
        <span aria-hidden="true">Mais</span>
      </button>
    </nav>

    <!-- Drawer de navegação (mesmos destinos do P0) -->
    <dialog
      ref="menu"
      class="ui-menu"
      aria-label="Menu de páginas"
      @cancel.prevent="fecharMenu"
      @click.self="fecharMenu"
      @close="fecharMenu"
    >
      <div class="flex h-full w-full flex-col border-r-2 border-zinc-950 bg-white">
        <div class="flex items-center justify-between border-b-2 border-zinc-950 px-5 py-4">
          <div>
            <p class="font-display text-base font-bold leading-tight">Orçamento Familiar</p>
            <p class="mt-0.5 text-[10px] font-bold uppercase tracking-[.18em] text-zinc-600">
              Workspace · MVP
            </p>
          </div>
          <button
            type="button"
            class="nb-button rounded-lg bg-white p-2"
            aria-label="Fechar menu"
            @click="fecharMenu"
          >
            <component :is="icones.fechar" class="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <nav class="flex-1 space-y-1 p-4" aria-label="Navegação">
          <RouterLink
            v-for="item in itens"
            :key="item.caminho"
            :to="item.caminho"
            class="link-nav flex items-center gap-3 rounded-xl px-3 py-3 text-sm"
            @click="fecharMenu"
          >
            <component :is="item.icone" class="nav-icone h-5 w-5" aria-hidden="true" />
            {{ item.rotulo }}
          </RouterLink>
        </nav>

        <div class="border-t-2 border-zinc-950 p-4">
          <p class="truncate text-xs font-bold">{{ sessao.nomeUsuario }}</p>
          <button
            type="button"
            class="mt-2 inline-flex items-center gap-2 rounded-xl px-2 py-2 text-xs font-bold text-zinc-700 transition hover:bg-zinc-100"
            @click="sair"
          >
            <component :is="icones.sair" class="h-4 w-4" aria-hidden="true" />
            Sair
          </button>
        </div>
      </div>
    </dialog>

    <ToastLive />
  </div>
</template>

<style scoped>
.link-nav {
  border: 2px solid transparent;
  color: #3f3f46;
  transition:
    background-color 0.14s ease-out,
    box-shadow 0.14s ease-out;
}

.link-nav:hover {
  background: #f4f4f5;
  color: #18181b;
}

.link-nav.router-link-exact-active {
  border-color: #18181b;
  background: #ffffff;
  box-shadow: 3px 3px 0 #18181b;
  color: #18181b;
  font-weight: 700;
}

.link-nav.router-link-exact-active .nav-icone {
  color: #059669;
}

.ui-menu {
  position: fixed;
  inset: 0 auto 0 0;
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  width: min(20rem, 85vw);
  max-width: none;
  height: 100%;
  max-height: 100%;
}

.ui-menu::backdrop {
  background: rgba(24, 24, 27, 0.35);
  backdrop-filter: blur(2px);
}
</style>
