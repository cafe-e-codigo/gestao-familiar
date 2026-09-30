# SPEC-UI — Orçamento Familiar MVP

**Dono:** Spidey (assento Frontend) · Sessão 0007 · Rodada 4 (consolidação) · 29/09/2026
**Status:** consolidada. Incorpora as rodadas 1–3 de Spidey (`$OUT/rodada1-spidey.md`, `rodada2-spidey.md`, `rodada3-spidey.md`), os vereditos de **todos** os pares na nota canvas **“Sala de Confronto”** (ataque cruzado encerrado — zero divergências abertas no par Stark ↔ Spidey, Sala linha 46) e o `briefing.md`.
**Pares de contrato:** SPEC-PROD (Lex) · SPEC-TECH (Vision, Stark, Strange, Thor).

**Convenção de citações**

- `Home.tsx:N` = `/home/jose-avell/Documentos/0001/orcamento-familiar-mvp/client/src/pages/Home.tsx` — material **SOMENTE LEITURA** (`briefing.md:18`). Citar linha é a evidência do que foi **preservado do referencial**; nenhum código é reaproveitado (`briefing.md:27`).
- `index.css:N` = `.../client/src/index.css` (mesmo referencial).
- `rodadaN-<assento>.md` = arquivos da sessão 0007 em `$OUT`.
- **Sala** = nota canvas “Sala de Confronto”, seção *Ataques e vereditos* (citação pelo veredito nomeado).

---

## 0. Premissas fixas herdadas (não são decisão desta spec)

1. Stack: Vue.js + TypeScript + Tailwind CSS + **HeroIcons como lib ÚNICA** (`briefing.md:14`, `briefing.md:32`).
2. Domínio desacoplado do framework; o front é adaptador de interface e só conversa com o domínio pela fronteira HTTP (`briefing.md:17`, Evans DDD).
3. localhost + Docker; single-user com login local (`briefing.md:16,23,28`).
4. Cortes de produto: **metas de poupança fora** (fase 2), **OFX adiado** (fase 2) com a porta mantida no backend — **nenhuma superfície visual de OFX** (`briefing.md:29,30`; divergência mantida `rodada2-spidey.md:98`).
5. Testes/CI fora da spec (`briefing.md:26`) — mas regras escritas e nomeadas (lint, contratos) **entram**, ligáveis pelo time (`rodada2-spidey.md:102`).

---

## 1. Arquitetura de front (visão geral)

**SPA Vite + Vue 3 `<script setup>` + Vue Router + Pinia + Tailwind v4** — decisão T1-A (`rodada1-spidey.md:17-24`): sem SSR (app atrás de login, single-user, sem SEO; Nuxt adicionaria um segundo servidor Node ao compose). ThoughtWorks Tech Radar coloca Vite em *Adopt*.

**Estrutura-alvo** (`rodada1-spidey.md:28-48`):

```
web/
  src/
    app/            router.ts (rotas lazy), icons.ts (mapa único categoria/status → HeroIcon)
    layouts/        AppShell.vue (aside lg:w-64 + header sticky + bottom-nav lg:hidden), AuthLayout.vue
    pages/          Login.vue, VisaoGeral.vue, Lancamentos.vue, Contas.vue, Categorias.vue,
                    Limites.vue, Relatorios.vue, Fechamento.vue, NotFound.vue
    components/ui/      UiPanel, UiButton, MetricCard, SectionTitle, StatusBadge, MoneyValue,
                        EmptyState, ModalDialog (<dialog> nativo), DataTable, ToastLive
    components/domain/  LancamentoForm, LancamentoLinha, ContaCard, LimiteBar, GraficoCategorias
    composables/    useMoney(), useDate(), useCompetencia(), useResumo(), useLancamentos(), useContas()
    stores/         session.ts, competencia.ts, catalogos.ts
    api/            http.ts, modules/{auth,lancamentos,categorias,contas,relatorios,limites}.ts
    assets/fonts/   Space Grotesk / DM Sans / IBM Plex Mono (.woff2 self-hosted)
  index.css         @import "tailwindcss"; @theme { tokens }   (CSS-first, v4 — o referencial já é v4, index.css:1,29)
  vite.config.ts    server.proxy['/api'] → Nest (dev)
```

### 1.1 Invariantes de fronteira (INV-A)

1. **`fetch` só em `src/api/http.ts`**; `http.ts` só é importado por `src/api/modules/*`; stores e componentes falam com `modules/*`. Materializado como regra de lint `no-restricted-imports` (`rodada2-spidey.md:62`, espelho da fronteira do Vision).
2. **Tipos vêm do pacote `contracts/`** (schemas Zod = fonte, dono Stark; `openapi.yaml` é artefato gerado na build do backend) — front importa **só** `import type`, zero passo de geração, zero tipos escritos à mão (veredito Sala Lex→Vision A2, linha 43).
3. **baseURL relativa `''`** — `/api` na mesma origem nos dois modos (proxy do Vite em dev, nginx em prod-like); `VITE_API_BASE` só como exceção (`rodada2-spidey.md:82`).
4. **Nenhum componente formata dinheiro/data** fora de `useMoney()`/`useDate()` (§4.4).
5. **HeroIcons único**, import nomeado via `src/app/icons.ts` (refina `rodada1-spidey.md:112` — o mapa saía de `api/icons.ts`; renomeado porque `api/` é camada HTTP). Zero registro global, zero lib de ícone adicional.

---

## 2. Mapa de telas e menus

### 2.1 Árvore de rotas final (pós-confronto)

| Rota | Fase | Tela | Origem (evidência no referencial) |
|---|---|---|---|
| `/login` | **P0** | primeiro acesso + login local (`AuthLayout`) | **nova** (não existe no referencial) |
| `/` → `/visao-geral` | **P0** | 4 cards + alerta de atrasados + últimos lançamentos + próximos vencimentos* | `Overview`, `Home.tsx:143-145` |
| `/lancamentos` | **P0** | 3 resumos + lista (tabela desktop / cards mobile) + modal | `TransactionsPage`, `Home.tsx:151-161` |
| `/contas` | **P0** | saldo total + cards de conta (imune a `?m=`) | `AccountsPage`, `Home.tsx:163` |
| `/categorias` | **P0** | CRUD + seed (categorias deixam de ser hardcoded) | **nova**; origem = `Home.tsx:37-43,84,170` |
| `/limites` | **P1** | tabela limite × realizado | `GoalsPage` **redesenhada** (`Home.tsx:165`) |
| `/relatorios` | **P1** | mapa de gastos + gráficos | **nova** (bloco de `Home.tsx:144`) |
| `/fechamentos` | **P2** | fechamento mensal (~~depende de R6, item aberto do usuário~~ **R6 decidida 29/09/2026 = opção B — só relatório**) | **nova** (sem tela no referencial) |
| `*` | P0 | NotFound | referencial tem `pages/NotFound.tsx` |

