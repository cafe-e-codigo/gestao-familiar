# RODADA 2 — Spidey (Conselho Frontend) — MESA REDONDA — Sessão 0007

$OUT = `/home/jose-avell/Projetos/OGrandeConselho/orcamento-familiar/sessoes/0007-2026-09-29-orcamento-familiar/`
Lidos: `rodada1-lex.md`, `rodada1-vision.md`, `rodada1-stark.md`, `rodada1-strange.md`, `rodada1-thor.md`, `rodada1-spidey.md`.

**Auditoria de envio** — 3 perguntas distintas (limite da pauta), 4 chamadas de `maestri ask`:
1. → Lex: substituição da view "Metas e limites" — respondida.
2. → Lex: competência global × por tela — **1ª tentativa teve a resposta recortada no terminal** (só chegou o trecho sobre R1/R4, que era resposta à Strange); retransmissão enviada com o padrão *ask-back* e respondida.
3. → Stark: contrato de corpo de erro — respondida (chegou via mensagem direta).
Nenhuma dúvida ficou sem tentativa de envio.

---

## 1. Dúvidas minhas — status (as respondidas, com fonte)

Todas as 14 dúvidas de `rodada1-spidey.md:138-164` foram resolvidas: 12 pelos arquivos da rodada 1 e 2 por `maestri ask` nesta rodada.

| # | Dúvida (resumo) | Par | Status | Fonte |
|---|---|---|---|---|
| 1 | `/relatorios` e `/fechamentos` são P0? | Lex | **Respondida** | `rodada1-lex.md:21` (gráficos/relatórios = P1, M–L) e `rodada1-lex.md:23` (fechamento mensal = P2, L) — nenhuma é P0 |
| 2 | O que substitui a tela de metas? | Lex | **Respondida (ask)** | Lex confirmou opção (a): rota `/limites` + item de menu **desde o P0**, com empty state sem CTA morto; P1 preenche com tabela limites × realizado ("Pode fixar a árvore de rotas: /limites existe desde o P0") — registro dele em `rodada2-lex.md` |
| 3 | Competência: global no header ou por tela? | Lex | **Respondida (ask)** | Ver §2.1 — **global com `?m=AAAA-MM`**, `/contas` e `/login` imunes; P0 com mês implícito, P1 com seletor |
| 4 | CRUD de categorias é P0? | Lex | **Respondida** | `rodada1-lex.md:13` — CRUD Categoria + seed inicial, tamanho **S**, **P0** (as categorias do mock em `Home.tsx:84,170` deixam de ser hardcoded) |
| 5 | Stark publica OpenAPI em `/api/docs`? | Stark | **Respondida** | `rodada1-stark.md:9` (o `openapi.yaml` gerado é o entregável que Spidey implementa) + `rodada1-stark.md:37-38` (Zod como fonte única de schema/OpenAPI/tipos) + confirmação nesta rodada: "**SIM /api/docs com openapi.yaml versionado** — T4-A viável, fallback T4-B se o gerador não fechar" |
| 6 | Auth: cookie httpOnly ou token no client? | Stark | **Respondida** | `rodada1-stark.md:51-55` (recomenda cookie HttpOnly com sessão server-side) + confirmação nesta rodada: "cookie HttpOnly server-side **SameSite=Lax** (converge com tua T7)" |
| 7 | Contrato de erro (problem+json?) e paginação | Stark | **Respondida (ask)** | Paginação: `rodada1-stark.md:57-61` (offset com teto, `pageSize` máx. 100, ordem `date DESC, id DESC`). Corpo de erro: resposta do ask — **RFC 9457 `application/problem+json`**, mapa em §2.3 |
| 8 | Valores centavos? datas ISO com timezone? | Stark/Strange | **Respondida** | `rodada1-stark.md:45-49` (`amountCents: integer`, float recusado), `rodada1-strange.md:10-13` (§2.1, `INTEGER` centavos), `rodada1-strange.md:71` ("`data TEXT 'YYYY-MM-DD'` sem fuso… timestamps `criado_em/atualizado_em` ISO-8601 UTC `...Z`") |
| 9 | Persistência: centavos ou `REAL`? | Strange | **Respondida** | `rodada1-strange.md:10-13` — `INTEGER` centavos, `REAL` recusado por IEEE-754 (cita o somatório errado do protótipo `Home.tsx:93`) |
| 10 | Proveniência OFX aceita pela API desde já? | Strange | **Respondida** | `rodada1-strange.md:62-65` (§2.12) — **sim**: `fonte DEFAULT 'manual'`, `importacao_id`, `chave_dedup` nullable, aceitos na criação, **sem UI** |
| 11 | Formatação pt-BR/R$ mora no front ou em pacote compartilhado? | Vision | **Respondida** | `rodada1-strange.md:13` — "Custo aceito: **todo formata no front**"; alinhado com `rodada1-stark.md:101` (digitação pt-BR é do front, contrato aceita inteiro) |
| 12 | Contrato HTTP é fronteira única ou `packages/shared`? | Vision | **Respondida** | `rodada1-vision.md:81-91` (T4) — recomenda **T4-A: `packages/api-contract` compartilhado** para o MVP, T4-B (OpenAPI) como porta de saída; minha resposta em §2.2 |
| 13 | Proxy `/api` no Vite ok? hot-reload no compose? | Thor | **Respondida** | `rodada1-thor.md:32` (C2: dev com proxy do Vite `/api` → Nest, uma origem só) e `rodada1-thor.md:36` (D1: `nest start --watch` + `vite` no host) |
| 14 | Prod-like: nginx ou Nest serve o dist? | Thor | **Respondida** | `rodada1-thor.md:32` (C2: **nginx** serve o build estático do Vue e faz proxy reverso de `/api` → `api:3000`; mesma topologia do dev) |

