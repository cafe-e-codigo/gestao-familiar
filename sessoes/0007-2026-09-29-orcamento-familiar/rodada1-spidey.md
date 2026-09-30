# RODADA 1 — Spidey (Conselho Frontend) — Sessão 0007 (Orçamento Familiar MVP)

Arquivo: `$OUT/rodada1-spidey.md`
Levantamento do referencial executado conforme pauta (tarefa conjunta Spidey + Lex) → **Anexo A**.
Nenhuma `maestri ask` enviada (rodada 1 = posição; dúvidas listadas no item 3).

---

## 1. Posição

O referencial entrega um **sistema visual completo e um protótipo de interação**, mas **zero arquitetura de front**: as 4 views são `useState` dentro de um único componente (`client/src/pages/Home.tsx:74-86`) e a troca de "tela" não é rota (`Home.tsx:129-132`). A SPEC-UI deve fazer quatro traduções — (a) os tokens visuais do `client/src/index.css:6-79` viram `@theme` do Tailwind v4, (b) as 4 views viram rotas lazy sob um `AppShell` (sidebar desktop + bottom-nav mobile), (c) o acesso a dados sai de `useState`/mock para uma camada HTTP tipada + Pinia, (d) os **déficits de acessibilidade do referencial são corrigidos na spec, não copiados** (modal sem foco/teclado, anel de foco com contraste 1,5:1). Recomendo SPA Vite + Vue 3 `<script setup>` + Vue Router + Pinia + client HTTP tipado, sem SSR e sem libs de gráfico pesadas — localhost, single-user, sem SEO justificam a menor superfície.

---

## 2. Trade-offs

### T1 — Build/alvo: SPA Vite vs Nuxt (SSR)

| | Pros | Contras |
|---|---|---|
| **A) Vite + Vue 3 SPA** (recomendado) | Sem servidor de app extra (o Nest já existe); build estático simples de servir no Docker (Thor); hidratação zero; `@heroicons/vue` e Tailwind v4 saem do box padrão; ThoughtWorks Tech Radar coloca Vite em **Adopt** | Sem HTML inicial do conteúdo (irrelevante: app atrás de login, single-user, sem SEO) |
| **B) Nuxt (SSR/híbrido)** | HTML inicial, roteamento automático por arquivo | Adiciona um servidor Node **além** do Nest (custo operacional duplicado no compose do Thor), desacoplado do domínio hexagonal (Vision), overkill p/ localhost — 12-factor trata processos como stateless, não exige SSR |

**Recomendação: A.** SSR hoje seria um ADR de Nygard caro: decisão de infraestrutura para um app autenticado local.

**Estrutura-alvo proposta** (nada de código reaproveitado — valores e regras, não arquivos):

```
web/
  src/
    app/            router.ts (lazy imports), plugins (pinia, i18n-lite pt-BR)
    layouts/        AppShell.vue (aside lg:w-64 + header sticky + bottom-nav lg:hidden)
                    AuthLayout.vue
    pages/          Login.vue, VisaoGeral.vue, Lancamentos.vue, Contas.vue,
                    Limites.vue, Relatorios.vue, Fechamento.vue, Categorias.vue,
                    Configuracoes.vue, NotFound.vue
    components/
      ui/           NbPanel, NbButton, NbChip, MetricCard, SectionTitle, StatusBadge,
                    MoneyValue, EmptyState, ModalDialog (<dialog>), DataTable
      domain/       LancamentoForm, LancamentoRow, ContaCard, FaturaCard,
                    LimiteBar, GraficoCategorias
    composables/    useCompetencia(), useLancamentosFiltrados(), useMoney(), useToast()
    stores/         session.ts, competencia.ts, catalogos.ts (categorias/contas/cartões)
    api/            http.ts, modules/{auth,lancamentos,categorias,contas,cartoes,
                    limites,fechamentos,relatorios}.ts, types.ts
    assets/fonts/   Space Grotesk / DM Sans / IBM Plex Mono (self-hosted .woff2)
  index.css         @import "tailwindcss"; @theme { ...tokens... }  (CSS-first, v4)
  vite.config.ts    proxy /api -> Nest em dev
```

### T2 — Rotas/telas: URL como fonte de verdade vs view em store