\* **~~condicional~~ G1 FECHADA (29/09/2026): card "Próximos vencimentos" permanece no P0** — ver §11, gatilho G1 (condição cumprida).

**Correção pós-confronto obrigatóira:** a rodada 2 de Spidey listava `/limites` desde o P0 com empty state (`rodada2-spidey.md:108`); o **veredito Vision→Lex A2** (Sala, linha 15) determinou: “`/limites` sai do menu e da rota no P0, entra no P1 com conteúdo real — *Efeito SPEC-UI: árvore final fixada como documento, `/limites` marcada como rota P1*”. **Esta tabela é essa árvore.**

### 2.2 Shell — AppShell (desktop + mobile)

Preservado do referencial:

- **Sidebar fixa `lg`** (`w-64`, fundo `#f6f7f1`, borda direita 2px), logo `Ø` em quadrado verde, rótulo “Workspace / MVP”: `Home.tsx:117-122`. Item ativo = borda 2px + sombra dura `3px 3px 0` + ícone verde: `Home.tsx:120`.
- **Header sticky** com `backdrop-blur`: `Home.tsx:124`. Mantidos: saudação com **data por extenso** e botão primário **“+ Novo lançamento”** (abre o modal por rota `?novo=1`). **Cortado:** sino de notificações com badge (`Home.tsx:124` — sem backend).
- **Barra de contexto**: breadcrumb “Workspace › tela”, `h1` por rota (único `h1`), botão de adicionar no mobile: `Home.tsx:127`. O seletor de competência ocupa o mesmo slot **somente no P1** (`Home.tsx:127` — no referencial era mock, `Home.tsx:127`+`rodada1-lex.md:85`; controle que não filtra é botão-mentira).
- **Bottom-nav `<lg`**: `Home.tsx:136` — **4 slots fixos**: Visão geral · Lançamentos · Contas · **“Mais”** (`bars-3`) que abre o drawer. Motivo: a árvore completa chega a 7 itens em P1/P2 e não cabe sem violar alvo de toque (§6, §8).
- **Drawer lateral `<lg` com overlay**: `Home.tsx:138` — mesmos destinos da sidebar + itens P1/P2; foco preso e `Esc` fecha (§6.2).

### 2.3 Menu por fase

| Item | Ícone (HeroIcons) | Fase |
|---|---|---|
| Visão geral | `squares-2x2` (era `LayoutDashboard`, `Home.tsx:14`) | P0 |
| Lançamentos | `arrow-up-right` (`Home.tsx:15`) | P0 |
| Contas e cartões | `wallet` (era `WalletCards`, `Home.tsx:16`) | P0 |
| Categorias | `tag` (item **novo**) | P0 |
| Orçamento e limites | `flag` (substituto de `Target`, `Home.tsx:17` — ver §4.3) | **P1** |
| Relatórios | `chart-bar` (novo) | P1 |
| Fechamentos | `clipboard-document-check` (novo) | P2 |

Rodapé da sidebar: identificação do usuário + **“Sair”** (`arrow-right-on-rectangle`) — ação real (`POST /auth/logout`). **Cortado:** “Insight do mês” do rodapé (`Home.tsx:121` — ficção de mock, lista negra de Lex `rodada1-lex.md:78`).

### 2.4 Fluxos P0 (`rodada1-lex.md:53`)

1. **Setup:** boot → `GET /auth/status` → `configurado:false` → `/login` em modo *primeiro acesso* → `POST /auth/primeiro-acesso {senha}` → **transação única cria usuário E categorias padrão juntas** (INC-7 fechada 29/09 — `db:seed` reusa o mesmo caso de uso; **não há seed anterior ao usuário**) → login automático → redireciona a `/contas` (“crie a 1ª conta”) → `GET /categorias` **já devolve a lista nesse ponto**. **Enquanto `configurado:false` não existe lista:** a UI não chama `GET /categorias` antes do login (e o servidor devolveria vazia ou 401 — §5.1 `catalogos`). `configurado:true` → form de login normal.
2. **Registrar:** `+ Novo lançamento` → modal por rota → `POST /lancamentos` → INV-UI-1 revalida lista/resumo/contas (§5.3).
3. **Acompanhar:** `/visao-geral` — cards do resumo + alerta de atrasados.
4. **Revisar:** `/lancamentos` — paginação “Carregar mais”. **Busca e filtros são P1** (`rodada1-lex.md:20`); o slot de UI fica reservado desde P0 na mesma linha de cabeçalho (`Home.tsx:160`).

### 2.5 Conteúdo por tela e fatias (evidência do referencial)

**`/login` (P0, nova)** — `AuthLayout`, fora do shell:
- Boot: `GET /auth/status` → `configurado:false` → form **“criar senha inicial”** (`POST /auth/primeiro-acesso`); `409 ja-configurado` → recarrega status e mostra o form de login (§7). `configurado:true` → usuário + senha (`POST /auth/login`).
- `401` do login → mensagem **inline** genérica no form (“usuário ou senha inválidos”), sem redirect e sem enumerar usuário (§7, linha 401). Após sucesso, volta para `?redirect=` da rota original.

**`/visao-geral` (P0)** — `Overview`, `Home.tsx:143-145`:
- `MetricCard` ×4 (`Home.tsx:144`): Saldo consolidado (principal = **disponível** R1 + linha secundária **projetado** — `rodada2-lex.md:36`), Entradas, Saídas, Margem livre. Valores de `GET /relatorios/resumo?m=` — **nunca** `money(7850)` fixo (`Home.tsx:144`, `Home.tsx:163`).
- **Alerta de atrasados** no card Saldo: linha “R$ X atrasados desde YYYY-MM” = `atrasadosGlobais {totalCents, desde}` do resumo (veredito Vision→Lex A4 — **global, nunca por mês**, sem filtro de `tipo`; campo **C1/INC-14**, `SPEC-TECH.md` §8 — **absorve o antigo `atrasadoDesde` top-level**; `porStatus.atrasadoCents` continua sendo a base dos cards de status §2.5 `/lancamentos`). **`totalCents = 0` → `desde: null` → a linha não renderiza** (nunca data fantasma, `SPEC-PROD.md:91`).
- “Últimos lançamentos”: 5 linhas compactas (`transactions.slice(0, 5)` em `Home.tsx:144`) via `GET /lancamentos?order=data_desc&pageSize=5`.
- “Próximos vencimentos”: top 3 pendentes (`filter(pending).slice(0, 3)` em `Home.tsx:144`) via `GET /lancamentos?status=pendente&order=data_asc&pageSize=3` — **~~condicional~~ G1 FECHADA/ACEITA (29/09/2026): condição cumprida (SPEC-TECH §8 publicou o endpoint) — card fica no P0** (§11).
- **P1:** “Mapa de gastos” (barra empilhada + lista por categoria, `Home.tsx:144`) em SVG — `rodada1-lex.md:21`.
- **Cortes:** Saúde 8,4/10, Insight, Oportunidade, Plano de ação (`Home.tsx:144`) — §3.5.