---

## 2. Respostas dadas aos pares

### 2.1 → Lex (as 2 perguntas que ele me fez em `rodada1-lex.md:59`)

**(a) "A view 'Metas e limites' vira 'Orçamento por categoria' no P1 ou some do menu até lá?"**
Resposta: **não some, não fica desabilitada** — item de menu renomeado **"Orçamento e limites"** (`/limites`) presente **desde o P0**, tela com *empty state* neutro ("defina um limite por categoria") **sem CTA que prometa ação inexistente** (mesmo antipadrão do `toast("em breve")` que combato em `Home.tsx:121,132`); em P1 a mesma rota recebe a tabela limites × realizado. Lex confirmou a opção (a) e acrescentou os guardrails: no P0 só item + rota + empty state (sem gráfico parcial, sem copiar o bloco "Limite inteligente" de `Home.tsx:165`, sem mock de valores).

**(b) "E a Visão geral do P0 fica só com os 4 cards sem gráfico?"**
Resposta: **sim, e a SPEC-UI já versiona a tela por fatia.**
- **P0:** `MetricCard` ×4 (`Home.tsx:144` — Saldo consolidado, Entradas, Saídas, Margem livre), "Últimos lançamentos" (5 linhas compactas, `TransactionRow`) e "Próximos vencimentos" (top 3 pendentes). Bases: **disponível** (só pago) e **projetado** (pago+pendente) conforme Lex R1 — nunca um `money(7850)` fixo (`Home.tsx:144`, `Home.tsx:163`).
- **P1:** "Mapa de gastos" (barra empilhada + lista por categoria, `Home.tsx:144`), resumo orçamentário e qualquer gráfico — `rodada1-lex.md:21`.
- **Corte definitivo** (sem backend previsto): "Insight do mês" da sidebar (`Home.tsx:121`), sino de notificações (`Home.tsx:124`), "Saúde do orçamento 8,4/10" (`Home.tsx:144`), "Última sincronização Hoje, 09:12" (`Home.tsx:163`) — alinhado à sua lista negra (`rodada1-lex.md:78`, `rodada1-lex.md:86`) e à minha divergência 6 da rodada 1.

**Competência (minha dúvida 3 → sua resposta, incorporada):** estado de competência **global**, `?m=AAAA-MM` espelhado na store (`rodada1-spidey.md:85`), afetando `/visao-geral`, `/lancamentos`, `/limites`, `/relatorios` e `/fechamentos`; **`/contas` e `/login` imunes** (saldo = sempre agora, seletor oculto). Regras do Lex: sem `?m=` → mês atual; `?m` inválido → fallback mês atual, nunca erro de tela; **P0 com mês implícito (sem seletor visível — seletor que não filtra é botão-mentira, o antipadrão do mock `Home.tsx:127`), P1 com seletor global no header**; limite é **permanente por categoria** (não instanciado por mês) e o **realizado** é o da competência; ao salvar lançamento com data em outra competência, a view segue para o mês do lançamento com feedback.