| | Pros | Contras |
|---|---|---|
| **A) Vue Router, 1 rota por view, filtros na query** (recomendado) | Deep-link (`/lancamentos?status=pending&q=mercado&m=2026-08`), voltar/avançar do navegador funciona, `<title>` e `h1` por rota, code-splitting por rota (Core Web Vitals) | Exige mapear `search`/`statusFilter` (`Home.tsx:79-80`) para `route.query` |
| **B) Manter view em store, como o referencial** | Menos código inicial | Botão "voltar" quebra, filtros não compartilham, tudo em um bundle, sem URL |

**Mapa de rotas proposto:**

| Rota | Tela | Origem |
|---|---|---|
| `/login` | usuário+senha local (AuthLayout) | **nova** (não existe no referencial) |
| `/` → `/visao-geral` | Visão geral (`Overview`, `Home.tsx:143-145`) | referencial |
| `/lancamentos` | Lançamentos (`TransactionsPage`, `Home.tsx:151-161`) | referencial |
| `/contas` | Contas e cartões (`AccountsPage`, `Home.tsx:163`) | referencial |
| `/limites` | Orçamento e limites (re-escrita de `GoalsPage`, `Home.tsx:165`) | referencial **cortado** (ver item 5.2) |
| `/relatorios` | relatórios/gráficos | **nova** — escopo do MVP não tem tela no referencial |
| `/fechamentos` | fechamento mensal | **nova** — idem |
| `/categorias`, `/configuracoes` | CRUD de categorias, preferências | **novas** (o "Preferências" do rodapé é `toast("em breve")`, `Home.tsx:121`) |
| `*` | NotFound | referencial tem `pages/NotFound.tsx` |

**CRUD criar/editar lançamento:** recomendo **modal dirigido por rota** (`/lancamentos?novo=1` / `?editar=<id>`) em `<dialog>` nativo, não componente-de-tela — mantém deep-link, "voltar" fecha o modal, e o `<dialog>` nativo dá foco e Esc de graça (sem JS extra para focus trap, que é exatamente o tipo de coisa que o CSS/DOM já resolve).

### T3 — Estado: Pinia + query de servidor vs Pinia só vs composables puros

| | Pros | Contras |
|---|---|---|
| **A) Pinia (estado de sessão/UX) + composáveis de query tipados** (recomendado) | Separa estado de **cliente** (sessão, competência, catálogos) de estado de **servidor** (queries por rota); Pinia é a gestão de estado oficial da Vue; sem dependência nova | Cache/invalidação feito à mão |
| **B) Pinia + TanStack Query (`@tanstack/vue-query`)** | Cache, revalidação, optimistic update prontos (o toggle "marcar como paga" `Home.tsx:98-101` pede rollback em erro) | +1 dependência; curva para o time de engenharia |
| **C) Vuex** | — | Legado; substituído por Pinia na documentação oficial |
| **D) Só composables com `ref`** | Zero dependência | Sem devtools, sem módulos nomeados, retrabalho quando vir multiusuário |

**Recomendação: A**, deixando a migração para B marcada como ADR de Nygard se o time quiser cache automático. **Estado mínimo por store:**
- `session` — usuário logado, `401` dispara redirect `/login`;
- `competencia` — mês de referência (**espelhado na query da URL**, não só na store; o `<select>` de mês do header `Home.tsx:127` hoje é estado perdido);
- `catalogos` — categorias, contas e cartões (carregados uma vez, usados por 4 telas; hoje são `const` hardcoded `Home.tsx:31-49`).

Estado de formulário: **local** (`v-model` + validação no submit) — não globalizar o form do modal.

### T4 — Camada de acesso à API: client gerado do OpenAPI vs fetch manual vs Axios

| | Pros | Contras |
|---|---|---|
| **A) Client gerado do contrato OpenAPI do Nest (orval / openapi-typescript)** (recomendado **se** Stark publicar `/api/docs`) | Contrato único; quebra de tipo detectada no `tsc` quando a API muda; menos código escrito à mão | Exige disciplina do backend no DTO |
| **B) `http.ts` sobre `fetch` nativo + módulos tipados** (recomendado como fallback) | 0 dependências, `AbortController` nativo, `credentials:'include'` para cookie de sessão, total controle do erro | Tipos escritos à mão (derivar do contrato depois, sem retrabalho) |
| **C) Axios** | Interceptors prontos | Peso e abstração sem ganho em localhost; `fetch` cobre |