**`/lancamentos` (P0)** — `TransactionsPage`, `Home.tsx:151-161`:
- 3 resumos “Já pagos / A vencer / Em dia” + % de saúde (`Home.tsx:151-161`) **preservados**, alimentados por `porStatus` do resumo (veredito Spidey A1; razões derivadas de counts do servidor — §5.2) — **G2 FECHADA/ACEITA**: ratificada por produto (`SPEC-PROD.md:260`), os 3 cards + % **ficam** no P0 (§11).
- Lista: tabela de 5 colunas no desktop × cards no mobile (`lg:hidden`/`lg:block`, `Home.tsx:160`); linha com ícone, `StatusBadge`, ações **pagar/desfazer** + **editar** (`Home.tsx:148`, com `aria-label` — §6 A3); empty state (`Home.tsx:167`).
- **P0 sem busca/filtro de status** (`rodada1-lex.md:20`) e **sem filtro de competência** (§5.4); o slot de busca/filtro fica reservado na linha de cabeçalho (`Home.tsx:160`) e nasce no P1.
- Paginação “Carregar mais” (`pageSize=100`, sem scroll infinito — §5.5); cabeçalho anuncia “N lançamentos”.
- Modal por rota (`?novo=1` / `?editar=<id>`, `<dialog>`): toggle Saída/Entrada, Descrição, Valor (`Home.tsx:170`), Categoria (default `Outros`, `Home.tsx:84`), Conta e **Data (NOVA — obrigatória no P0: o mock grava data fixa `"28/08/2026"`, `Home.tsx:110`, `rodada1-lex.md:84`)**; **nenhum** campo de proveniência (`rodada2-spidey.md:90`); transferência na UI só P1 (`rodada1-lex.md:25`) — ver *Superfícies P1 novas* abaixo.
- Editar/excluir lançamento pago → `409 lancamento-pago` → botão “Desfazer pagamento” (§7).

**`/contas` (P0)** — `AccountsPage`, `Home.tsx:163`:
- Saldo total de `GET /contas` (disponível + projetado), nunca `money(7850)`; cards de conta com tons coral/lilac/mint (`Home.tsx:163`) e saldo atual.
- Botão **“Nova conta”** — o “Conectar conta” do mock promete sync inexistente (`rodada1-lex.md:86`); **“Última sincronização” cortada**; faturas e “Evite o efeito fatura” só **P1** com cartão (`rodada1-lex.md:22`) — ver *Superfícies P1 novas* abaixo.
- Imune a `?m=` (§5.4); CRUD de conta (nome, tipo, saldo inicial) em `<dialog>`.

**`/categorias` (P0, nova)** — CRUD completo + seed (`rodada1-lex.md:13,33`): lista + criar/editar/excluir em `<dialog>`, tudo sobre `GET /categorias`; sem categoria o lançamento não fecha (R2). Ícone/cor da categoria são **propriedade de apresentação** do front (`src/app/icons.ts` + paleta `Home.tsx:38-42`), não campo do contrato.

**`/limites` (P1)** — `GoalsPage` redesenhada (`Home.tsx:165`): tabela limite vigente × realizado da competência por categoria; estouro **alerta, não bloqueia** (R4); sem metas, sem "aporte automático", sem "Limite inteligente" parcial (§3.5). Usa `?m=` (§5.4).

**Superfícies P1 novas — no mapa desde já, conteúdo a dimensionar na fatia P1** (correção C3 da revisão do Lex: existir no mapa para a SPEC-TECH fechar o contrato junto):

- **Fatura (P1)** — vive em `/contas`, no **detalhe da conta-cartão**: ciclo de fatura por competência (total/pago/pendente) + ação **"Pagar fatura"** = `POST /contas/:id/faturas/:competencia/pagar` (SPEC-TECH §8-P1), transferência cuja `chave_dedup` o **servidor** gera (`fatura:{conta_id}:{competencia}`, §5.5 — cliente nunca envia chave). Ciclo separado do fechamento mensal (R5, `SPEC-PROD.md` §3-11); **leitura do ciclo a especificar junto com a UI** (SPEC-TECH:636). Sem tela no referencial — trabalho novo (`SPEC-PROD.md:58`).
- **Transferência (P1)** — mesmo modal de lançamento com **3º tipo** (`tipo=transferencia`, enum já no contrato desde o P0, SPEC-TECH §5.7) + campo **`conta_destino_id`** (obrigatório e ≠ conta de origem, validado no form); linha na lista com ícone próprio. `SPEC-PROD.md` §3-12: "mesmo fluxo de lançamento com tipo transferência".

**`/relatorios` (P1, nova)** · **`/fechamentos` (P2, ~~depende de~~ R6/G3 **decididas 29/09/2026 — opção B: só relatório**) — nenhuma tem tela no referencial (`rodada1-spidey.md:232`): são trabalho novo, dimensionado na fatia correspondente. *(Corte de produto: `/configuracoes` **não existe** — SPEC-PROD §6.1; saída da sessão é o botão "Sair" do rodapé, §2.3.)*

---

## 3. Design system (extraído do referencial)

### 3.1 Tokens → `@theme` (Tailwind v4 CSS-first)

Porte literal de `index.css:6-27` + `@theme inline` (`index.css:29+`):