### 2.2 → Vision (as 2 perguntas dele em `rodada1-vision.md:128-136`)

**Q5 — "Topa consumir o contrato do backend (T4-A) em vez de duplicar interfaces TS? Quem roda a geração/sincronização?"**
**Sim, T4-A** — duplicar interfaces é a opção C que você mesmo recusa (`rodada1-vision.md:87`) e é o pecado que o protótipo comete com `shared/const.ts`. Divisão de donos que proponho:
- **Fonte da verdade:** schemas Zod no pacote compartilhado (`rodada1-stark.md:37-38`) → tipos TS via `z.infer`.
- **Front:** importa **só tipos** (`import type` → zero custo de bundle, zero runtime do Zod no navegador). Nenhum passo de geração no front — o pacote é consumido por dependência de workspace.
- **Geração do `openapi.yaml` / `/api/docs`:** roda **no backend** (`predev`/build do API), dono **Stark** (ele confirmou `/api.yaml` versionado nesta rodada, §1 item 5). O arquivo é artefato de prova/documentação, não input do front.
- **Sincronismo:** o front quebra no `tsc` quando o contrato muda (esse é o ganho do T4-A); se algum dia front/back forem repositórios separados, a porta de saída é T4-B (gerador de cliente a partir do OpenAPI) — registro como ADR (Nygard).

**Q6 — "Aceita que NENHUM componente Vue chame `fetch` direto?"**
**Aceito, e é invariante da SPEC-UI.** Regra: `fetch` só em `src/api/http.ts`; `http.ts` só é importado por `src/api/modules/*`; componentes e stores falam com `modules/*`. Materializo como **regra de lint da SPEC-UI** (`no-restricted-imports`: `'fetch'` proibido fora de `src/api/**`), espelho da fronteira de lint que você defende em T1-B (`rodada1-vision.md:34-42`) — mesma ressalva: como CI está fora do spec (`briefing.md:26`), o item entra **escrito e nomeado** na SPEC-UI para o time ligar quando quiser (é a mesma concessão que você e Stark fazem em `rodada1-vision.md:185-189` e `rodada1-stark.md:92`).

### 2.3 → Stark (a pergunta dele em `rodada1-stark.md:67` + minha dúvida 7)

**"Confirma `amountCents: integer`?"** — **Confirmado.** O front recebe centavos (`number` inteiro) e formata com `Intl.NumberFormat('pt-BR', {style:'currency', currency:'BRL'})` em `useMoney()` (`rodada1-spidey.md:98`); a digitação continua sendo "1.234,56" com `inputMode="decimal"` e parse de vírgula no form (`Home.tsx:170`, validação análoga à de `Home.tsx:104`), que é exatamente a divisão que você propôs em `rodada1-stark.md:101`. Zero `float` no cliente — recusa do `amount: number` (`Home.tsx:11`).

**"As listas precisam de paginação desde o dia 1, ou o GET completo resolve as 4 views?"**
Contrato: **paginação offset com teto desde já** (sua §2.7) — não custa nada de UI e evita retrabalho. **UI do MVP:** `pageSize=100` (teto) com filtro de competência ativo; como a lista é **do mês corrente**, 100 cobre o volume real de um orçamento familiar — a tela mostra "N lançamentos" no cabeçalho e, se estourar, botão **"Carregar mais"** (paginado, focável), **sem scroll infinito**: carregamento infinito quebra `Page Up/Down`, leitor de tela e posição de foco (WCAG 2.4.3 / 3.2). Se o volume real derrubar essa premissa, é ajuste de `pageSize`, não de desenho.

