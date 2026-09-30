# REVIEW-PROD — Verificação da SPEC-PROD (Sessão 0007)

**Revisor:** Vision (assento de Arquitetura) — não autor do documento, leitura de revisor.
**Arquivo revisado:** `/home/jose-avell/Projetos/OGrandeConselho/orcamento-familiar/specs/SPEC-PROD.md`
(289 linhas · 30.459 bytes · mtime 29/09 03:56, anterior à SPEC-TECH 04:21 e à SPEC-UI 04:23).
**Data:** 29/09/2026.

**Método (prova mecânica):** leitura integral das 289 linhas; checagem por comando de cada
citação material — `briefing.md` (linhas 14-32, 45-50), nota "Sala de Confronto" (47 linhas,
lidas integralmente via `maestri note read`), protótipo `Home.tsx` + `shared/const.ts`
(`sed`/`grep` nas linhas citadas), `rodada1/2/3-lex.md` (linhas 6,11,23,31,32,39-40,47,48,50,80,84,86,88);
grep cruzado em `specs/SPEC-UI.md` (429 linhas) e `specs/SPEC-TECH.md` (1.484 linhas).

---

## VEREDICTO: **APROVADO COM CORRECOES**

A spec é sólida: escopo 100% coberto, vereditos da Sala incorporados com rastreabilidade
correta (§8), fontes de mercado reais, lacunas declaradas com honestidade. As correções
não mudam nenhuma decisão de produto — são 2 alinhamentos inter-spec materiais, 4 correções
internas menores e 3 citações imprecisas. **Lista objetiva na §6** (8 itens).

---

## 1. Diretrizes fixas do briefing — 8/8 ✅

| # | Diretriz | Evidência na SPEC-PROD | Fonte conferida |
|---|---|---|---|
| 1 | NestJS+Vue+TS+Tailwind+**HeroIcons Único** | `SPEC-PROD.md:20` (Linha 1 da tabela: "HeroIcons (lib única)") | `briefing.md:14` e `:32` = "HeroIcons como lib ÚNICA (FontAwesome descartado)" ✅ |
| 2 | Docker + localhost | `SPEC-PROD.md:21`, `:14` | `briefing.md:15-16` ✅ |
| 3 | Camadas desacopladas do Nest (DDD+Clean/Hexagonal) | `SPEC-PROD.md:22` | `briefing.md:17` ✅ |
| 4 | Construir do zero (referência só referência) | `SPEC-PROD.md:23` | `briefing.md:18` ✅ |
| 5 | SQLite agora, PostgreSQL depois sem mexer no domínio | `SPEC-PROD.md:24` | `briefing.md:24` ✅ |
| 6 | Testes/CI fora da spec (só não criar impedimento) | `SPEC-PROD.md:25` | `briefing.md:26` ✅ |
| 7 | Login local (sem IdP) | `SPEC-PROD.md:26`, R8 `:95` | `briefing.md:28` ✅ |
| 8 | pt-BR / R$ | `SPEC-PROD.md:14` | `briefing.md:25` ✅ |

Nenhuma recomendação da spec viola a stack (nenhuma lib fora da lista; `Intl.NumberFormat` é
built-in do navegador; gráficos ficam a cargo da SPEC-UI em SVG).

## 2. Decisões da entrevista incorporadas — 5/5 ✅

| Decisão | Evidência | Conferência |
|---|---|---|
| Sem metas de poupança | `SPEC-PROD.md:213` (+ limites de categoria mantidos) | `briefing.md:29` ✅ |
| OFX fase 2 **com porta preservada** | `SPEC-PROD.md:214`, `:225-233` (§6.2: proveniência + `chave_dedup` + índice + tabela `importacao` no P0; lote+adaptador na fase 2; T2-A carimbada SUPERADA) | `briefing.md:30` + veredito Sala:42 ✅ (a adaptação do "adaptador de entrada" para o texto único foi adjudicada pelo par Lex↔Vision) |
| Login local | R8 `SPEC-PROD.md:95` | `briefing.md:28` ✅ |
| R6 = ITEM ABERTO com as 2 opções | §5 `SPEC-PROD.md:177-203` (A e B com custo/benefício/risco + recomendação) | `briefing.md:57` (ITENS ABERTOS = só R6) ✅ |
| Sequência P0→P1→P2 (escopo COMPLETO) | §1.3-1.5 `SPEC-PROD.md:29-65` | `briefing.md:22` — todos os 7 escopos (lançamentos, categorias, orçamento, contas, cartão, fechamento, relatórios) presentes na §1.4 ✅ |

