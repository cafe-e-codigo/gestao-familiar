# SPEC-PROD — Orçamento Familiar MVP

**Dono:** Lex Luthor (assento de Produto/Negócio) · **Sessão 0007 do O Grande Conselho** · 29/09/2026
**Status:** consolidada após Mesa Redonda (rodada 2) e Sessão de Confronto (rodada 3). **0 divergências abertas entre assentos** (Sala de Confronto: todos os vereditos ACEITOS, encerrados na 1ª rodada de confronto); **~~1 ITEM ABERTO para o usuário: R6 — fechamento mensal~~ → 0 ITENS ABERTOS: R6 DECIDIDA (29/09/2026, sessão 0008) = opção B — só relatório** (§5).
**Fontes primárias:** `briefing.md` (diretrizes fixas e decisões da entrevista), `rodada1-lex.md`–`rodada3-lex.md` (este assento), rodadas 1–3 dos pares (Vision, Stark, Spidey, Strange, Thor), nota canvas "Sala de Confronto" (vereditos), protótipo de referência `/home/jose-avell/Documentos/0001/orcamento-familiar-mvp/client/src/pages/Home.tsx`.
**Companheiras de entrega:** SPEC-UI (Spidey), SPEC-TECH (Vision integra; Stark, Strange, Thor). Consistência entre as três é critério de aceite da fase (`briefing.md:47`).
**Revisão 2 (29/09):** as 8 correções da `review-prod.md` (Vision) aplicadas. Decisões de produto da rodada: **CORTAR `/configuracoes`** (Spidey removeu rota/menu/estrutura da SPEC-UI; conferido) e **campo `atrasadosGlobais` no resumo** (Stark aceitou o contrato com ajustes de forma; Vision avisado).

---

## 1. Visão e escopo

### 1.1 O produto

Aplicação local (localhost, single-user) para uma família registrar entradas, saídas, contas e cartão, e responder duas perguntas no dia 1: **"quanto posso gastar agora?"** e **"quanto já gastei do meu orçamento este mês?"**. Idioma pt-BR, valores em R$ (`briefing.md:25`). Login local usuário+senha, sem IdP externo (`briefing.md:28`).

### 1.2 Premissas fixas (briefing — não modificadas por esta SPEC)

| # | Premissa | Fonte |
|---|---|---|
| 1 | Stack: NestJS + Vue + TypeScript + Tailwind CSS + HeroIcons (lib única) | `briefing.md:14`, `:32` |
| 2 | Docker; ambiente localhost, sem criar dívida de cloud | `briefing.md:15-16` |
| 3 | DDD + Clean/Hexagonal, domínio desacoplado do NestJS | `briefing.md:17` |
| 4 | Construir do zero; projeto em `/home/jose-avell/Documentos/0001` é SOMENTE referência (React+Express não reaproveitado) | `briefing.md:18` |
| 5 | SQLite agora, troca futura por PostgreSQL sem mexer no domínio | `briefing.md:24` |
| 6 | Testes/CI fora da spec — só não criar impedimento (a spec NÃO pode proibir o piso mínimo, ver §7) | `briefing.md:26`, `rodada1-lex.md:80` |
| 7 | Login local apenas (usuário+senha) | `briefing.md:28` |
| 8 | Entrega: SPEC-PROD (este documento) + SPEC-UI + SPEC-TECH | `briefing.md:31` |

### 1.3 Estratégia de corte: vertical (walking skeleton)

"Escopo MVP: COMPLETO" (`briefing.md:22`) = **cobertura total de escopo NA SPEC, sequenciada P0 → P1 → P2 — não existe data única final** (retorno do presidente, `rodada2-lex.md` §1-6). O corte é **vertical**: cada fatia é usável e testável de ponta a ponta, nunca uma feature achatada pela metade (`rodada1-lex.md:34`, opção B; base: Patton/Hussman, *User Story Mapping*).

- **P0 — o walking skeleton:** login → primeira conta → categoria → lançamento → saldo rodando ponta a ponta. É um **produto usável no dia 1** ("lanço metade? sim", `rodada1-lex.md:6`).
- **P1 — o "por que eu abro o app":** estados/competência completos, orçamento por categoria × realizado, busca/filtros, gráficos/relatórios, cartão de crédito + fatura, transferência (UI).
- **P2 — o que o usuário pediu mas não paga a conta:** fechamento mensal (conforme R6, §5), recorrência (com candidato a corte honesto).

**Regra de escalonamento:** se o prazo apertar, **P2 é o que escorrega — nunca o P0** (`rodada1-lex.md:27`). O que eu aceito sacrificar é **data do "completo"**, não a correção do saldo (`rodada1-lex.md:39`): saldo errado destrói a confiança e não tem conserto barato.

### 1.4 Escopo por fatia

Tamanho = relativo (S/M/L). **Número absoluto de dias/homem = LACUNA** (§7; McConnell, *Software Estimation*).