**Contrato do `http.ts` (invariante da spec):** base via `import.meta.env.VITE_API_BASE` (12-factor: config no ambiente, não hardcodada), `credentials: 'include'`, timeout via `AbortController`, erro de domínio tipado (`{ status, detail, title }` → mapear RFC 9457 `application/problem+json` se Stark adotar), `401` → `router.push('/login')`, `5xx`/rede → toast + estado de erro na tela (não spinner infinito). Formatação centralizada em `useMoney()` com `Intl.NumberFormat('pt-BR', {style:'currency', currency:'BRL'})` e `Intl.DateTimeFormat('pt-BR')` — substituindo os helpers `money`/`compactMoney` (`Home.tsx:51-52`), que hoje não tratam centavos nem datas ISO.

### T5 — Gráficos: SVG/CSS próprio vs lib de charts

| | Pros | Contras |
|---|---|---|
| **A) SVG/CSS próprio (recomendado p/ MVP)** | 0 KB de lib; o referencial já mostra que tudo que se precisa é **barra empilhada + barras horizontais + progress** (`Home.tsx:144`), todos possíveis em `<div>`/`<svg>`; acessível por construção (tabela de dados ao lado, `aria-hidden` no gráfico) | Se os relatórios pedirem pizza/rosca animada, reimplementação |
| **B) Chart.js** | Rosca/linhas prontas, leve (~60 KB) | Canvas sem acessibilidade nativa (precisa de tabela alternativa obrigatória — WCAG 1.1.1) |
| **C) ECharts/ApexCharts** | Tudo pronto | ~300 KB+, peso que não se paga em localhost |

**Recomendação: A para as 3 telas de gráfico do MVP**, com a decisão registrada como ADR — se Lex pedir pizza interativa em `/relatorios`, reavaliar B.

### T6 — Ícones e tema: HeroIcons com import nomeado vs registro global

- **Recomendado:** import por componente (`import { WalletIcon } from '@heroicons/vue/24/outline'`) via **um único mapa `api/icons.ts`** — mapeamento `categoria -> ícone` (hoje `Home.tsx:37-43`) e `status -> ícone` num só lugar; tree-shaking natural, sem registrar nada globalmente.
- **Contra:** registro global de todos os ícones → fatia do bundle morta.
- **Tema:** portar os tokens de `index.css:6-27` para `@theme` (Tailwind v4, CSS-first — o referencial já usa sintaxe v4 em `index.css:1,29`), mantendo o estilo **neobrutalista** (borda 2px + sombra dura `5px 5px 0 #18181b` em `index.css:67-72`), fontes self-hosted (`index.css:64-66`) — **sem** CDN do Google Fonts (offline/localhost, privacidade, CLS).
- **Alerta concreto:** a equivalência lucide→HeroIcons **não é 1:1** — 18 dos 29 ícones do referencial mudam de nome e 4 não existem (ver Anexo A.4). Isso precisa entrar na SPEC-UI como tabela de mapeamento, não como "usar HeroIcons".

### T7 — Sessão no cliente: cookie httpOnly vs token em localStorage

| | Pros | Contras |
|---|---|---|
| **A) Cookie de sessão `httpOnly` + `SameSite=Lax`** (recomendado) | XSS não lê a sessão; alinha com o login local simples; front só trata `401` | Backend precisa guardar sessão (SQLite) |
| **B) JWT em `localStorage`** | Sem estado no servidor | Toda XSS vaza a sessão — OWASP orienta **não** guardar credencial em Web Storage |

**Recomendação: A** (pergunta formal ao Stark no item 3).

### Critérios de aceite de acessibilidade que a SPEC-UI deve fixar (WCAG 2.2 AA)

1. Toda ação alcançável por teclado; **foco sempre visível** e com contraste ≥ 3:1 (SC 1.4.11) — hoje o anel é `#6ee7b7` sobre `#f6f7f1` = **~1,5:1** (`index.css:60`), reprovado.
2. Modais em `<dialog>` com foco preso, `Esc` fecha, foco retorna ao gatilho (WAI-ARIA APG) — o modal atual só fecha com clique no backdrop (`Home.tsx:170`).
3. Todo botão só-ícone com `aria-label` (não só `title`) — `Home.tsx:148,163` usam só `title`.
4. Contraste de texto ≥ 4,5:1 — `text-zinc-500` (`#71717a`) sobre `#f6f7f1` mede **~4,49:1** (`index.css:7,15` + usos em `Home.tsx:60,65`): na borda, reprova; trocar por `zinc-600`.
5. Alvo de toque ≥ 24×24 CSS px (SC 2.5.8) — a bottom-nav com `text-[9px] py-1.5` (`Home.tsx:136`) é candidata a reprovação.
6. `prefers-reduced-motion` respeitado (já está em `index.css:79` — manter).
7. Gráficos com tabela/`aria-label` equivalente (SC 1.1.1).