## 3. Vereditos da Sala de Confronto incorporados ✅

Sala lida integralmente (47 linhas). Todas as citações de linha conferem:
Sala:14-17 (Vision→Lex A1-A4) · Sala:18-20 (minhas defesas) · Sala:19 (síntese Stark) ·
Sala:21-24 (Spidey→Stark) · Sala:25-28 (Stark→Spidey) · Sala:29-41 (Thor⇄Strange) ·
Sala:42-44 (Lex→Vision) · Sala:45-46 (fechamentos).

- **Bases pago × comprometido:** `SPEC-PROD.md:71-82` (§2.1) bate com Sala:17 —
  disponível = caixa pago literal (alternativa "descontar" recusada), realizado =
  pago+pendente **da competência**, atrasados = base própria. R4 `:91` repete a base
  comprometida. ✅
- **Atrasado:** R1a `SPEC-PROD.md:87` copia o veredito Sala:17 quase literalmente
  ("R$ X atrasados desde YYYY-MM", alerta **global nunca por mês**, não desconta do
  disponível) ✅ — e Sala:21 confirmou que `porStatus.atrasadoDesde` fornece o número (`SPEC-TECH.md:618,622`).
- Demais vereditos: seam=arch:check (`:93`, Sala:14) · `/limites`=P1 (`:56,165`, Sala:15) ·
  lista sem filtro no P0 (`:53,111`, Sala:16) · 409+`code` (`:89`, Sala:26) ·
  regex `?m=` (`:112`, Sala:27) · `chave_dedup` server-only (`:232`, Sala:23) ·
  auth status/primeiro-acesso (`:45,95`, Sala:24) — todos conferidos linha a linha. ✅
- `SPEC-PROD.md:265` repassa Thor⇄Strange à SPEC-TECH — correto (infra, não regra de produto). ✅

## 4. Contradições internas e entre specs (arquivo:linha)

### MATERIAIS

**C1 — Cards de status do `/lancamentos`: três specs dizem três coisas.**
- `SPEC-PROD.md:260`: `porStatus` no P0 "**ratificado pelo assento de produto**: serve os
  cards de status E o alerta R1a".
- `SPEC-TECH.md:627`: "…**sem aval de produto, corte acordado: os 3 cards + `%` saem da tela
  de Lançamentos no P0** (fallback do veredito)".
- `SPEC-UI.md:390` (G2): trata como condição **aberta** ("se não resolver → 3 resumos + %
  saem do P0").
Sala:21 deixou o ponto em aberto ("se Lex recusar, cards saem"); a SPEC-PROD (03:56) é a
primeira a responder — ratificou. SPEC-TECH (04:21) e SPEC-UI (04:23) não absorveram.
**Além disso, a própria SPEC-PROD é internamente incompleta:** ratifica em `:260` mas
`§1.4` (`:43-61`) e a tabela §4 (`:162`) não agendam os 3 cards de status (nem o `%`).
*Correção: C1 da §6.*

**C2 — Tela de Configurações: PROD corta, UI entrega, PROD admite o trabalho.**
- `SPEC-PROD.md:222`: "Tela de Configurações — … **não entra no menu do MVP**" (corte definitivo).
- `SPEC-UI.md:38` (`Configuracoes.vue`), `:73` (rota **P1**), `:101` (item de menu **P1**),
  `:144` ("sessão, trocar senha") — entregue como P1.
- Contradição interna na própria PROD: `SPEC-PROD.md:243` (§7-5) lista "configurações" entre
  as telas novas que "entram no plano da SPEC-UI".
Escopo é decisão de produto (Lex); a SPEC-UI não pode manter a rota sem dele. *Correção: C2 da §6.*

### MENORES

**C3 — Fluxo de setup divergente em 2 detalhes.**
- Rota: `SPEC-PROD.md:160` lista `/login` **+ `/primeiro-acesso`** como rotas; `SPEC-UI.md:66,108,116`
  implementa primeiro-acesso como **modo de `/login`** (não existe rota `/primeiro-acesso`).
- Destino pós-login: `SPEC-PROD.md:131` → "**/visao-geral vazio** → criar 1ª conta";
  `SPEC-UI.md:108` → "redireciona a **/contas** ('crie a 1ª conta')".
Mesmo fluxo funcional; divergem nome de rota e destino inicial. *Correção: C3 da §6.*

**C4 — "Sem auditoria formal prevista" já não é verdade.**
`SPEC-PROD.md:245` (§7-7): acessibilidade "sem auditoria formal prevista — declaração de
intenção". `SPEC-UI.md:406` (critério de aceite 6): "**Auditoria A1–A10 (§6) passa com
axe/Lighthouse em todas as rotas P0**"; `SPEC-UI.md:299` (WCAG 2.2 AA como critério de
aceite). Falta certificação humana, mas auditoria automatizada **está** prevista. *Correção: C4 da §6.*