| Token | Valor | Origem |
|---|---|---|
| `--color-background` | `#f6f7f1` | `index.css:7` |
| `--color-foreground` / `--color-border` | `#18181b` | `index.css:8,21` |
| `--color-card` | `#ffffff` | `index.css:9` |
| `--color-secondary` | `#eceee7` | `index.css:12` |
| `--color-muted` | `#e9ece5` | `index.css:14` |
| `--color-muted-foreground` | `#71717a` → **uso textual trocado para `zinc-600 #52525b`** (§6.4) | `index.css:15` |
| `--color-accent` / `-foreground` | `#a7f3d0` / `#064e3b` | `index.css:17-18` |
| `--color-destructive` | `#fb7185` | `index.css:19` |
| `--color-ring` | `#10b981` → **foco trocado para `emerald-700 #047857`** (§6.1) | `index.css:22` |
| `--radius` | `0.95rem` (+ sm/md/lg/xl derivados) | `index.css:23`, `index.css:43-46` |

Cores semânticas das views preservadas: emerald (positivo/ativo), amber (atenção), rose (saída/erro), violet (tom de conta), zinc (estrutura) — `Home.tsx:56,57,69,144,160,163`. Cores de categoria do referencial: `#10b981 #f59e0b #67e8f9 #fb7185 #d4d4d8` (`Home.tsx:38-42`).

### 3.2 Estilo neobrutalista (utilidades — porte de `index.css:67-79`)

| Utilidade | Regra | Origem |
|---|---|---|
| `.nb-panel` | borda 2px `#18181b` + sombra dura `5px 5px 0` | `index.css:67` |
| `.nb-button` | sombra `3px 3px 0`; hover desloca −1px; active afunda | `index.css:68-70` |
| `.nb-chip` | borda 1.5px + sombra `2px 2px 0` | `index.css:71` |
| `.paper-grid` | grade 32px a 3,5% de opacidade (fundo do app) | `index.css:72` |
| `.grain` | grão SVG a 6%, `mix-blend-mode: multiply` (MetricCard) | `index.css:73` |
| `.animate-rise{,-2,-3}` | entrada 450ms escalonada | `index.css:75-78` |
| `prefers-reduced-motion` | anula animações/transições | `index.css:79` — **manter** |

### 3.3 Tipografia (`index.css:64-66`)

- `font-display` = **Space Grotesk** (títulos/h1/h2) — `Home.tsx:59` e todo `font-display` do referencial.
- `font-body` = **DM Sans** (texto) — `body` do `index.css:51`.
- `font-mono-num` = **IBM Plex Mono + `tabular-nums`** — **todo valor em R$ e toda data** (`Home.tsx:51,144,148,160,163`).
- **Self-host `.woff2`** (sem CDN do Google Fonts): offline/localhost, privacidade, zero request extra em CLS (`rodada1-spidey.md:114`).

### 3.4 Grid e responsivo

Quebras `sm` / `lg` (1024px — troca mobile↔desktop) / `xl`; layouts-chave preservados: `xl:grid-cols-[1.35fr_.65fr]` (Visão geral), `xl:grid-cols-4` dos MetricCards (`sm:grid-cols-2 xl:grid-cols-4`, `Home.tsx:144`), `xl:grid-cols-3` (contas, `Home.tsx:163`), tabela `grid-cols-[1.5fr_1fr_1fr_1fr_1.2fr]` (`Home.tsx:160`), conteúdo `max-w-[1440px]` (`Home.tsx:126`).

### 3.5 Cortes visuais confirmados (não herdar do mock)

| Corte | Evidência | Fundamento |
|---|---|---|
| Insight do mês / Oportunidade / Plano de ação | `Home.tsx:121,144` | ficção de mock + CTA “Transformar em meta” leva a rota morta (`Home.tsx:144`) |
| Sino de notificações | `Home.tsx:124` | sem backend |
| Saúde do orçamento 8,4/10 | `Home.tsx:144` | número inventado (`rodada2-spidey.md:48`) |
| Última sincronização “Hoje, 09:12” | `Home.tsx:163` | sem integração |
| Metas de poupança, aporte automático, “Limite inteligente” parcial | `Home.tsx:165` | metas cortadas (`briefing.md:29`) |
| “Conectar conta” / faturas / “Criar lembrete” | `Home.tsx:163` | sem OFX/sync — botão-mentira (`rodada1-lex.md:86`); fatura = P1 (`rodada1-lex.md:22`) |
| Menu item desabilitado de qualquer espécie (incl. OFX) | — | antipadrão UX/a11y (`rodada2-spidey.md:98`) |

---

## 4. Guia de componentes — Vue 3 + Tailwind + HeroIcons

### 4.1 Catálogo

| Componente | Papel | Origem preservada |
|---|---|---|
| `AppShell` | aside + header + main + bottom-nav + drawer | `Home.tsx:117-142` |
| `AuthLayout` | coluna central para `/login` | novo |
| `UiPanel` | wrapper `nb-panel rounded-2xl` com tom (`white/amber/green/zinc-950/violet/rose`) | `index.css:67` + tons `Home.tsx:60,144,163,165` |
| `UiButton` | `nb-button`, variantes `dark/green/light`, estados `disabled`/`loading` (botão em voo = trava de double-click) | `ActionButton`, `Home.tsx:55-57` |
| `MetricCard` | label uppercase + valor mono + nota + ícone em `nb-chip`; tons `white/green/amber/rose` | `Home.tsx:59-61` |
| `SectionTitle` | eyebrow + h2 + ação à direita | `Home.tsx:59` |
| `StatusBadge` | Pago (emerald) / Pendente (amber) / Atrasado (rose) — **texto sempre visível, nunca só cor** | `Home.tsx:69-70` |
| `MoneyValue` | `font-mono-num tabular-nums` + sinal (`+`/`−`) | `Home.tsx:148,160` |
| `LancamentoLinha` | item da lista (mobile) / linha da tabela (desktop) com ações | `TransactionRow`, `Home.tsx:146-148` |
| `DataTable` | tabela de 5 colunas, `hidden lg:block` | `Home.tsx:160` |
| `ModalDialog` | **`<dialog>` nativo** (foco/Esc/foco-retorno de graça) | substitui overlay `Home.tsx:169-171` |
| `EmptyState` | estado vazio por lista | `Home.tsx:167` |
| `ToastLive` | notificações `role="status"` `aria-live="polite"`, nunca rouba foco | substitui sonner (`Home.tsx:2`) |
| `CompetenciaSelector` | `<select>` de mês no header — **P1** | `Home.tsx:127` (mock) |
| `LimiteBar` | barra limite × realizado — **P1** | `Home.tsx:165` (bloco “Limite inteligente”, redesenhado) |
| `GraficoCategorias` | barra empilhada + barras horizontais em **SVG/CSS puro** — **P1** | `Home.tsx:144` |

