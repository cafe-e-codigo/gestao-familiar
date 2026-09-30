<script setup lang="ts">
import { computed, nextTick, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { ErroApi } from "@/api/http";
import { useSessaoStore } from "@/stores/session";
import ErroEstado from "@/components/ui/ErroEstado.vue";
import UiButton from "@/components/ui/UiButton.vue";

/**
 * SPEC-UI §2.5 — tela única de entrada:
 *  - `GET /auth/status` `configurado:false` → criar senha inicial (one-shot;
 *    `409 ja-configurado` → reconsulta o status e mostra o login);
 *  - `configurado:true` → usuário + senha;
 *  - `401` → mensagem inline genérica "usuário ou senha inválidos";
 *  - sucesso → volta para `?redirect=` (ou `/visao-geral`); primeiro acesso
 *    cai em `/contas` ("crie a 1ª conta", SPEC-PROD §3-P0-1).
 */
const sessao = useSessaoStore();
const rota = useRoute();
const router = useRouter();

const usuario = ref("");
const senha = ref("");
const confirmacao = ref("");
const errosCampo = ref<Record<string, string>>({});
const falha = ref<ErroApi | null>(null);
const enviando = ref(false);
const usuarioRef = ref<HTMLInputElement | null>(null);
const senhaRef = ref<HTMLInputElement | null>(null);

const ehPrimeiroAcesso = computed(() => sessao.primeiroAcesso);
const ehCredencialInvalida = computed(() => falha.value?.status === 401);
const ehFalhaDeRede = computed(
  () => falha.value?.ehRede === true || (falha.value?.status ?? 0) >= 500,
);

const mensagemErroGeral = computed(() => {
  const atual = falha.value;
  if (!atual || ehCredencialInvalida.value) return "";
  if (atual.code === "ja-configurado") return "";
  if (atual.ehRede) return "Sem conexão com o servidor. Verifique e tente de novo.";
  if (atual.status >= 500) return "Falha do servidor. Tente novamente em instantes.";
  return atual.detail ?? "Não foi possível entrar.";
});

async function recarregarStatus() {
  falha.value = null;
  await sessao.iniciar(true);
}

async function enviar() {
  if (enviando.value) return;
  falha.value = null;
  errosCampo.value = {};

  if (!senha.value) {
    errosCampo.value.senha = "Informe a senha.";
    await nextTick();
    senhaRef.value?.focus();
    return;
  }

  enviando.value = true;
  try {
    if (ehPrimeiroAcesso.value) {
      if (senha.value !== confirmacao.value) {
        errosCampo.value = { confirmacao: "As senhas não conferem." };
        return;
      }
      await sessao.criarSenhaInicial(senha.value);
      // P0: primeiro acesso → login automático → /contas
      await router.replace("/contas");
      return;
    }

    if (!usuario.value.trim()) {
      errosCampo.value = { usuario: "Informe o usuário." };
      return;
    }

    await sessao.entrar(usuario.value.trim(), senha.value);
    const redirect = rota.query.redirect;
    const destino = typeof redirect === "string" && redirect.startsWith("/") ? redirect : "/visao-geral";
    await router.replace(destino);
  } catch (erro) {
    falha.value = erro instanceof ErroApi ? erro : new ErroApi(0, null, true);

    if (falha.value.code === "ja-configurado") {
      // corrida do one-shot: alguém já criou a senha → vira tela de login
      falha.value = null;
      senha.value = "";
      await sessao.iniciar(true);
      return;
    }

    if (falha.value.ehValidacao) {
      const mapa: Record<string, string> = {};
      for (const campo of falha.value.errosCampo) mapa[campo.field] = campo.message;
      errosCampo.value = mapa;
    }

    await nextTick();
    if (ehCredencialInvalida.value || Object.keys(errosCampo.value).length > 0) {
      senhaRef.value?.focus();
    } else {
      usuarioRef.value?.focus();
    }
  } finally {
    enviando.value = false;
  }
}
</script>

<template>
  <section class="nb-panel rounded-2xl bg-white p-6 sm:p-8">
    <p class="text-[10px] font-bold uppercase tracking-[.16em] text-zinc-600">
      {{ ehPrimeiroAcesso ? "Primeiro acesso" : "Bem-vindo de volta" }}
    </p>
    <h1 class="mt-1 font-display text-2xl font-bold">
      {{ ehPrimeiroAcesso ? "Crie a senha inicial" : "Entrar" }}
    </h1>
    <p class="mt-2 text-sm text-zinc-600">
      {{
        ehPrimeiroAcesso
          ? "Este orçamento é local e privado: defina a senha que destrava tudo."
          : "Use o usuário e a senha definidos neste dispositivo."
      }}
    </p>

    <ErroEstado
      v-if="sessao.erroBoot && !enviando"
      class="mt-5"
      :falha="sessao.erroBoot"
      :titulo="sessao.erroBoot.ehRede ? 'Sem conexão com o servidor' : 'Falha ao acessar o servidor'"
      @tentar="recarregarStatus"
    />

    <form novalidate class="mt-6 space-y-4" @submit.prevent="enviar">
      <div v-if="!ehPrimeiroAcesso">
        <label for="login-usuario" class="mb-1 block text-xs font-bold">Usuário</label>
        <input
          id="login-usuario"
          ref="usuarioRef"
          v-model="usuario"
          type="text"
          name="username"
          autocomplete="username"
          required
          class="w-full rounded-xl border-2 bg-white px-3 py-2.5 text-sm"
          :class="errosCampo.usuario ? 'border-rose-500' : 'border-zinc-950'"
          :aria-invalid="errosCampo.usuario ? 'true' : undefined"
          :aria-describedby="errosCampo.usuario ? 'erro-usuario' : undefined"
        />
        <p v-if="errosCampo.usuario" id="erro-usuario" class="mt-1 text-xs font-bold text-rose-700">
          {{ errosCampo.usuario }}
        </p>
      </div>

      <div>
        <label for="login-senha" class="mb-1 block text-xs font-bold">Senha</label>
        <input
          id="login-senha"
          ref="senhaRef"
          v-model="senha"
          type="password"
          :name="ehPrimeiroAcesso ? 'new-password' : 'current-password'"
          :autocomplete="ehPrimeiroAcesso ? 'new-password' : 'current-password'"
          required
          class="w-full rounded-xl border-2 bg-white px-3 py-2.5 text-sm"
          :class="errosCampo.senha ? 'border-rose-500' : 'border-zinc-950'"
          :aria-invalid="errosCampo.senha ? 'true' : undefined"
          :aria-describedby="errosCampo.senha ? 'erro-senha' : undefined"
        />
        <p v-if="errosCampo.senha" id="erro-senha" class="mt-1 text-xs font-bold text-rose-700">
          {{ errosCampo.senha }}
        </p>
      </div>

      <div v-if="ehPrimeiroAcesso">
        <label for="login-confirmacao" class="mb-1 block text-xs font-bold">Repita a senha</label>
        <input
          id="login-confirmacao"
          v-model="confirmacao"
          type="password"
          name="new-password"
          autocomplete="new-password"
          required
          class="w-full rounded-xl border-2 bg-white px-3 py-2.5 text-sm"
          :class="errosCampo.confirmacao ? 'border-rose-500' : 'border-zinc-950'"
          :aria-invalid="errosCampo.confirmacao ? 'true' : undefined"
          :aria-describedby="errosCampo.confirmacao ? 'erro-confirmacao' : undefined"
        />
        <p
          v-if="errosCampo.confirmacao"
          id="erro-confirmacao"
          class="mt-1 text-xs font-bold text-rose-700"
        >
          {{ errosCampo.confirmacao }}
        </p>
      </div>

      <p
        v-if="ehCredencialInvalida"
        class="rounded-xl border-2 border-rose-500 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-900"
        role="alert"
      >
        Usuário ou senha inválidos.
      </p>

      <p
        v-else-if="mensagemErroGeral"
        class="rounded-xl border-2 border-rose-500 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-900"
        role="alert"
      >
        {{ mensagemErroGeral }}
      </p>

      <p
        v-else-if="falha?.ehValidacao && Object.keys(errosCampo).length === 0"
        class="rounded-xl border-2 border-rose-500 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-900"
        role="alert"
      >
        {{ falha.detail ?? "Não foi possível concluir a operação." }}
      </p>

      <UiButton variante="dark" tipo="submit" :carregando="enviando" class="w-full">
        {{ ehPrimeiroAcesso ? "Criar senha e entrar" : "Entrar" }}
      </UiButton>

      <p v-if="ehFalhaDeRede" class="text-center text-xs text-zinc-600">
        Sem conexão com o servidor. Verifique e tente de novo.
      </p>
    </form>
  </section>
</template>
