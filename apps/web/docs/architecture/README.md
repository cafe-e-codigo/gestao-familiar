# Arquitetura — web

- Arquitetura escolhida: SPA em camadas leves (DDD no backend, UI orientada a features no front)
- Stack: React + TypeScript + Vite
- Tipo: web

## Estrutura real (`apps/web/src/`)

- `app/` — bootstrap/apoio de aplicação: fontes self-hosted (`fonts.ts`), guarda de rotas (`guardaRotas.ts`), ícones e redirects.
- `api/` — cliente HTTP (`http.ts`) e módulos por recurso (`api/modules/*.ts`) tipados pelo contrato em `packages/contracts`.
- `pages/` — telas/rotas da SPA (Visão Geral, Lançamentos, Contas, Cartões, Categorias, Extrato, Investimentos, Login, NotFound).
- `components/` — componentes reutilizáveis:
  - `components/ui/` — primitivos de interface (inputs, botões, tabela, modal, toast, estados vazios/erro);
  - `components/domain/` — componentes de domínio (formulários, cards, gráficos, assistente/importações).
- `composables/` — hooks que orquestram cálculos e dados por tela/recurso (`useLancamentos`, `useCartoes`, `useMoney`, etc.).
- `stores/` — estado compartilhado leve (`createStore`, sessão, competência, catálogos, toasts, assistente, calculadora).
- `layouts/` — cascas de layout (`AppShell`, `AuthLayout`).
- `lib/` — utilitários genéricos (ex.: `cn`/classes).
- `assets/fonts/` — fontes `.woff2` e `fonts.css` self-hosted (paridade visual; não remover).
- `contexts/` — diretórios placeholder legados da scaffold, sem código de produção.

## Fluxo de dependência

`pages/` e `layouts/` compõem `components/`; `composables/` concentram efeitos e
cálculos consumindo `api/modules` e `stores/`; `app/` cuida de boot e proteção
de rotas. O front nunca importa código de `apps/api`: a fronteira é o pacote
`packages/contracts` e a API HTTP em `/api`.
