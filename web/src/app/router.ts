import { createRouter, createWebHistory } from "vue-router";
import { sanitizarRedirect } from "@/app/redirect";
import { useSessaoStore } from "@/stores/session";

/**
 * SPEC-UI §1 — árvore de rotas do P0 (§2.5):
 * `/login` · `/visao-geral` · `/lancamentos` · `/contas` · `/categorias`.
 * `/fechamentos`, `/limites` e `/relatórios` NÃO existem em P0.
 * Rotas = componentes de página, lazy; layouts em rota pai (§1-4).
 */
const router = createRouter({
  history: createWebHistory(),
  scrollBehavior: () => ({ top: 0 }),
  routes: [
    {
      path: "/login",
      component: () => import("@/layouts/AuthLayout.vue"),
      children: [
        {
          path: "",
          name: "login",
          component: () => import("@/pages/Login.vue"),
          meta: { titulo: "Entrar" },
        },
      ],
    },
    {
      path: "/",
      component: () => import("@/layouts/AppShell.vue"),
      children: [
        { path: "", redirect: "/visao-geral" },
        {
          path: "visao-geral",
          name: "visao-geral",
          component: () => import("@/pages/VisaoGeral.vue"),
          meta: { titulo: "Visão geral", requerAuth: true },
        },
        {
          path: "lancamentos",
          name: "lancamentos",
          component: () => import("@/pages/Lancamentos.vue"),
          meta: { titulo: "Lançamentos", requerAuth: true },
        },
        {
          path: "contas",
          name: "contas",
          component: () => import("@/pages/Contas.vue"),
          meta: { titulo: "Contas", requerAuth: true },
        },
        {
          path: "contas/:id/extrato",
          name: "conta-extrato",
          component: () => import("@/pages/ExtratoConta.vue"),
          meta: { titulo: "Extrato da conta", requerAuth: true },
        },
        {
          path: "cartoes",
          name: "cartoes",
          component: () => import("@/pages/Cartoes.vue"),
          meta: { titulo: "Cartões", requerAuth: true },
        },
        {
          path: "categorias",
          name: "categorias",
          component: () => import("@/pages/Categorias.vue"),
          meta: { titulo: "Categorias", requerAuth: true },
        },
        {
          path: ":caminho(.*)*",
          name: "nao-encontrada",
          component: () => import("@/pages/NotFound.vue"),
          meta: { titulo: "Página não encontrada", requerAuth: true },
        },
      ],
    },
  ],
});

/**
 * Boot + guarda de sessão:
 *  - primeira navegação roda `GET /auth/status` + `GET /auth/sessao` uma vez;
 *  - rota protegida sem sessão → `/login?redirect=` (preserva a rota);
 *  - `/login` já autenticado → volta para o `redirect` pedido.
 */
router.beforeEach(async (to) => {
  const sessao = useSessaoStore();

  if (sessao.status === "desconhecido") await sessao.iniciar();

  const requerAuth = to.meta.requerAuth === true;

  if (requerAuth && !sessao.autenticado) {
    return { path: "/login", query: { redirect: to.fullPath } };
  }

  if (to.path === "/login" && sessao.autenticado) {
    return sanitizarRedirect(to.query.redirect);
  }

  if (to.path === "/login" && sessao.status === "desconhecido") {
    return "/visao-geral";
  }

  return true;
});

export default router;