---

## 3. Dúvidas aos pares (apenas listadas — sem `maestri ask` nesta rodada)

**→ Lex (Produto)**
1. `/relatorios` e `/fechamentos` são P0 na primeira vertical? O referencial **não tem** essas telas; sem resposta, SPEC-UI não dimensiona 2 rotas novas.
2. A 4ª view do referencial é dominada por metas de poupança (3 cards + "Nova meta" + "Aporte automático", `Home.tsx:165`), e metas foram cortadas. **O que substitui** essa tela: tabela de limites por categoria × realizado?
3. O seletor de competência (mês) é **global no header** (afeta todas as telas) ou por tela? Preciso saber para fixá-lo na URL.
4. CRUD de categorias é P0 (as categorias estão hardcoded, `Home.tsx:84,170`)?

**→ Stark (Backend)**
5. Publica OpenAPI em `/api/docs` na localhost? Se sim, gero o client (T4-A); senão, fecho em fetch tipado (T4-B).
6. Auth: cookie de sessão httpOnly (minha recomendação) ou token no client? Define o interceptor de `401`.
7. Contrato de erro (problem+json?) e paginação da listagem de lançamentos (offset/cursor + total) — o design da tela de Lançamentos depende disso.
8. Valores chegam como centavos (inteiro) ou decimal? E datas em ISO 8601 com timezone? Afeta `useMoney()` e todos os formatadores.

**→ Strange (Dados)**
9. Mesma questão 8 no lado de persistência: `INTEGER` em centavos vs `REAL` — se for `REAL`, há arredondamento a expor no front.
10. Campo de proveniência OFX: aceito pela API de criação de lançamento **desde já** (mesmo sem UI), para não retrabalhar o form depois?

**→ Vision (Arquitetura)**
11. A formatação pt-BR/R$ e as regras de apresentação vivem no front ou num pacote compartilhado cliente/servidor?
12. O contrato HTTP é a fronteira única, ou existe `packages/shared` de tipos? Isso decide se `api/types.ts` é gerado ou importado.

**→ Thor (SRE)**
13. Dev: Vite com `proxy '/api' -> Nest` (evita CORS) — ok? E hot-reload dentro do compose?
14. Prod-like: o front é `nginx` com build estático ou o próprio Nest serve o `dist`? Preciso saber para desenhar o `AppShell` sem assumir path de assets.

---

## 4. Fontes de mercado

1. **W3C — WCAG 2.2**, W3C Recommendation, 5 de outubro de 2023 — <https://www.w3.org/TR/WCAG22/> — SC 1.4.11 (contraste de componentes/UI ≥ 3:1), 2.4.7/2.4.11 (foco visível/não obstruído), 2.5.8 (tamanho de alvo ≥ 24px, nova em 2.2), 4.1.2 (nome/role/valor), 1.1.1 (conteúdo não textual).
2. **W3C — WAI-ARIA Authoring Practices Guide, Dialog (Modal) Pattern** — <https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/> — foco inicial, contenção de foco, `Esc`, restauração de foco: base para o `ModalDialog`.
3. **Vue.js — Documentação oficial**: State Management (Pinia) <https://vuejs.org/guide/state.html>, `<script setup>` <https://vuejs.org/api/sfc-script-setup.html>, Vue Router (lazy loading) <https://router.vuejs.org/guide/>.
4. **Tailwind CSS v4 — Theme variables (CSS-first)** <https://tailwindcss.com/docs/theme> + **HeroIcons** (Tailwind Labs, MIT) <https://github.com/tailwindlabs/heroicons> — lista de ícones conferida no repositório (Anexo A.4).
5. **ThoughtWorks Technology Radar — Vite (Adopt)** — <https://www.thoughtworks.com/radar> (Vol. 32, 2025: "Vite … adopted and recommended as a default choice in many front-end projects").
6. **OWASP Cheat Sheet Series — HTML5 Web Storage** <https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Web_Storage_Cheat_Sheet.html> e **Session Management** <https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html> — não manter credencial de sessão em `localStorage`.
7. **12-factor.net — Config** <https://12factor.net/config> — configurações no ambiente (`VITE_API_BASE`), não no código.
8. **Michael Nygard — "Documenting Architecture Decisions"** — <https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions> — T3/T4/T5/T7 registrados como ADR.
9. **Eric Evans — DDD** — o front é adaptador de interface; só conversa com o domínio pelo contrato HTTP (fronteira definida por Vision).
10. **web.dev — Core Web Vitals** <https://web.dev/articles/vitals> — INP substituiu FID em março/2024; orçamento: LCP ≤ 2,5 s, INP ≤ 200 ms, CLS ≤ 0,1 — sustenta lazy-loading por rota e fontes self-hosted.