| Item | Tam. | Fatia | Observação / fonte de decisão |
|---|---|---|---|
| Auth local (login, sessão, logout) + `GET /auth/status` + `POST /auth/primeiro-acesso` | M | **P0** | Auth = P0 (Stark, `rodada2-lex.md` §1-2); status/primeiro-acesso: veredito Spidey→Stark A4 (Sala:24) — suporta o fluxo setup da R8 |
| CRUD Categorias + seed inicial | S | **P0** | Sem categoria o lançamento não fecha (R2); protótipo já modela categorias fixas (`Home.tsx:37-43`) |
| CRUD Contas + saldo inicial | S | **P0** | Sem conta, saldo mente |
| CRUD Lançamento com **data editável** | M | **P0** | Modal do referencial grava data fixa (`Home.tsx:110`) — regra nova obrigatória (`rodada1-lex.md:84`) |
| Saldo derivado por conta + total (dois números: disponível × projetado) | M | **P0** | R1; consulta derivada confirmada por Strange (`rodada1-strange.md` §2.3) |
| Visão geral sem gráfico: 4 cards + alerta de atrasados + últimos lançamentos + próximos vencimentos | M | **P0** | Cards: `Home.tsx:144` (saldo hardcoded é proibido); alerta: veredito Vision→Lex A4 (Sala:17); próximos vencimentos com **fallback**: se `?status=pendente&order=data_asc` não publicar antes da SPEC-UI, **o card sai do P0** e entra P1 (vereditos Spidey→Stark A2 / Stark→Spidey A1, Sala:22 e :25) |
| 3 resumos de status + `%` de saúde em `/lancamentos` (`porStatus` do resumo) | S | **P0** | **Ratificação** (§8, veredito Spidey→Stark A1): dados prontos no resumo, o front só deriva razões (`SPEC-UI.md:126`); `SPEC-TECH.md:627` e `SPEC-UI.md:393` (G2) alinhados em 29/09 (Vision e Spidey confirmaram) |
| Estados de pagamento: `pagar` / `desfazer-pagamento` + status derivados (pago/pendente/atrasado) | M | **P0** | Delta da rodada 2 (superou a tabela da rodada 1, que punha estados em P1): endpoints `pagar`/`desfazer-pagamento` no P0 (Stark, `rodada2-lex.md` §1-2); atraso é **derivado** (relógio), não comando (`rodada1-strange.md:27`) |
| Tipo de lançamento: entrada/saída/**transferência** no contrato | ~0 | **P0 (regra/contrato)** | Retroagir tipo depois é retrabalho de dado (`rodada1-lex.md:25`); **UI de transferência = P1** |
| Lista de lançamentos **sem filtro de competência** (data DESC, paginação) | S | **P0** | Veredito Vision→Lex A3 (Sala:16) — item criado em qualquer data aparece; ver §2.4 |
| Busca e filtros | S | **P1** | Esboçados no referencial (`Home.tsx:87-91`) |
| Competência: seletor global + filtro real nas listas + "a view segue o mês salvo" | S | **P1** | Veredito Vision→Lex A3: filtro + salto + seletor nascem juntos (Sala:16) |
| Orçamento por categoria × realizado (`/limites`) | M | **P1** | R4; **rota/menu só no P1** (veredito Vision→Lex A2, Sala:15) — sem empty state no P0 |
| Gráficos/relatórios (`/relatorios`) | M–L | **P1** | Só depois que dados reais existirem (`rodada1-lex.md:21`) |
| Cartão de crédito + fatura | L | **P1** | R5 — feature mais cara do escopo; **P0 não tem fluxo de fatura** (veredito Spidey→Stark A3, Sala:23) |
| Transferência entre contas (UI) | M | **P1** | Com o contrato já no P0 |
| Fechamento mensal (`/fechamentos`) | **L ou M** | **P2** | Depende da escolha do usuário em **R6** (§5) |
| Recorrência automática | L | **P2** | No MVP: flag/marcador (`Home.tsx:11`) + geração manual; automática é fase 2, candidata a corte (`rodada1-lex.md:24`) |

### 1.5 O que "COMPLETO" significa para o time

O escopo do `briefing.md:22` está **100% coberto** nas três fatias da §1.4 — nada foi cortado do que o usuário pediu (os cortes estão em §6 e são dele, `briefing.md:29-30`). O time deve construir **nesta ordem**; nada de P1 antes do P0 fechar ponta a ponta (disciplina do corte B, `rodada1-lex.md:34`).

---

## 2. Regras de negócio

### 2.1 As duas bases — nunca misturar

Toda tela e toda regra declaram de qual base nasce o número:

| Base | Definição | Onde governa |
|---|---|---|
| **Disponível (pago)** | `pago_em IS NOT NULL` — caixa real | Saldo por conta, card "quanto posso gastar agora" (R1) |
| **Projetado** | pago + pendente | Linha secundária do card de saldo (R1) |
| **Realizado / comprometido** | pago + pendente **da competência** | Orçamento × realizado (R4) |
| **Atrasados** | pendente com `data < hoje`, **qualquer competência** | Alerta global da Visão geral (§2.2-R1a) |

Misturar bases é o erro do próprio referencial (soma pago+pendente em `Home.tsx:93`; saldo fixo `money(7850)` em `Home.tsx:144`) — **proibido** (`rodada1-lex.md:43`).

**Bases dos cards da Visão geral — declaradas (C6):** Saldo consolidado = *disponível* + *projetado* (R1); **Entradas, Saídas e Margem livre = comprometido da competência** (pago+pendente, mesma base do R4; **Margem livre = Σ entradas − Σ saídas**, ambas comprometidas) — conforme `SPEC-TECH.md:612`. O referencial soma tudo sem filtro de status (`Home.tsx:93,144`), exatamente a mistura que esta seção proíbe; toda tela declara a base do número.

### 2.2 Regras (R1–R9, com os amendimentos do confronto)

- **R1 — Saldo (P0).** Saldo de conta = saldo inicial + Σ entradas pago − Σ saídas pago; saldo é **consulta derivada**, nunca coluna espelho (R3, confirmado por Strange: dual-write recusado, `rodada1-strange.md` §2.3). Card Saldo consolidado = **disponível** (base pago) + linha secundária **projetado** (pago+pendente) — bases nunca misturadas (`rodada2-lex.md` §2 → Strange).
  - **R1a — Alerta de atrasados (amendment, veredito Vision→Lex A4, Sala:17).** O card "quanto posso gastar agora" **não desconta** atrasados (o número continua sendo o caixa pago, para reconciliar com o app do banco — a alternativa de descontar foi recusada porque quebra a confiança no saldo); em compensação a Visão geral **nomeia os atrasados como número próprio**: linha/alerta *"R$ X atrasados desde YYYY-MM"* dentro do card Saldo (+ a linha no resumo de status). **O alerta é global, nunca por mês.** Silêncio sobre atraso é defeito de produto: a regra acima, sem isso, exibiria "disponível R$ 1.000" com R$ 800 atrasados de julho no dia 1. **Escopo do valor do alerta (coordenação Stark/Vision, 29/09):** o `atrasadoCents` do `porStatus` é da competência (`SPEC-TECH.md:932,938`) e só o `desde` é global (`SPEC-TECH.md:941`) — insuficiente para o alerta global; contrato ajustado pelo **Stark (ACEITO com 3 ajustes de forma)**: campo **`atrasadosGlobais: {totalCents, desde}`** em `GET /relatorios/resumo`, **sem** filtro de competência, mesma query que o `desde` (atomicidade: total e `desde` saem juntos), `desde: null` quando `totalCents = 0` (alerta some, nunca data fantasma); `atrasadoDesde` top-level é absorvido por `atrasadosGlobais.desde` (um fato, uma fonte — a divisão de escopo nasceu justamente daqui); `porStatus.atrasadoCents` do mês **intacto** para os 3 cards de status (recuso globalizar esse campo: mataria "Em dia (N atrasadas)" do mês). Custo ~0 (1 SUM extra).
- **R2 — Lançamento (P0).** Valor > 0; tipo ∈ {entrada, saída, transferência}; conta obrigatória; categoria obrigatória com default "Outros" (`Home.tsx:84`); data obrigatória e **editável**; não existe lançamento "sem conta".
  - **R2-amend — Pago congela edição/exclusão (amendment, `rodada2-lex.md` §2 → Stark (b)).** `PUT`/`DELETE` em lançamento pago = **409 RFC 9457** com `detail` acionável e **`code`** (extensão acordada: enum fechado no contrato, tabela `code`→ação na SPEC-UI, veredito Stark→Spidey A2, Sala:26) — exige `desfazer-pagamento` antes. Custos: 2 cliques para corrigir um erro raro × risco de alteração silenciosa de histórico contabilizado; o padrão **generaliza para R6** (mês fechado = mesmo `code`, cliente já treinado). Após desfazer: edição/exclusão normal com recálculo (R3). Botão "desfazer pagamento" existe no referencial (`Home.tsx:98-101`).
- **R3 — Exclusão (P0).** Excluir/recalcular nunca dual-write; saldo deriva da consulta.
- **R4 — Orçamento × realizado (P1).** Limite por categoria **vigente/permanente** (não instância por mês — alinha `rodada2-lex.md` §2 → Spidey (3) e o fluxo §3-P1-9) × realizado **da competência** = pago + pendente (comprometido). **Modelo do limite (decisão de produto sobre INC-13/C9, 29/09): linha única por `(usuario_id, categoria_id)` com `limite_centavos` + timestamps — sem colunas `ano`/`mes`**; a tabela `orcamento` nasce só na migração P1 (nada de limite no P0, veredito Vision→Lex A2). Consequência registrada e **custo aceito**: o histórico não versiona o limite — julho é avaliado pelo limite **vigente hoje** (mesma classe do risco da opção B do R6); versionamento por competência = fase 2, só se uso real pedir. (`rodada2-lex.md` §2 → Strange: decisão final sobre a dúvida do Strange — só-pago faria o orçamento mentir no meio do mês e divergiria da R5). Estouro **alerta, não bloqueia**. Limite opcional (sem limite = fora do orçamento, não erro). *Realizado continua **por competência**: o atrasado de julho fica fora do realizado de setembro — é julho que está estourada; o alerta global de R1a cobre a visão "hoje" (Sala:17).*
- **R5 — Cartão de crédito (P1).** Conta-cartão com fatura mensal; **compra é lançamento na data da compra** (despesa incorrida na compra, não no pagamento da fatura); **pagamento de fatura é transferência, não despesa** (senão contabiliza em dobro). **Parcelamento fora do MVP** (`rodada1-lex.md:47` — não está no briefing; corte, não reabrir). Ciclo de fatura é **agregado separado** do fechamento mensal (`rodada1-stark.md:98`, confirmado em `rodada2-lex.md` §2 → Vision (a)).
- **R6 — Fechamento mensal (P2).** **~~ITEM ABERTO — decisão do usuário, agora~~ DECIDIDA (29/09/2026, sessão 0008): opção B — só relatório** (retorno do presidente, `rodada2-lex.md` §1-6): duas opções em custo/benefício na **§5** (histórico das duas opções preservado; decisão gravada na §5). Até a escolha: **nenhum estado de mês é desenhado** — "fechar o mês" no P0/P1 é leitura derivada pura; o **seam** (toda mutação de lançamento passa pelos casos de uso do `application/`) fica garantido **por regra nomeada do `pnpm arch:check`** (`adapters/http` não importa persistência; escrita só via `application/`) — veredito Vision→Lex A1, Sala:14 — retrofit futuro do guard de fechamento = condicional a esse enforcement (era "premissa em prosa", agora é mecanismo).
- **R7 — Recorrência (P2).** No MVP: flag/marcador (`Home.tsx:11`), geração manual; automática é fase 2 (YAGNI — Fowler, `rodada1-lex.md:68`).
- **R8 — Login (P0).** Single-user local; **primeira execução cria o usuário** (`rodada1-lex.md:50`): `GET /auth/status` público `{configurado}` → se `false`, tela de primeiro acesso envia `POST /auth/primeiro-acesso {senha}` (one-shot; corrida de dois browsers = 409 `ja-configurado`) — veredito Spidey→Stark A4, Sala:24. Sessão curta com cookie HttpOnly (não replico o cookie de 1 ano do referencial, `shared/const.ts:2`). **Sem TLS no MVP** — loopback é secure context (W3C Secure Contexts), risco aceito registrado no relatório; flag `Secure` vem de env `COOKIE_SECURE`, não hardcoded (`rodada2-lex.md` §2 → Thor).
- **R9 — Multiusuário futuro.** Entidade "dono" real no modelo desde a migração 1 (`usuario_id NOT NULL`, `rodada1-strange.md` §2.3), sem UI de troca de usuário — sem dívida, sem escopo.

### 2.3 Estados e o relógio

- **Pago:** derivado de comando (`pagar`/`desfazer-pagamento`), não marcação manual na criação.
- **Pendente:** `pago_em IS NULL`.
- **Atrasado:** pendente com `data < hoje` — **derivado pelo relógio de domínio**, nunca estado persistido (não há "job de atraso" no P0).
- **Descontos/estornos/parcelas:** fora do MVP (§6).

### 2.4 Competência (mês) — escopo por fase

Regra global, decidida em `rodada2-lex.md` §2 → Spidey (3) efeita pelos vereditos:

| Fase | Comportamento |
|---|---|
| **P0** | Competência **implícita = mês atual** e **escopa só os cards** da Visão geral (`GET /relatorios/resumo?m=`). A **lista de lançamentos não filtra** (contrato: `GET /lancamentos` sem filtro, `data DESC`, paginação com `pageSize=100`) — veredito Vision→Lex A3, Sala:16: item criado com data 05/08 aparece na hora, **sem salto de navegação e sem beco**. Rota pode já aceitar `?m=` (degrau de deep link), **sem seletor visível** — controle que não filtra é botão-mentira. |
| **P1** | Seletor **global** no header: `?m=AAAA-MM` em `/visao-geral`, `/lancamentos`, `/limites`, `/relatorios` (e `/fechamentos` em P2); **`/contas` fora do filtro** (saldo é sempre-agora). Formato validado `^(20\d{2})-(0[1-9]|1[0-2])$`; ausente → mês atual (resolve no relógio de domínio); inválido → fallback, nunca erro (veredito Stark→Spidey A3, Sala:27). **Filtro na lista + salto "a view segue o mês salvo" + seletor = um único pacote P1.** |

*Reconciliação registrada:* o contrato (SPEC-TECH) declara `?m=` opcional desde o P0 nos endpoints válidos (veredito Stark→Spidey A3); o **comportamento** do front no P0 é enviar `m` **somente ao resumo** — a lista fica sem filtro por decisão de produto acima. Do P1 em diante, o seletor passa a enviar `m` nas rotas de competência.

### 2.5 Guardrails de produto (valem em todas as fatias)

1. **Nunca número decorativo:** nenhum valor hardcoded/mock chega à tela (proibido `money(7850)` de `Home.tsx:144`).
2. **Botão-mentira proibido:** controle que não filtra, item de menu sem conteúdo, `toast("em breve")` (`Home.tsx:121,132`) — ou a ação existe, ou a peça não existe.
3. **Empty states honestos:** neutros, sem CTA que prometa ação inexistente (Spidey, `rodada2-spidey.md:42`).
4. **Bases nunca misturadas** (§2.1).
5. **Feedback sempre encontra o item:** após salvar, o lançamento aparece na lista da tela; com o pacote P1 de competência, a view acompanha a data salva (Sala:16).
6. **Ficções do referencial não viram requisito:** "Insight do mês 18%" (`Home.tsx:121`), "Última sincronização 09:12" (`Home.tsx:163`), "Saúde do orçamento 8,4/10" (`Home.tsx:144`), sino de notificações (`Home.tsx:124`) — **fora de escopo** (`rodada1-lex.md:78`, mantida em `rodada2-lex.md` §3-4).

---

## 3. Fluxos do usuário

### P0 — walking skeleton (ordem importa)

1. **Setup** (primeira execução): `GET /auth/status` → `configurado:false` → **modo primeiro-acesso em `/login`** (definir senha, `POST /auth/primeiro-acesso`) → login automático → **`/contas` com convite "crie a 1ª conta"** (destino pós-setup fixado aqui — `SPEC-UI.md:106`; o saldo inicial nasce nesse passo) → `/visao-geral`; categorias já vêm no seed (`Home.tsx:20-43`). Sem este passo o usuário abre o app vazio (`rodada1-lex.md:88`). **INC-7 RESOLVIDA (29/09, pós-conselho — decisão de produto, ratificada):** `pnpm db:seed` **reusa o MESMO caso de uso de primeiro-acesso** (transação única: usuário + categorias padrão — é aqui que `GET /categorias` passa a devolver a lista, mesma transação do onboarding, respondendo o review-tech C11), coerente com `GET /auth/status`, que passa a devolver `configurado=true`; `db:seed:bulk` = **só** volume de lançamentos para `db:explain` (exige usuário já existente — FK `usuario_id NOT NULL`; **nunca cria usuário**). **Preserva o R8:** no caminho de produção nada muda (`configurado:false` → tela de primeiro-acesso → senha definida **pelo usuário** → `/contas` → `/visao-geral`; a 1ª conta continua nascendo do convite — seed **não** cria conta, saldo inicial é ato do usuário); no modo 3 o seed é atalho de dev que cai no form de login normal (`configurado:true`). **Condições do aval:** (a) a senha do seed vem de argumento/env e é **recusada se vazia — proibida senha default hardcoded** (R8, OWASP Password Storage); (b) `db:seed` é passo documentado **apenas do modo 3 (dev)**, fora do caminho de produção (`SPEC-TECH.md:55`, INC-7 fechada).
2. **Registrar:** `/lancamentos` → "Novo lançamento" (modal com **data editável**, default hoje, `Home.tsx:110`) → salvar → item aparece na lista → cards/saldos recalculados (R1).
3. **Pagar / desfazer:** ações na linha da lista (`Home.tsx:98-101`) → `pagar`/`desfazer-pagamento` → disponível/projetado/atrasados mudam.
4. **Corrigir um pago:** editar/excluir lançamento pago → **409** com `code` → UI mostra o botão **"Desfazer pagamento"** → desfazer → editar → pagar (R2-amend).
5. **Acompanhar:** `/visao-geral` — 4 cards, alerta de atrasados (R1a), últimos lançamentos, próximos vencimentos (top-3 pendentes; fallback de escopo conforme §1.4).
6. **Revisar:** `/lancamentos` — lista completa paginada (sem filtro de mês), busca/filtros **P1**.
7. **Contas:** `/contas` — saldo disponível × projetado por conta (R1), edição de conta, saldo inicial.

### P1 — orçamento e ciclo completo

8. **Competência:** seletor global → cards, lista, limites e relatórios do mês escolhido; novo lançamento com data de outro mês → a view acompanha (Sala:16).
9. **Orçamento:** `/limites` — tabela limite × realizado por categoria; estouro **alerta, não bloqueia** (R4); limite é permanente/vigente, não instância por mês.
10. **Relatórios:** `/relatorios` — mapa de gastos (barra empilhada), evolução por mês (`Home.tsx:144`); substitui as ficções cortadas.
11. **Cartão/fatura:** conta-cartão → compras viram lançamentos na data da compra → fatura mensal → **pagar fatura = transferência** (R5); tela de fatura própria, ciclo separado do fechamento mensal.
12. **Transferência (UI):** mesmo fluxo de lançamento com tipo `transferência`.

### P2 — fechamento e recorrência

13. **Fechar o mês (conforme R6, §5):** opção A → botão "Fechar mês" (bloqueio + 409 `code=mes-fechado`) e "Reabrir mês" explícito; opção B → `/fechamentos` mostra o relatório derivado do mês.
14. **Recorrência:** marcador + geração manual (`Home.tsx:11`); automática fora (§6).

---

## 4. Cinemategrafia de telas (P0 → P1 → P2)

Árvore de rotas **final fixada como documento** (versão por fatia — Spidey, `rodada2-spidey.md:45`); o que muda entre fatias é **presença no menu**, não o endereço.

| Rota / tela | P0 | P1 | P2 |
|---|---|---|---|
| `/login` (com **modo** primeiro-acesso — sem rota `/primeiro-acesso` separada, alinhado a `SPEC-UI.md:66,106`) | ✅ | ✅ | ✅ |
| `/visao-geral` | 4 cards + alerta atrasados + últimos lançamentos + próximos vencimentos *(sem gráfico)* | + mapa de gastos e resumo orçamentário | idem |
| `/lancamentos` | lista completa (sem filtro de mês) + modal com data + pagar/desfazer + 409-guided + **3 resumos de status + `%` (ratificados, §1.4)** | + seletor de competência, busca/filtros, `?status`/`?order` | idem |
| `/contas` | ✅ (saldo disponível × projetado) | + transferência (UI) | idem |
| `/categorias` | ✅ CRUD + seed | ✅ | ✅ |
| `/limites` (Orçamento e limites) | ❌ **fora do menu** | ✅ tabela limite × realizado | idem |
| `/relatorios` | ❌ | ✅ | ✅ |
| `/fechamentos` | ❌ | ❌ | ✅ (conteúdo = escolha R6) |

**Corte de conteúdo por tela (referencial → produto):**

- **Visão geral P0:** só o que é dado real — Saldo consolidado (`disponível` + `projetado` + alerta `R$ X atrasados desde YYYY-MM`), Entradas, Saídas, Margem livre (`Home.tsx:144`); "Últimos lançamentos" (5) e "Próximos vencimentos" (top-3 pendentes, `Home.tsx:144`). **Saem:** Insight do mês, sino, Saúde do orçamento 8,4/10, Última sincronização (`rodada2-spidey.md:48`).
- **Lançamentos P0:** lista + modal com data (`Home.tsx:110`) + ações de estado (`Home.tsx:98-101`); paginação `pageSize=100` + "Carregar mais" (sem scroll infinito — WCAG 2.4.3/3.2, Spidey `rodada2-spidey.md:68-69`); valores em centavos no contrato, formatação `Intl.NumberFormat('pt-BR')`, zero `parseFloat` (`rodada2-spidey.md:66`; defeito do referencial em `Home.tsx:93,104`, `rodada1-spidey.md:98`).
- **Menu evoluindo:** P0 = Visão geral · Lançamentos · Contas · Categorias; **P1 acrescenta** "Orçamento e limites" e "Relatórios"; **P2 acrescenta** "Fechamentos". "Conectar conta"/"Faturas em aberto" com sync (`Home.tsx:163`) **não existem** (§6).

---

## 5. R6 — DECIDIDA (29/09/2026, sessão 0008): opção B — só relatório

**DECIDIDO (29/09/2026 — entrevista usuário × orquestrador, sessão 0008): opção B — só relatório.** `/fechamentos` (P2) é leitura derivada pura, sem estado de competência e sem comandos `/fechar`/`/reabrir`; o **seam** (toda mutação passa pelos casos de uso do `application/`) segue garantido pelo `pnpm arch:check` (ADR-07/ADR-08 mantidos). As duas opções e a recomendação abaixo ficam **preservadas como histórico** da decisão.

O briefing diz "fechamento mensal" sem definir o que significa (`briefing.md:22`). O presidente determinou: **levar ao usuário como item aberto, com as duas opções em custo/benefício** (`rodada2-lex.md` §1-6). Nenhum assento desenha estado de fechamento antes da escolha.

### Opção A — Congelamento opcional do mês + relatório

| | |
|---|---|
| **O que é** | Comando "Fechar mês" bloqueia criar/editar/excluir lançamentos da competência (409 `code=mes-fechado`, mesmo mecanismo do R2-amend); "Reabrir mês" explícito e auditável; `/fechamentos` mostra o relatório do mês fechado. |
| **Custo** | **L** (`rodada1-lex.md:23`) — estado persistido da competência, comando `/fechar`+`/reabrir`, guard em toda mutação (o seam do R6 já é premissa do P0, mas o guard é trabalho novo). |
| **Benefício** | Histórico imutável: ninguém altera retroativamente um mês já avaliado; trava erro de edição silenciosa; é o padrão contábil que famílias esperam de um "fechar o mês". |
| **Risco** | Mês fechado errado exige reabertura (fluxo novo); empurra o P2 para a direita. |

### Opção B — Só relatório mensal derivado

| | |
|---|---|
| **O que é** | Sem estado, sem comando: `/fechamentos` é leitura pura do mês (entradas, saídas, por categoria, evolução) — exatamente a base que o P0/P1 já tem. |
| **Custo** | **M** (`rodada1-lex.md:48`) — zero máquina de estado. |
| **Benefício** | Menos código, menos risco, P2 mais leve; nada a reabrir porque nada trava. |
| **Risco** | O histórico **pode mudar depois** de "visto" (é derivado) — se o usuário editar um mês antigo, o relatório muda retroativamente sem aviso. |

### Recomendação do assento de produto

**B no MVP, A como evolução.** Justificativa de custo/benefício: a dor que A resolve (edição retroativa de histórico) só aparece **depois** que o produto é usado de verdade — e o seam do P0 (regra nomeada no `arch:check`, R6/R1a acima) mantém a porta barata: entrar com A depois é adicionar o guard, não refazer mutações. **Estou sacrificando a auditoria forte por prazo aqui — explícito:** se o usuário valorizar histórico imutável desde o dia 1 (uso real contábil), A paga o L; essa é a escolha dele, não minha.

**O que NÃO muda com a escolha:** P0 e P1 são idênticos nos dois caminhos; `/fechamentos` existe desde o P2 nas duas opções; ciclos de fatura continuam separados (R5).

---

## 6. O que sai do MVP

### 6.1 Cortes definitivos (decisões do usuário — não reabrir)

| Corte | Fonte |
|---|---|
| **Metas de poupança** (limites por categoria ficam; metas de poupança = fase 2) | `briefing.md:29` |
| **Importação OFX** → fase 2, com porta preservada (§6.2) | `briefing.md:30` |
| **Parcelamento de cartão** | `rodada1-lex.md:47` |
| **Sincronização bancária / "Conectar conta" / "Faturas em aberto"** (botões-mentira do referencial) | `rodada1-lex.md:86`, guardrail §2.5-2 |
| **Insights/analytics** ("Insight do mês", "Saúde do orçamento") e sino de notificações | `rodada1-lex.md:78`, §6 |
| **TLS no MVP** (HTTP puro localhost; risco aceito registrado; `COOKIE_SECURE` via env) | `rodada2-lex.md` §2 → Thor |
| **Login social/IdP/e-mail de verificação** | `briefing.md:28` |
| **UI de troca de usuário** (dono já real no modelo — R9) | `rodada1-lex.md:51` |
| **Recorrência automática** no MVP (flag + geração manual; automática = fase 2, candidata a corte) | `rodada1-lex.md:24`, R7 |
| **Tela de Configurações** — não listada no escopo do briefing (`briefing.md:22`); **corte decidido e mantido** (revisão Vision, 29/09): sem endpoint de troca de senha no contrato (`SPEC-TECH.md:515,601-604`), "Sair" já vive no rodapé (`SPEC-UI.md:102`); Spidey removeu rota/menu/estrutura da SPEC-UI (nota de corte, `SPEC-UI.md:147`) | decisão de escopo deste documento, reafirmada na rodada 2 de revisão |
| **Testes/CI como requisito** — fora da spec; a spec não pode proibir o piso mínimo (§7, divergência mantida `rodada2-lex.md` §3-2) | `briefing.md:26` |

### 6.2 OFX — fase 2 com a porta preservada (texto único, veredito Lex→Vision A1, Sala:42)

Obrigação do `briefing.md:30` é **não retrabalhar o domínio depois**. Ficou fixado um único texto (a versão antiga que pedia caso de uso de lote no P0 foi carimbada SUPERADA):

- **P0 entrega a porta aberta:**
  1. toda criação de lançamento passa pelo caso de uso de criação com **proveniência** (default `fonte='manual'`);
  2. schema com `fonte`, `importacao_id`, `chave_dedup` + **índice parcial único de dedup** + tabela `importacao` (`rodada1-strange.md:63-65`);
  3. **`chave_dedup` é gerada só pelo servidor** — proibida como input do cliente (400 strict; veredito Spidey→Stark A3, Sala:23), o que mantém o índice sem envenenamento.
- **Fase 2 adiciona:** caso de uso de lote (`registrarLancamentosEmLote`) + adaptador de entrada OFX, ambos chamando a **mesma regra de criação** — domínio intocado (`rodada2-vision.md` §2.1).

---

## 7. LACUNAS declaradas (onde não há número medido, não há número — nem estimativa disfarçada)

1. **Sem baseline de time/tempo:** todos os tamanhos (S/M/L) são relativos; dias-homem são ficção sem histórico de entrega deste time (McConnell, *Software Estimation*; sustenta `rodada1-lex.md:6`).
2. **Sem volume medido de uso:** não há medição de lançamentos/mês de uma família real — `pageSize=100`, índices e o top-3 de vencimentos assumem volume baixo; **medir no primeiro uso real** antes de qualquer otimização.
3. **Sem pesquisa de usuário:** onboarding (fluxo setup) e hierarquia de cards derivam do protótipo, não de teste com usuário; validação é pós-entrega.
4. **Custo real de R6 em dias não existe:** A = "L", B = "M" — tamanhos relativos; a decisão do usuário em §5 **não pode usar número absoluto** que não temos.
5. **Telas novas não dimensionadas** (relatórios, fechamentos, categorias, login = trabalho novo, não derivação do protótipo — Spidey, divergência mantida `rodada2-lex.md` §3-5): entram no plano da SPEC-UI sem baseline comparativa.
6. **Sem SLA/latência alvo:** ambiente localhost, sem requisito de performance medido.
7. **Acessibilidade:** o piso (WCAG 2.2 AA, incl. 2.4.3/3.2) é decisão da SPEC-UI e a **auditoria automatizada (axe/Lighthouse) já é critério de aceite** dela (`SPEC-UI.md:302,409`); o que **não** existe é certificação/auditoria humana — a declaração de intenção vai até a etapa automatizada, não até laudo.
8. **Piso de verificação sem CI** (referência da premissa 6, F3): testes/CI ficaram fora da spec (`briefing.md:26`); o que restou como contrato — `pnpm arch:check`, `openapi.yaml` gerado, `/healthz` (`rodada2-lex.md` §3-2, divergência mantida) — está especificado, mas **sem baseline de execução** (quem roda, com que frequência): LACUNA. A spec não pode proibir esse piso mínimo (§1.2-6).

---

## 8. Rastreabilidade — vereditos da Sala de Confronto incorporados

Todos os vereditos foram ACEITOS (Sala de Confronto); **nenhuma divergência de confronto ficou aberta para o usuário** — o único item aberto ~~é~~ **era** R6 (§5), que nasceu no briefing — **decidida em 29/09/2026 (sessão 0008): opção B, só relatório; nenhum item aberto restante**.

| Veredito | Efeito nesta SPEC |
|---|---|
| Vision→Lex A1 (Sala:14) | Seam de mutação = **regra nomeada no `pnpm arch:check`**, não premissa em prosa (R6) |
| Vision→Lex A2 (Sala:15) | **`/limites` fora do P0** (rota P1) — §4; alternativa "realizado por categoria no P0" recusada (resumo P0 = leitura dos cards) |
| Vision→Lex A3 (Sala:16) | **Sem salto no P0**; lista sem filtro de competência no P0; pacote filtro+salto+seletor = P1 (§2.4) |
| Vision→Lex A4 (Sala:17) | **R1a: alerta global de atrasados** com `desde`; disponível continua caixa pago (§2.2) |
| Lex→Vision A1–A3 (Sala:42-44) | Texto único da porta OFX (§6.2); contrato = síntese Stark (`contracts/` Zod, `openapi.yaml` gerado, front `import type` — Sala:19); R6 recategorizado como **produto** (§5) |
| Spidey→Stark A1 (Sala:21) | `GET /relatorios/resumo` no P0 ampliado para **`porStatus` + `atrasadoDesde`** (mesma base, leitura pura, custo ~0) — **ratificado pelo assento de produto**: serve os cards de status E o alerta R1a; gráficos seguem P1. **Efeito: 3 resumos + `%` = P0** (§1.4/§4) — `SPEC-TECH.md:627` (corte removido) e `SPEC-UI.md:393` (G2 FECHADA/ACEITA) alinhados em 29/09 |
| Spidey→Stark A2 (Sala:22) | Card "Próximos vencimentos" = `?status=pendente&order=data_asc` + `LancamentoListaDTO`; **fallback: card sai do P0** se não publicar antes da SPEC-UI (§1.4) |
| Spidey→Stark A3 (Sala:23) | **Fatura fora do P0** (cartão = P1); `chave_dedup` só servidor (§6.2) |
| Spidey→Stark A4 (Sala:24) | `GET /auth/status` + `POST /auth/primeiro-acesso` (fluxo setup, R8) |
| Stark→Spidey A1–A4 (Sala:25-28) | Fallback do card (A1); **`code` RFC 9457** para o 409-guided (A2, R2-amend); `?m=` com regex de mês (A3, §2.4); invariante de invalidação de cache = SPEC-UI (A4) |
| Thor⇄Strange (Sala:29-41) | Infra (backups, UID, dev em host, migração one-shot, `pnpm db:explain`) — **repassados à SPEC-TECH**, nenhum efeito de regra de produto |

---

## 9. Fontes de mercado (usadas nas rodadas)

- **Eric Evans — *Domain-Driven Design* (Addison-Wesley, 2003):** linguagem ubíqua e regras de domínio antes de tela/endpoint (R1–R5).
- **Jeff Patton & David Hussman — *User Story Mapping* (O'Reilly, 2014):** walking skeleton e mapa de releases — base do corte P0→P1→P2 (§1.3).
- **Martin Fowler — bliki "YAGNI"** (martinfowler.com/bliki/Yagni.html): recorrência automática, parcelamento e casos de uso sem consumidor fora (§6).
- **Martin Fowler — bliki "AnemicDomainModel"** (martinfowler.com/bliki/AnemicDomainModel.html): saldo/orçamento como regra, não cálculo espalhado (R1/R4).
- **Eric Ries — *The Lean Startup* (Crown Business, 2011):** MVP é instrumento de medição — P0 precisa ser usado para valer (§7-3).
- **OWASP Password Storage Cheat Sheet** (cheatsheetseries.owasp.org): hash de senha sem senha em log (R8).
- **Steve McConnell — *Software Estimation* (Microsoft Press, 2006):** sem baseline, estimativa numérica é ficção (§7-1).
- **RFC 9457 (Problem Details):** corpo de 409/422 com `detail` acionável + extensão `code` (R2-amend).
- **W3C Secure Contexts:** loopback é contexto seguro — sustenta a dispensa de TLS no MVP com risco registrado (R8).
- **12-Factor App (III Config, X Dev/prod parity):** `COOKIE_SECURE` via env; dado por ambiente (`rodada2-lex.md` §2 → Thor).

---

## 10. Critérios de aceite desta SPEC (produto)

1. Todo item do `briefing.md:22` aparece em §1.4 nas fatias P0/P1/P2 — **cobertura total** (`briefing.md:47-49`); **sequência sem data única final** = retorno do presidente (`rodada2-lex.md` §1-6, já citado em §1.3).
2. Toda regra remete a diretriz fixa, decisão do usuário ou decisão marcada desta sessão (`briefing.md:48`).
3. ~~R6 é o **único** item aberto~~ **R6 era o único item aberto e foi DECIDIDA em 29/09/2026 (opção B, §5) — 0 itens abertos;** todos os confrontos fechados (§8).
4. Handoff: SPEC-UI consome §2.5 (guardrails), §3–§4 (fluxos/cinemategrafia); SPEC-TECH consome §2 (regras/bases), §6.2 (porta OFX) e os vereditos de infra da §8; qualquer divergência entre as três specs é bloqueio antes do relatório final (`briefing.md:47`).

---

**Revisão 3 (29/09/2026) — sessão 0008 — R6 decidida como B (opção só relatório).** Evidência: `sessoes/0008-2026-09-29-decisoes-p0/decisoes-d1-d4.md`.