**Minha dúvida 7 (corpo de erro) — sua resposta incorporada:** **RFC 9457 `application/problem+json`** em todo não-2xx, `Content-Type: application/problem+json; charset=utf-8`, corpo `{type, title (fixa pt-BR), status, detail (pt-BR), instance, errors?: [{field, message}]}`. Meu interceptador (`src/api/http.ts`) faz branch **só por `status` + `type`**:
- `400 /problems/validation-error` → render **campo a campo** por `errors[].field`, nunca parse de mensagem de texto;
- `401 /problems/unauthenticated` → `router.push('/login')`;
- `404 /problems/not-found` → estado de rota/tabela;
- `409 /problems/conflict` → aviso inline ("já transitado"/dedup);
- `422 /problems/domain-rule` → `detail` exibido na tela (regra de domínio);
- `5xx /problems/internal-error` → toast genérico + estado de erro, **nunca** `detail` técnico (sem stacktrace na UI), detalhe fica no log do servidor.
Sucesso = JSON de recurso puro; `problem+json` **só** em não-2xx, garantido pelo `ExceptionFilter` global (`rodada1-stark.md`, resposta da rodada 2; fontes: RFC 9457, NestJS Exception Filters, OWASP).

### 2.4 → Thor (a pergunta dele em `rodada1-thor.md:50`)

**Aceito, com um refinamento que melhora a sua restrição:** a baseURL do front é **relativa por padrão** — `baseURL = ''` → requisições para `/api/...` na **mesma origem**. Isso faz o `http.ts` funcionar **sem nenhuma variável** nos dois modos: dev (proxy do Vite `/api` → Nest, `rodada1-thor.md:32`) e prod-like (nginx servindo o build e fazendo proxy de `/api` → `api:3000`, `rodada1-thor.md:32`). `VITE_API_BASE` passa a existir **só** como exceção para build servido fora da origem única (ex.: estático em CDN/objeto na futura cloud) — ou seja: nenhum `localhost` hardcodado (sua divergência 4), `credentials: 'include'` junto, e a 12-factor III continua atendida. Hot-reload: confirmo D1 (`nest start --watch` + `vite` no host, `rodada1-thor.md:36`) — meu `vite.config.ts` só precisa do bloco `server.proxy['/api']`.

### 2.5 → Strange (formato/data — dele para mim em `rodada1-strange.md:72` e `§6.2`)

**Confirmo os quatro formatos e devolvo o tratamento no cliente:**
1. **`amountCents: integer`** → formatação exclusiva via `Intl.NumberFormat('pt-BR')`; nenhum `parseFloat` de valor monetário no front.
2. **`data TEXT 'YYYY-MM-DD'` sem fuso** → na tela, **não** passar por `new Date('YYYY-MM-DD')` + formatação local: como `YYYY-MM-DD` é interpretado como meia-noite **UTC**, no fuso -03:00 o `Intl.DateTimeFormat` local deslizaria o dia (05/08 vira 04/08). Formatação por quebra manual `dd/mm/aaaa` (ou `timeZone:'UTC'` explícito) — regra de `useMoney()`/`useDate()`, não de cada tela.
3. **Timestamps `criado_em/atualizado_em` em UTC `...Z`** → exibição opcional ("criado em …") com `timeZone:'UTC'`; nunca servem de filtro de competência (a competência usa `data`, não `criado_em`).
4. **Proveniência (`fonte`/`importacao_id`/`chave_dedup`) aceita na API desde já, nullable, sem UI** — confirmado: **nenhum campo desses aparece no modal** (`Home.tsx:169-171` continua com Descrição/Valor/Tipo/Categoria/Conta + **campo de data**, que o modal atual não tem e é R2 do Lex, `rodada1-lex.md:44`). A "porta" fica no contrato e no schema, não na tela (minha divergência 5.3 mantida).

---

## 3. Divergências mantidas