### 4.2 Regras de composição

1. Props descem / eventos sobem; componentes de domínio recebem **`LancamentoListaDTO` e afins** (§5.2), nunca `any` nem shapes montados na tela.
2. Componente nenhum chama `fetch` (INV-A.1) nem formata moeda (INV-A.4).
3. **Estados obrigatórios de toda superfície de dados:** carregando (skelêtone do próprio layout, sem spinner central), vazio (`EmptyState` sem CTA morto), erro (mensagem + botão “Tentar novamente”), sucesso. Referência de vazio: `Home.tsx:167`.
4. **Gráficos:** `<svg>`/`<div>` com os dados ao lado (tabela de valores) e `aria-hidden` no desenho — acessível por construção (WCAG 1.1.1). Nenhuma lib de chart (T5-A, `rodada1-spidey.md:100-108`).
5. Modais **dirigidos por rota** (`/lancamentos?novo=1`, `?editar=<id>`): voltar fecha o modal, deep-link funciona (`rodada1-spidey.md:72`).

### 4.3 Ícones — HeroIcons é a LIB ÚNICA (`briefing.md:32`)

Regras: import nomeado de `@heroicons/vue/24/outline` (24px, outline) via `src/app/icons.ts`; **nunca** registro global; semântica de ícone nunca é o único rótulo de um controle.

**Tabela de tradução lucide → HeroIcons** (lista conferida no repo `tailwindlabs/heroicons`, `rodada1-spidey.md:234-241`) — contrato de tradução da SPEC-UI:

- **Mesmo nome (11):** `arrow-down-left`, `arrow-up-right`, `bell` *(cortado — sino)*, `calendar-days`, `check`, `chevron-right`, `credit-card`, `home`, `plus`, `shopping-cart`, `sparkles`.
- **Renomeados (14):** `x`→`x-mark` · `circle-help`→`question-mark-circle` · `landmark`→`building-library` · `layout-dashboard`→`squares-2x2` · `list-filter`→`funnel` · `menu`→`bars-3` · `more-horizontal`→`ellipsis-horizontal` · `search`→`magnifying-glass` · `settings`→`cog-6-tooth` · `pencil`→`pencil-square` · `rotate-ccw`→`arrow-path` (desfazer pagamento) · `trending-up`→`arrow-trending-up` · `wallet-cards`→`wallet` · `zap`→`bolt`.
- **Sem equivalente semântico (4):** `target`→**`flag`** (metas cortadas; vira menu “Orçamento e limites”) · `piggy-bank`→**`banknotes`** *(cortado com o Plano de ação)* · `gauge`→**`presentation-chart-bar`** *(cortado com a Saúde 8,4/10)* · `utensils`→**`shopping-cart`** (o próprio referencial já usa carrinho na linha, `Home.tsx:148`).
- **Novos itens de menu (não existem no referencial):** `tag` (Categorias), `chart-bar` (Relatórios), `clipboard-document-check` (Fechamentos), `arrow-right-on-rectangle` (Sair), `lock-closed` (Login).

### 4.4 Formatação — `useMoney()` / `useDate()`

1. **`amountCents: integer`** → `Intl.NumberFormat('pt-BR', {style:'currency', currency:'BRL'})`; **zero `float`/`parseFloat` de valor monetário** (`Home.tsx:51-52` e `Home.tsx:93,104` são o defeito — somatório em float, `rodada1-spidey.md:98`).
2. **`data: 'YYYY-MM-DD'` sem fuso** → **nunca** `new Date('YYYY-MM-DD')`+format local (deslizaria o dia em -03:00); quebra manual `dd/mm/aaaa` ou `timeZone:'UTC'` (`rodada2-spidey.md:88`).
3. **Timestamps `...Z`** → exibição com `timeZone:'UTC'`; **nunca** filtram competência (a competência usa `data`) (`rodada2-spidey.md:89`).
4. Digitação: `inputMode="decimal"` + prefixo `R$` + aceite de vírgula (`Home.tsx:104,170`), parse `replace(",", ".")` **só no form**; o contrato recebe centavos (`rodada2-spidey.md:66`).

---

## 5. Estado

### 5.1 Stores (cliente)

| Store | Campos | Regras |
|---|---|---|
| `session` | `status: 'unknown' \| 'anon' \| 'authed'`, `primeiroAcesso: boolean` | boot: `GET /auth/status` → `configurado` define a tela de `/login` (primeiro acesso × senha); `GET /auth/sessao` confirma sessão; `401` global vira `anon` (exceto regra do form aberto, §7.3) |
| `competencia` | `m: 'YYYY-MM'`, `ehValida` | espelhada na URL (`?m=`), **sempre explícita nas requisições** (§5.4) |
| `catalogos` | `categorias[]`, `contas[]` | carregados no boot **pós-sessão** (`GET /categorias`, `GET /contas` — **nunca** com `configurado:false`: seed nasce na transação do primeiro-acesso, INC-7/§2.4.1; com a lista vazia o `select` de categoria cai no fallback `Outros`); servem os `<select>` do form (`Home.tsx:170`); categoria default `Outros` (`Home.tsx:84`); invalidados por INV-UI-1 |

Estado de formulário é **local ao componente** (`v-model`), nunca store (`rodada1-spidey.md:88`).

### 5.2 Estado de servidor (composables por leitura)

`useResumo(m)`, `useLancamentos(query)`, `useContas()` — `ref` + carregamento/erro + re-fetch. **Não** copiar a página no cliente: agregados vêm do servidor (`rodada1-stark.md:100`); o cliente só deriva **razões** de counts prontos (saúde = `qtdPago / (qtdPago+qtdPendente)`, em dia = `qtdPendente − qtdAtrasado` — *regularização* Stark Defesa 1, `rodada3-stark.md:62`), **nunca soma sobre itens**.

### 5.3 INV-UI-1 — Invariante de invalidação (item NOMEADO, veredito Stark A4 · Sala:28)