**C5 — R4 contradiz a própria definição de limite.**
`SPEC-PROD.md:91` (R4): "Limite por categoria **no mês corrente**" (leitura: instância
mensal) × `SPEC-PROD.md:142`: "limite é **permanente/vigente, não instância por mês**".
Fonte de `:142` conferida: `rodada2-lex.md:32` ("Definição de limite = permanente/vigente
(não instância por mês)"). A `SPEC-UI.md:142` usa a leitura correta ("limite vigente ×
realizado da competência"). O texto de R4 é que está errado. *Correção: C5 da §6.*

**C6 — Cards Entradas/Saídas/Margem livre sem base declarada (viola regra própria).**
`SPEC-PROD.md:73` (§2.1): "**Toda tela e toda regra declara de qual base nasce o número**".
`SPEC-PROD.md:171` lista os cards "Entradas, Saídas, Margem livre" **sem declarar base**
(fórmula de margem livre não aparece em lugar nenhum da spec — grep `margem` = só `:171`).
A SPEC-TECH já preencheu: `SPEC-TECH.md:612` — "entradas/saídas/margem = **comprometido
pago+pendente**". O protótipo soma tudo sem filtro de status (`Home.tsx:93,144` —
`money(totals.income - totals.expense)`), exatamente a mistura que `:82` proíbe; sem
declaração na PROD, o risco de repetir o defeito fica em aberto. *Correção: C6 da §6.*

## 5. Afirmações sem fonte / citações imprecisas

| # | Onde | Problema | Evidência |
|---|---|---|---|
| F1 | `SPEC-PROD.md:172` | "formatação `Intl.NumberFormat('pt-BR')`, zero `parseFloat` (**Sala:21**)" — Sala:21 trata de `porStatus`/`atrasadoDesde`, não de formatação. A parte de centavos está coberta; formatação/parseFloat vêm de `rodada2-spidey.md:66` e `rodada1-spidey.md:98` (defeito `Home.tsx:93,104` — conferido por `grep`). | corrigir a citação |
| F2 | `SPEC-PROD.md:286` | "cobertura total, **sem data única** (`briefing.md:47-49`)" — `briefing.md:47-49` = critérios de aceite (consistência, decisões remetem, stack 100%); "sem data única" vem do retorno do presidente, já bem citado em `:31` (`rodada2-lex.md` §1-6). | trocar a citação |
| F3 | `SPEC-PROD.md:25` e `:223` | "(… o piso mínimo, **ver §7**)" — §7 (LACUNAS, `:237-245`) não tem item de testes/piso mínimo: referência pendurada. | remover "(§7)" ou criar a lacuna em §7 |

Fora isso, **nenhuma afirmação material sem fonte**: 10 fontes de mercado da §9 conferidas
(Evans 2003, Patton/Hussman 2014, Fowler YAGNI/AnemicDomainModel, Ries 2011, McConnell 2006,
OWASP Password Storage, RFC 9457, W3C Secure Contexts, 12-factor III/X) — todas reais e
aplicadas ao ponto citado. Citações de linha do protótipo conferidas por comando:
`Home.tsx:110` (data fixa "28/08/2026") ✅ · `:84` (`useState("Outros")`) ✅ · `:93` (soma
float) ✅ · `:98-101` (toggle pagar/desfazer) ✅ · `:121` (`toast("Preferências em breve")` —
confirmado por `grep -o "toast…"` na linha) ✅ · `:132` (metas em breve) ✅ ·
`:144` (`money(7850)` + "Margem livre value={money(totals.income - totals.expense)}") ✅ ·
`shared/const.ts:2` (`ONE_YEAR_MS` de 1 ano) ✅ · `:163` (AccountsPage) ✅.
Citações de rodada conferidas: `rodada1-lex.md:6,23,47,50,80,84,86,88` ✅ ·
`rodada2-lex.md:11,31,32,39-40` (TLS/risco aceito, limite vigente, ressalva "4 números") ✅ ·
`rodada2-spidey.md:69` (WCAG 2.4.3/3.2 no "sem scroll infinito" — confirma `:172`) ✅ ·
`rodada3-lex.md:53` (ACEITO sem salto) ✅.