---

## 5. Divergências com o contexto herdado

**5.1 "Protótipo estático com UMA tela" subestima o que dá para extrair.** O briefing (`briefing.md:27`) chama de "uma tela / 171 linhas", mas o arquivo tem 4 views + modal + drawer mobile + bottom-nav + regras de interação (busca, filtro por status, toggle pago/pendente, empty state, recorrência, estados de carregamento). Se a SPEC-UI tratar como "só layout", perde as regras implícitas que valem a pena — e são exatamente as que o time de engenharia teria que inventar.

**5.2 "Metas e limites: limites entram, metas cortadas" não fecha com a 4ª view.** ~70% do conteúdo de `GoalsPage` (`Home.tsx:165`) é meta de poupança (cards de progresso, "Nova meta", "Aporte automático recomendado", "Limite inteligente" é o único bloco de limite). **Não dá para portar a tela** — ela precisa ser redesenhada como "Orçamento e limites". Contingência até a resposta do Lex (item 3.2): propor a própria tabela de limites × realizado, com a mesma linguagem visual.

**5.3 "Manter a porta do OFX aberta" não pode virar item de menu desabilitado.** O briefing (`briefing.md:30`) exige a porta no **domínio/adaptador**; na UI, item de menu desabilitado é antipadrão de acessibilidade e UX. Minha leitura: a porta é do lado do backend e do modelo (`proveniência`), **sem** placeholder visual no MVP.

**5.4 O escopo do MVP é maior que o referencial.** `briefing.md:22` inclui "fechamento mensal, relatórios/gráficos", mas o referencial não tem essas telas (Anexo A.3). A frase "extrair layout das telas" não cobre 3-4 telas novas; isso é **trabalho novo da SPEC-UI**, não derivação — precisa aparecer no dimensionamento do orçamento de entrega.

**5.5 "Paleta de cores e estilo" não é só paleta.** O que dá para extrair de `index.css` é um **design system** (tokens, 4 utilidades `nb-*`, 3 famílias tipográficas, grade de fundo, grão, animação de entrada, reduced-motion). Tratar como "paleta" produziria uma SPEC-UI incompleta.

---

## 6. Novidade (não coberta pelo resumo)

1. **Déficits de acessibilidade herdados do referencial** (item 2, critérios 1-5): anel de foco `#6ee7b7` a ~1,5:1 sobre o fundo (`index.css:60`); modal sem `role`/`aria-modal`/foco/Esc (`Home.tsx:170`); botões só-ícone com `title` e sem `aria-label` (`Home.tsx:148,163`); `zinc-500` sobre `#f6f7f1` a ~4,49:1; bottom-nav com texto de 9px (`Home.tsx:136`). **Se a SPEC-UI copiar o visual sem essas correções, o débito vira requisito.**
2. **HeroIcons não tem equivalente para 4 ícones usados** (`target`, `piggy-bank`, `gauge`, `utensils`) e **18 de 29 mudam de nome** — lista conferida direto no repositório `tailwindlabs/heroicons` (Anexo A.4). A decisão "HeroIcons única lib" é só o começo: a SPEC-UI precisa publicar a tabela de substituição.
3. **O referencial tem funções que não existem no escopo**: "Insight do mês" (`Home.tsx:121`), "Saúde do orçamento 8,4/10" (`Home.tsx:144`), sino de notificações (`Home.tsx:124`), "Última sincronização Hoje, 09:12" (`Home.tsx:163`) — todas mockadas com `toast("em breve")`. São candidatas a **corte** (nenhuma tem backend previsto) e eu não as levaria à SPEC-UI sem decisão do Lex.
4. **O referencial já está em Tailwind v4** (`@import "tailwindcss"` e `@theme inline`, `index.css:1,29`) — o port de tokens é literal, não há migração v3→v4 a planejar.
5. **Regras implícitas extraídas** (viram requisitos de tela): ciclo de vida `paid|pending|late` com ação de desfazer (`Home.tsx:98-101`), flag `recurring` na linha (`Home.tsx:148`), busca por descrição+categoria+conta (`Home.tsx:87-91`), **lista no mobile × tabela no desktop** com `lg:hidden`/`lg:block` (`Home.tsx:160`), empty state próprio (`Home.tsx:167`), saudação com data por extenso no header (`Home.tsx:124`), seletor de competência (`Home.tsx:127`).
6. **Feedback por toast** (o referencial usa sonner, `Home.tsx:2`): SPEC-UI deve definir um componente de notificação acessível (`role="status"`, não roubar foco) — ou decidir por `aria-live` inline.
7. **Peso/perf**: nenhuma decisão até aqui exige lib pesada — com rotas lazy, HeroIcons por import nomeado e gráficos em SVG, o orçamento de JS inicial cabe folgado; a maior ameaça a INP/LCP em localhost são fontes não self-hosted e bundle único, ambos endereçados em T1/T6.