1. **Escopo:** toda mutação `POST/PUT/DELETE` em `/lancamentos`, `POST /lancamentos/:id/pagar|/:id/desfazer-pagamento`, `/contas`, `/categorias` → invalida **{lista da competência ativa, resumo, contas}** (+ catálogos quando categoria/conta mudam).
2. **Mecânica:** invalidação = **re-fetch do servidor**, nunca replay manual da mutação.
3. **Rollback:** toggle otimista de pagamento com snapshot do item (`Home.tsx:98-101` preservado como UX); em erro → re-fetch do item (fonte = servidor) + ação via `code` (§7). Rollback não é "desfazer no cliente".
4. **401 com form aberto: não redirecionar** — banner "sessão expirada" preserva rota e formulário; redirect automático só sem estado não salvo (§7.3).
5. **Gatilho de escala:** >4 superfícies de mutação distintas → ADR (Nygard) avaliando TanStack Query. Hoje: `/lancamentos`, `/contas`, `/categorias` = 3 (auth não é leitura cacheável); com `/limites` (P1) = 4; com `/fechamentos` (P2, se R6) = 5 → **o ADR nasce com o P2, obrigatoriamente**.

### 5.4 Competência (estado global espelhado na URL)

- Um único `?m=AAAA-MM` afetando `/visao-geral`, `/lancamentos`, `/limites`, `/relatorios`, `/fechamentos`; **`/contas` e `/login` imunes** (seletor oculto — `rodada2-lex.md:32`).
- O front **valida antes de enviar**: `^(20\d{2})-(0[1-9]|1[0-2])$` — mês inválido **nunca sai do cliente** (correção ao regex do servidor, `rodada3-stark.md` Defesa 3; veredito Sala:27). Sem `?m=`/inválido na URL → resolver para o mês atual **no cliente antes de chamar a API**; o default do servidor (Clock de domínio) é rede de segurança, não regra de UI.
- **O front sempre envia `m` explícito** nas leituras com escopo de competência (`/relatorios/resumo`, `/lancamentos` quando filtrado, `/limites`) — nunca depende de default.
- **Escopo P0:** o `m` implícito vale **só para os cards** (`GET /relatorios/resumo?m=`); a **lista de `/lancamentos` em P0 é chamada sem `?m=`** (data DESC, paginado, aparece item de qualquer data — veredito Vision→Lex A3, Sala:16). **Filtro da lista + seletor visível + regra "view segue o mês salvo" = pacote P1**, nascem juntos.

### 5.5 Camada de API (`src/api/http.ts` único)

- base `''` (relativa), `credentials: 'include'`, timeout via `AbortController` (`rodada2-spidey.md:82`).
- **Tipos** vindos de `import type` do pacote `contracts/` (Zod = fonte; `openapi.yaml` = artefato gerado na build do backend — veredito Lex→Vision A2, Sala:43). Zero tipos escritos à mão nos dois lados.
- **Paginação:** offset `{itens, total, page, pageSize}`, `pageSize=100`, ordem `order=data_desc` default (`rodada1-stark.md:57-61`, `rodada3-stark.md` Defesa 2).
- **`chave_dedup` não existe em nenhum input do cliente** (400 strict se enviado — veredito Spidey A3, Sala:23).
- **Formatação:** toda moeda/data passa por `useMoney()`/`useDate()` (§7).
- Módulos: `auth, lancamentos, categorias, contas, relatorios, limites` — componentes só falam com `modules/*` (INV-A.1).

---

## 6. Acessibilidade — WCAG 2.2 AA (critério de aceite da SPEC-UI)

Os déficits do referencial **não são copiados** (diverggência mantida, `rodada2-spidey.md:96`). Cada item é verificável:

| # | Critério (SC WCAG) | Defeito do referencial (evidência) | Regra da SPEC-UI |
|---|---|---|---|
| A1 | Foco visível, contraste ≥ 3:1 (2.4.7, 1.4.11) | `outline: 3px #6ee7b7` a **~1,5:1** sobre `#f6f7f1` (`index.css:60`) | `:focus-visible` global: `outline: 3px solid #047857` (emerald-700, ~5,1:1 sobre o fundo) + `outline-offset: 2px`; sem `outline:none` sem substituição |
| A2 | Modal: foco preso, Esc, retorno ao gatilho (WAI-ARIA APG Dialog) | overlay fecha só com clique (`Home.tsx:170`) | `<dialog>` nativo + `showModal()`; título é foco inicial; `Esc` nativo; foco retorna ao gatilho |
| A3 | Nome acessível (4.1.2) | botões só-ícone só com `title` (`Home.tsx:148,163`) | todo botão só-ícone tem `aria-label` obrigatório (`title` pode existir, não substitui) |
| A4 | Contraste de texto ≥ 4,5:1 (1.4.3) | `zinc-500` (`#71717a`) a **~4,49:1** (`index.css:15`, `Home.tsx:148,160,163`) | texto secundário usa `zinc-600` (`#52525b`, ~7:1); `zinc-500` só acima de 18px |
| A5 | Alvo de toque ≥ 24px (2.5.8, nova em 2.2) | bottom-nav `text-[9px] py-1.5` (`Home.tsx:136`) | bottom-nav: ícone 24px + rótulo ≥ 11px, célula ≥ 44px de altura; ações de linha com alvo ≥ 24×24 |
| A6 | Motion (2.3.3) | já correto no mock | manter `prefers-reduced-motion` (`index.css:79`) |
| A7 | Conteúdo não textual (1.1.1) | gráfico só visual (`Home.tsx:144`) | gráfico `aria-hidden` + **tabela de dados equivalente** ao lado |
| A8 | Navegação por teclado (2.1.1) | — | zero `tabindex` positivo; ordem DOM = ordem visual; skip-link "Pular para o conteúdo" |
| A9 | Status announceable (4.1.3) | `toast` do sonner (`Home.tsx:2`) | `ToastLive` com `role="status"` `aria-live="polite"`, sem roubar foco; erros de form são inline (`aria-describedby`), nunca só toast |
| A10 | Zoom/reflow 320px (1.4.10) | — | sem largura fixa < 320px; `body { min-width: 320px }` do mock é o piso (`index.css:52`) |

---

## 7. Erros — tabela `code → ação` (RFC 9457)

Corpo de todo não-2xx: `application/problem+json` `{type, title, status, detail, instance, errors?, code?}` (`rodada2-spidey.md:71`, extensão `code` = veredito Stark A2).

**Regras de branch do interceptor:** por `status` + `type` (+ `code` quando presente). **Nunca** parse de `detail` (texto humano). `code` é enum fechado no Zod compartilhado e **opcional** — ausente ⇒ default por `type`.