## 6. CORRECOES OBJETIVAS (condição do APROVADO)

1. **C1** — Acrescentar em §1.4 e §4 que os **3 cards de status + `%` (porStatus) são P0**
   (ratificação já existe em `SPEC-PROD.md:260`), **e** pedir a Stark/Spidey alinharem
   `SPEC-TECH.md:627` ("sem aval de produto… saem") e `SPEC-UI.md:390` (G2 → resolvido).
   Uma linha na PROD, uma frase na TECH, um "G2 resolvido" na UI.
2. **C2** — Decidir Configurações: se corte mantido → SPEC-UI remove rota/menu P1
   (`SPEC-UI.md:38,73,101,144`) e PROD remove "configurações" de `SPEC-PROD.md:243`;
   se revisto → PROD remove a linha `:222` dos cortes definitivos. Não pode ficar nos dois.
3. **C5** — Reescrever o início de R4 (`SPEC-PROD.md:91`): "limite por categoria
   (**vigente/permanente**) × realizado **da competência**" (alinhar a `:142` e `rodada2-lex.md:32`).
4. **C6** — Declarar em §2.1/§2.2 a base de **Entradas, Saídas e Margem livre** (proposta:
   comprometido, conforme `SPEC-TECH.md:612`, ou a que o produto preferir — mas declarada,
   sob a regra `SPEC-PROD.md:73`).
5. **C4** — Corrigir `SPEC-PROD.md:245`: auditoria automatizada (axe/Lighthouse) **é**
   critério de aceite da SPEC-UI (`SPEC-UI.md:406`); o que não existe é certificação/auditoria humana.
6. **C3** — Alinhar o setup: ou `SPEC-PROD.md:160` vira "`/login` (modo primeiro-acesso)",
   ou SPEC-UI cria a rota; e fixar o destino pós-primeiro-acesso (`/visao-geral` ou `/contas`
   — `SPEC-PROD.md:131` × `SPEC-UI.md:108`).
7. **F1-F3** — Trocar as 3 citações (tabela da §5).
8. **Monitorar INC-7** (não é defeito da PROD): o seed do modo 3 da SPEC-TECH não pode
   pré-criar a 1ª conta fora do fluxo de `SPEC-PROD.md:131` — pendência já registrada em
   `SPEC-TECH.md:55` (§0.2 INC-7, donos Strange/Thor/Lex).

## 7. Verificações que FECHARAM sem achado

- Citações de `briefing.md` (14,15-16,17,18,22,24,25,26,28,29,30,31,32,47,48) — todas conferem.
- Todas as 15 referências de linha da nota Sala — conferem (Sala lida integralmente).
- R6 fechada como único item aberto: bate com `briefing.md:57` e com ADR-08 da SPEC-TECH.
- `/relatorios/resumo` P0 × rota `/relatorios` P1 — coerente com SPEC-TECH §8 e SPEC-UI §2.1
  (endpoint ≠ rota).
- `?m=`: PROD §2.4 × `SPEC-TECH.md:545,547` × `SPEC-UI.md:284-286` — as três dizem a mesma
  coisa (lista P0 sem filtro; pacote filtro+salto+seletor no P1; front envia `m` só onde filtra).
- TLS, cookie, `chave_dedup`, RFC 9457 `code`, `pageSize=100`, `usuario_id NOT NULL`,
  transferência (enum P0 / UI P1) — 100% coerentes com SPEC-TECH e SPEC-UI (cotejado por grep).
- Nenhuma recomendação fora da stack obrigatória (8/8 diretrizes, §1 acima).