---

## Anexo A — Levantamento do referencial (base da SPEC-UI)

Fonte: `/home/jose-avell/Documentos/0001/orcamento-familiar-mvp/client/src/pages/Home.tsx` (171 linhas) e `client/src/index.css` (80 linhas). **Material DISCA**: extrai layout, navegação, paleta e regras — nenhum código será reaproveitado (briefing §diretrizes fixas 5).

### A.1 Navegação e layout

- **Menu lateral (desktop)** — `Home.tsx:13-18,117-122`: `<aside>` fixo, `w-64`, fundo `#f6f7f1`, borda direita 2px; logo `Ø` em quadrado verde; rótulo "Workspace / MVP"; 4 itens com ícone + label + hint; item ativo = borda 2px + sombra dura `3px 3px 0` + ícone verde (`Home.tsx:120`); rodapé do menu com "Insight do mês" e links Preferências/Ajuda (`Home.tsx:121`).
- **Header (sticky)** — `Home.tsx:124`: saudação com data por extenso, sino de notificações com badge, botão "+ Novo lançamento", avatar com iniciais; `backdrop-blur` sobre fundo 90% opaco.
- **Barra de contexto** — `Home.tsx:127`: breadcrumb "Workspace › <view>", `h1` por view ("Seu dinheiro, sem ruído." na visão geral), seletor de competência (`Agosto / 2026`), botão de adicionar no mobile.
- **Mobile (< lg)** — `Home.tsx:136`: bottom-nav fixa de 4 itens (label cortado no 1º word, ativo verde); `Home.tsx:138`: drawer lateral com overlay e os mesmos 4 itens.
- **Troca de view**: `useState<View>` + `window.scrollTo` (`Home.tsx:95`) — **não há roteamento**.

### A.2 As 4 views

| View | Componente | Conteúdo |
|---|---|---|
| **Visão geral** (`overview`) | `Overview`, `Home.tsx:143-145` | 4 MetricCards (Saldo consolidado / Entradas / Saídas / Margem livre, tons white·green·rose·amber); barra empilhada de categorias + lista com valor/% (`Home.tsx:144`); card escuro "Saúde do orçamento 8,4/10" com barra de margem; "Próximos vencimentos" (top 3 pendentes) com atalho p/ extrato; "Últimos lançamentos" (5 linhas compactas); card âmbar "Plano de ação" |
| **Lançamentos** (`transactions`) | `TransactionsPage`, `Home.tsx:151-161` | 3 resumos (Já pagos / A vencer / Em dia com % de saúde); busca + filtro de status + botão novo; **lista de cards no mobile × tabela de 5 colunas no desktop**; linha com ícone por tipo/categoria, `StatusBadge`, ações "marcar paga/desfazer" e "editar"; empty state |
| **Contas e cartões** (`accounts`) | `AccountsPage`, `Home.tsx:163` | Saldo total + "Conectar conta"; cards de conta com tom (coral/lilac/mint), ícone, nº mascarado `•• 8342`, saldo, "última sincronização"; painel de faturas abertas (cartão escuro com % do limite + barra, 2ª fatura em âmbar); card "Evite o efeito fatura" |
| **Metas e limites** (`goals`) | `GoalsPage`, `Home.tsx:165` | Banner escuro "Metas que cabem no mês"; **3 cards de meta de poupança** (progresso %, prazo); "Próximo passo: aporte automático recomendado"; **"Limite inteligente"** (70% do teto de Alimentação, resta R$ 630) |