| `status` | `type` | `code` | Significado | Ação da UI |
|---|---|---|---|---|
| 400 | `/problems/validation-error` | — | erro de validação | erros **campo a campo** via `errors[].field` no form, foco no 1º inválido; nunca toast |
| 401 | `/problems/unauthenticated` | — | sessão expirada | **com form aberto:** banner "sessão expirada" + botão "Entrar novamente", **sem redirect** (INV-UI-1.4); **sem form:** `router.push('/login')` preservando `?redirect=` da rota atual |
| 404 | `/problems/not-found` | — | recurso não existe | estado de rota/tabela "não encontrado" + ação voltar |
| 409 | `/problems/conflict` | `lancamento-pago` | edição/exclusão de pago | painel inline: "Lançamento pago não pode ser editado" + **botão "Desfazer pagamento"** (`rodada2-lex.md:27`) → `POST /:id/desfazer-pagamento` → reabilita edição |
| 409 | `/problems/conflict` | `registro-duplicado` | lançamento já registrado | aviso inline, sem ação destrutiva |
| 409 | `/problems/conflict` | `ja-configurado` | dois browsers no primeiro acesso | recarregar `GET /auth/status` → cair para a tela de login |
| 409 | `/problems/conflict` | `mes-fechado` | (R6/P2) edição em mês congelado | bloqueio com explicação + link p/ reabertura (nasce só com R6) |
| 409 | `/problems/conflict` | *(sem code)* | conflito genérico | **default por `type`:** aviso inline com `detail` (compat com cliente antigo) |
| 422 | `/problems/domain-rule` | enum fechado (estilo `saldo-insuficiente`) | regra de domínio violada | `detail` exibido + ação sugerida pelo `code`; mesma tabela, ampliada |
| 5xx | `/problems/internal-error` | — | falha do servidor | toast genérico + estado de erro com "Tentar novamente"; **nunca** `detail` técnico (log do servidor) |
| rede/timeout | — | — | `AbortController` expirou / offline | mesmo ramo do 5xx, mensagem "sem conexão"; retry manual |

Referência: RFC 9457 §3 (membros adicionais) + NestJS Exception Filters + OWASP.

---

## 8. Mobile e responsividade

1. **Quebra `lg` (1024px)** — mesma do referencial (`Home.tsx:136,160`): sidebar vira bottom-nav + drawer; tabela vira lista de cards.
2. **Bottom-nav (4 slots)** `fixed bottom-0 ... lg:hidden` (`Home.tsx:136`), altura ≥ 44px, ícone 24px, rótulo ≥ 11px (A5). P0: Visão geral · Lançamentos · Contas · Mais. Em P1+ os demais destinos saem do drawer (`Home.tsx:138`, com foco preso e `Esc`).
3. **Drawer** `w-[85%] max-sm` com overlay (`Home.tsx:138`) — preservado; fechar por botão `X` com `aria-label` e por `Esc` (não só clique no overlay).
4. **Header mobile:** saudação compacta + botão de adicionar (`Home.tsx:124,127`); seletor de competência (P1) vai para a barra de contexto, nunca dentro do drawer só.
5. **Modal como bottom-sheet:** `items-end` no mobile, centralizado em `sm+` (`Home.tsx:171`) — comportamento preservado, agora com `<dialog>`.
6. **Tabela → cards:** `lg:hidden`/`lg:block` (`Home.tsx:160`) — no mobile a linha usa `TransactionRow` completo com ações (alvo ≥ 24px).
7. **Sem overflow horizontal** em 320px; valores em `font-mono-num` com `whitespace-nowrap` dentro de container `min-w-0` + `truncate` (`Home.tsx:148` já usa `truncate`).

---

## 9. Performance (Core Web Vitals)

- **Rotas lazy** no router (`() => import(...)`) — code-splitting por tela (web.dev: LCP ≤ 2,5 s, INP ≤ 200 ms, CLS ≤ 0,1).
- **Fontes self-hosted `.woff2`** com `font-display: swap` + fallback alinhado (CLS).
- **Zero lib de gráfico** (T5-A), **HeroIcons por import nomeado** (tree-shaking, sem registro global), **Pinia/TanStack: só Pinia** (T3-A).
- `animate-rise` custa CPU em mobile — sob `prefers-reduced-motion` já anulado (`index.css:79`).
- Orçamento de JS inicial: **≤ 120 KB gzip** (Vue + Router + Pinia + 1 rota) — verificável no build, é critério de aceite.

---

## 10. Rastreabilidade — vereditos da Sala de Confronto → efeito nesta SPEC-UI

| Veredito (Sala) | Efeito aqui |
|---|---|
| Vision → Lex A1 (seam = regra nomeada no `arch:check`) | INV-A.1 vira regra nomeada de lint (§1.1) |
| Vision → Lex A2 (`/limites` sai do P0) | Árvore de rotas §2.1: `/limites` = **P1**, fora do menu no P0 |
| Vision → Lex A3 (lista sem filtro no P0) | §5.4: `m` implícito só nos cards; lista P0 sem `?m=`; pacote filtro+salto+seletor = P1 |
| Vision → Lex A4 (alerta de atrasados, opção b) | §2.5 `/visao-geral`: linha "R$ X atrasados desde YYYY-MM" no card Saldo, **global**, alimentada por `atrasadosGlobais {totalCents, desde}` (SPEC-TECH §8 · review-tech C1/INC-14 — absorve o antigo `atrasadoDesde`) |
| Spidey → Stark A1 (`porStatus` no resumo) | §2.5 `/lancamentos`: 3 resumos + % de saúde de agregados do servidor; **ratificado por produto — G2 FECHADA, sem fallback** (`SPEC-PROD.md:260`) |
| Spidey → Stark A2 (`?status=pendente`, `order`, `LancamentoListaDTO`) | §2.5 card "Próximos vencimentos" (G1) + §5.2 DTO publicado |
| Spidey → Stark A3 (`chave_dedup` banida do input) | §5.5: cliente nunca envia chave; fatura/OFX escrevem só no servidor |
| Spidey → Stark A4 (`/auth/status` + `/auth/primeiro-acesso`) | §2.5 `/login` e fluxo setup §2.4 |
| Stark → Spidey A1 (mesmo furo do card) | G1 condicional |
| Stark → Spidey A2 (extensão `code`) | Tabela §7, enum fechado, default por `type`, vale também para 422 |
| Stark → Spidey A3 (`?m=` declarado) | §5.4 com regex de mês do front; `/contas` fora; `/fechamentos` entra com R6 |
| Stark → Spidey A4 (INV-UI-1 nomeada) | §5.3 integral, incluindo 401 sem redirect com form aberto |

**Balanço do confronto:** 4 ataques lançados = 4 aceitos; 4 recebidos = 4 aceitos; zero divergências abertas para o usuário no par Stark ↔ Spidey (Sala, linha 46).

