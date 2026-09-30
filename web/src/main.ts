import { createApp } from "vue";
import { createPinia } from "pinia";
import App from "./App.vue";
import router from "./app/router";
import { registrarTratamento401, useSessaoStore } from "./stores/session";
import "./index.css";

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