- **Modal de lançamento** — `Home.tsx:169-171`: toggle Saída/Entrada, Descrição, Valor (`inputMode="decimal"`, prefixo `R$`, aceita vírgula — validação `replace(",", ".")` em `Home.tsx:104`), Categoria (8 opções fixas), Conta (4 opções fixas), submit com toast.

### A.3 Lacunas entre escopo e referencial

Escopo do MVP (`briefing.md:22`) **sem tela no referencial**: fechamento mensal, relatórios/gráficos detalhados, CRUD de categorias, preferências/configurações, login. Escopo **com tela sobrando**: metas de poupança (cortadas, ver 5.2). OFX: nenhuma UI (correto — ver 5.3).

### A.4 Ícones: mapeamento lucide → HeroIcons (conferido no repo `tailwindlabs/heroicons`, outline 24)

29 ícones no referencial (`Home.tsx:3-8`).

- **Existentes com mesmo nome (11):** `arrow-down-left`, `arrow-up-right`, `bell`, `calendar-days`, `check`, `chevron-right`, `credit-card`, `home`, `plus`, `shopping-cart`, `sparkles`.
- **Renomeados (14):** `x`→`x-mark`, `circle-help`→`question-mark-circle`, `landmark`→`building-library`, `layout-dashboard`→`squares-2x2`, `list-filter`→`funnel`, `menu`→`bars-3`, `more-horizontal`→`ellipsis-horizontal`, `search`→`magnifying-glass`, `settings`→`cog-6-tooth`, `pencil`→`pencil-square`, `rotate-ccw`→`arrow-path`, `trending-up`→`arrow-trending-up`, `wallet-cards`→`wallet`, `zap`→`bolt`.
- **Sem equivalente semântico (4):** `target` (metas) → sugerir `flag`/`viewfinder-circle`/`trophy`; `piggy-bank` → `banknotes`/`gift`; `gauge` (saúde do orçamento) → `signal`/`presentation-chart-bar`; `utensils` (alimentação) → `shopping-cart` (o próprio referencial já usa carrinho na linha, `Home.tsx:148`).
- Nota: a decisão do usuário elimina FontAwesome, mas **não** elimina a curadoria — a tabela acima vai para a SPEC-UI como contrato de tradução.

### A.5 Paleta e estilo (`index.css`)

- **Tokens** (`index.css:6-27`): fundo `#f6f7f1`, texto/borda `#18181b`, card `#ffffff`, secondary `#eceee7`, muted `#e9ece5`, muted-fg `#71717a`, accent `#a7f3d0`/`#064e3b`, destructive `#fb7185`, ring/foco `#10b981`, raio `0.95rem`.
- **Cores semânticas usadas nas views:** emerald (positivo/ativo: `emerald-100/200/300/700`), amber (atenção/destaque: `amber-100/200/300/400/800/950`), rose (erro/saída: `rose-100/200/400`), violet (tom de conta/meta: `violet-100`), zinc (estrutura: `zinc-100/200/300/400/500/950`), cores de categoria `#10b981 #f59e0b #67e8f9 #fb7185 #d4d4d8` (`Home.tsx:38-42`).
- **Tipografia** (`index.css:64-66`): `font-display` = **Space Grotesk** (títulos), `font-body` = **DM Sans** (texto), `font-mono-num` = **IBM Plex Mono** com `tabular-nums` (todos os valores em R$) — self-hostar `.woff2`.
- **Estilo neobrutalista** (`index.css:67-72`): `nb-panel` (borda 2px + sombra `5px 5px 0`), `nb-button` (sombra `3px 3px 0`, hover desloca -1px, active afunda), `nb-chip` (1.5px + sombra `2px`), `paper-grid` (grade 32px a 3,5% de opacidade), `grain` (textura SVG a 6%), `animate-rise` (entrada 450ms) com **`prefers-reduced-motion`** (`index.css:79`), foco `outline: 3px #6ee7b7` (`index.css:60` — ver divergência de contraste, item 2).
- **Grid/responsivo:** layouts `xl:grid-cols-[1.35fr_.65fr]`, `xl:grid-cols-3`, quebras `sm`/`lg`/`xl`; quebra mobile↔desktop em `lg` (1024px).

---

Resposta da rodada: **OK**