---

## 11. Condições, gatilhos e ADRs

| ID | Condição | Efeito se não resolver |
|---|---|---|
| **G1 — FECHADA/ACEITA (29/09/2026)** | ~~`GET /lancamentos?status=pendente&order=data_asc&pageSize=3` publicado antes desta spec sair do papel~~ → **CONDICÃO CUMPRIDA: SPEC-TECH §8 publicou `GET /lancamentos?status=pendente&order=data_asc&pageSize=3`; card "Próximos vencimentos" permanece no P0 (decisão D4, sessão 0008)** | **Sem efeito de corte: card fica no P0.** *Efeito original mantido como histórico:* **Card "Próximos vencimentos" sai do P0** (vereditos Spidey A2 / Stark A1) |
| **G2 — FECHADA/ACEITA** | ~~Lex aceitar a ampliação da ressalva "resumo P0 = 4 números" para incluir `porStatus`~~ → **ACEITA e RATIFICADA por produto** (`SPEC-PROD.md:260`: "ratificado pelo assento de produto: serve os cards de status E o alerta R1a"; Sala:21) | **Sem efeito de corte:** 3 resumos + % de saúde **ficam** na tela de Lançamentos no P0; `porStatus` obrigatório no resumo (§2.5). *(SPEC-TECH:627 corrigida por Vision — ratificação registrada no contrato, confirmada nesta rodada.)* |
| **G3 — FECHADA/DECIDIDA (29/09/2026)** | ~~R6 decidida pelo usuário~~ **R6 DECIDIDA = opção B, só relatório** (era item aberto, `rodada1-lex.md:76`; decisão D2, sessão 0008) | **DECIDIDA — opção B: `/fechamentos` = leitura derivada pura, sem código novo** (SPEC-PROD §5). *Efeitos originais mantidos como histórico:* **Não decidida → `/fechamentos` (P2) fica fora** (P2 aguarda a escolha); **opção A** (congelamento) → `/fechamentos` com "Fechar/Reabrir mês" + `code: mes-fechado` na tabela §7 + guard de mutação; **opção B** (só relatório) → `/fechamentos` como leitura derivada pura, **sem** código novo (SPEC-PROD §5) |
| **G4** | Superfícies de mutação > 4 | ADR de Nygard avaliando TanStack Query (INV-UI-1.5) |
| **G5** | Pedido de pizza/rosca interativa em `/relatorios` | ADR: Chart.js vs SVG (`rodada1-spidey.md:108`) |
| **G6** | Segundo consumidor do contrato / repositórios separados | ADR T4-B: gerar cliente do OpenAPI (`rodada2-spidey.md:59`) |
| **ADR já decidida** | SPA Vite (T1-A), cache manual (T3-A), gráficos SVG (T5-A), cookie HttpOnly (T7-A) — todos em `rodada1-spidey.md` | — |

---

## 12. Critérios de aceite da SPEC-UI (checklist)

1. Árvore de rotas idêntica a §2.1, com `/limites` só a partir do P1.
2. `pnpm lint` com `no-restricted-imports` falhando se `fetch` aparecer fora de `src/api/**` (INV-A.1) — sem CI, o comando existe e roda local (`briefing.md:26`).
3. `tsc --noEmit` quebra quando um schema de `contracts/` muda (INV-A.2).
4. Nenhum `float` de moeda: busca por `parseFloat`/`toLocaleString` fora de `useMoney`/`useDate` retorna zero ocorrências.
5. Nenhum componente monta `chave_dedup` ou envia `m` fora do regex.
6. Auditoria A1–A10 (§6) passa com axe/Lighthouse em todas as rotas P0.
7. Tabela §7 cobre exatamente os `type`+`code` do `openapi.yaml` gerado.
8. `prefers-reduced-motion` anula toda animação; foco visível em todos os controles.
9. INV-UI-1 demonstrada: pagar lançamento atualiza lista, resumo e contas sem reload; 409 `lancamento-pago` oferece botão de desfazer.
10. Bundle inicial ≤ 120 KB gzip; rotas com lazy-load.
11. Nenhum `toast("em breve")`/CTA morto: grep por `em breve`, `aria-disabled="true"`, `title=` sem `aria-label`.
12. Lista P0 sem filtro de competência; cards com `?m=` sempre explícito e validado.

---

## 13. Fontes

1. **W3C — WCAG 2.2**, W3C Recommendation, 5/10/2023 — <https://www.w3.org/TR/WCAG22/> (SC 1.1.1, 1.4.3, 1.4.10, 1.4.11, 2.1.1, 2.3.3, 2.4.3, 2.4.7, 2.5.8, 4.1.2, 4.1.3).
2. **W3C — WAI-ARIA APG, Dialog (Modal) Pattern** — <https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/> (A2).
3. **RFC 9457 — Problem Details for HTTP APIs** (§3, membros adicionais) — base da extensão `code`.
4. **Vue.js oficial** — State Management/Pinia <https://vuejs.org/guide/state.html>, `<script setup>`, Vue Router lazy loading <https://router.vuejs.org/guide/>.
5. **Tailwind CSS v4 — Theme variables (CSS-first)** <https://tailwindcss.com/docs/theme> + **HeroIcons** (Tailwind Labs, MIT) <https://github.com/tailwindlabs/heroicons> — lista de ícones conferida no repositório (`rodada1-spidey.md:234-241`).
6. **ThoughtWorks Technology Radar** — Vite *Adopt* <https://www.thoughtworks.com/radar>.
7. **OWASP** — HTML5 Web Storage + Session Management Cheat Sheets (cookie HttpOnly, nada em `localStorage`).
8. **12-factor.net — Config** <https://12factor.net/config> (`VITE_API_BASE`).
9. **Michael Nygard — "Documenting Architecture Decisions"** <https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions> (ADRs §11).
10. **web.dev — Core Web Vitals** <https://web.dev/articles/vitals> (§9).
11. **Eric Evans — DDD** (2003): front como adaptador de interface; contrato HTTP como fronteira.
12. Referencial do projeto (SOMENTE LEITURA): `client/src/pages/Home.tsx` e `client/src/index.css` — citações `Home.tsx:N`/`index.css:N` em toda a spec.

---

**Revisão 1 (29/09/2026) — sessão 0008 — R6 decidida como B (opção só relatório; G3 fechada); G1 fechada (card Próximos vencimentos no P0).** Evidência: `sessoes/0008-2026-09-29-decisoes-p0/decisoes-d1-d4.md`.