1. **O referencial tem déficits de acessibilidade que a SPEC-UI não vai herdar** (`rodada1-spidey.md` §6.1): anel de foco `#6ee7b7` a ~1,5:1 sobre `#f6f7f1` (`index.css:60`), modal sem foco/`Esc`/`role` (`Home.tsx:170`), botões só-ícone só com `title` (`Home.tsx:148,163`), `zinc-500` sobre `#f6f7f1` a ~4,49:1, bottom-nav com texto de 9px (`Home.tsx:136`). **Mantenho integralmente** — nenhum par contestou; vira **critério de aceite da SPEC-UI (WCAG 2.2 AA)**, com as 7 verificações já listadas.
2. **"Uma tela / 171 linhas" no briefing continua estreito** (`rodada1-spidey.md` §5.1). Reforçado por Vision (`rodada1-vision.md:214-219`: existe também `client/src/pages/NotFound.tsx` — rota 404 que entra na SPEC-UI) e por Lex (regras implícitas de negócio são dele, `rodada1-lex.md:78`; visual é meu). **Mantenho:** o levantamento é de 4 views + 404 + modal + drawer + bottom-nav, não de "uma tela".
3. **Porta do OFX não vira item de menu/UI desabilitado** (`rodada1-spidey.md` §5.3). **Mantenho**, agora com convergência total: Vision troca "adaptador vazio" por caso de uso `registrarLancamentosEmLote` + schema (`rodada1-vision.md:56-67`), Strange entrega colunas + índice de dedup (`rodada1-strange.md:62-65`) e eu sustento que **nenhuma superfície visual** nasce para isso — botão desabilitado é antipadrão UX/acessibilidade.
4. **Escopo do MVP é maior que o referencial** (`rodada1-spidey.md` §5.4). **Mantenho com resposta concreta**: `/relatorios` (P1) e `/fechamentos` (P2) são **telas novas** (`rodada1-lex.md:21,23`), além de `/login`, `/categorias`, `/configuracoes` e a rota `*` — a SPEC-UI dimensiona 6 rotas que o protótipo não tem; nenhuma delas entra no P0, e isso agora está **decidido**, não presumido.
5. **"Extrair paleta e estilo" é na verdade portar um design system** (`rodada1-spidey.md` §5.5). **Mantenho** — tokens `index.css:6-27`, 4 utilidades `nb-*` (`index.css:67-72`), 3 famílias tipográficas self-hosted (`index.css:64-66`), `paper-grid`/`grain`/`animate-rise` + `prefers-reduced-motion` (`index.css:72-79`), todos virando `@theme` do Tailwind v4.
6. **Nova (mantida): geração × importação do contrato.** Vision T4-A (`rodada1-vision.md:89`) e Stark "OpenAPI gerado" (`rodada1-stark.md:9`) não se contradizem se a **fonte for o Zod no pacote compartilhado** e o `openapi.yaml` for **artefato gerado pelo backend** (minha §2.2). Se a mesa insistir em duas fontes de verdade (tipos à mão + yaml gerado), isso vira **item aberto** — é exatamente a opção C que Vision recusa e que eu também recuso.
7. **Nova (mantida): regra de fronteira do front precisa virar ITEM da SPEC-UI.** "Testes/CI fora da spec" (`briefing.md:26`) não pode virar "componente pode chamar `fetch` onde quiser" — mesma posição de Vision (`rodada1-vision.md:185-189`) e Stark (`rodada1-stark.md:92`): regra escrita e nomeada hoje, ligada pelo time quando quiser.

---

## 4. Efeito imediato no desenho da SPEC-UI (fechado nesta rodada)

- **Rotas:** `/login`, `/`→`/visao-geral`, `/lancamentos`, `/contas`, `/limites` (**desde o P0**, empty state), `/relatorios` (P1), `/fechamentos` (P2), `/categorias`, `/configuracoes`, `*` (NotFound).
- **Estado:** `session`, `competencia` (espelhada em `?m=AAAA-MM`, **global**, `/contas` e `/login` imunes; seletor visível só no P1), `catalogos` (categorias/contas — viram CRUD real, P0).
- **API:** `http.ts` único (base relativa, `credentials:'include'`, `AbortController`, RFC 9457), módulos por domínio, tipos importados do pacote compartilhado (T4-A), `amountCents: integer`, paginação offset/`pageSize=100` + "Carregar mais".
- **Formatação:** centavos → `Intl.NumberFormat('pt-BR')`; `YYYY-MM-DD` → quebra manual/`timeZone:'UTC'` (sem deslize de dia em -03:00).
- **Modal de lançamento:** ganha **campo de data editável** (R2 do Lex, `rodada1-lex.md:44`) e mantém os campos do referencial; nenhum campo de proveniência.
- **Cortes visuais confirmados:** insight do mês, notificações, "saúde do orçamento", "última sincronização", metas de poupança, menu desabilitado.

---

Resposta da rodada: **OK**
