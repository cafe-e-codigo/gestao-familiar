import { createApp } from "vue";
import { createPinia } from "pinia";
import App from "./App.vue";
import router from "./app/router";
import { registrarTratamento401, useSessaoStore } from "./stores/session";
import { loadFonts } from "./app/fonts";
import "./index.css";

/* SPEC-UI §13 — dispara o download das .woff2 já no boot (rede de segurança
 * do @font-face declarativo; ver `app/fonts.ts`). */
loadFonts();

const app = createApp(App);
const pinia = createPinia();

app.use(pinia);
app.use(router);

/**
 * INV-UI-1.4 (SPEC-UI §7) — ramo único de 401 vindo do `http.ts`:
 * form aberto → banner "sessão expirada"; sem form → `/login?redirect=`.
 * Registrado fora do store para não criar ciclo store ↔ router.
 */
registrarTratamento401(
  () => useSessaoStore(pinia),
  (destino) => {
    void router.push(destino);
  },
  () => router.currentRoute.value,
);

app.mount("#app");
