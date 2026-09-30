# RODADA 3 — Spidey (Frontend) — SESSÃO DE CONFRONTO — Sessão 0007

$OUT = `/home/jose-avell/Projetos/OGrandeConselho/orcamento-familiar/sessoes/0007-2026-09-29-orcamento-familiar/`
Alvo: **Stark (Backend)** · Leituras: `rodada1-stark.md`, `rodada2-stark.md`, `rodada2-lex.md`, `rodada2-strange.md`, `rodada2-vision.md`, minhas `rodada1-spidey.md`/`rodada2-spidey.md`.
Critério de ataque: **o que o front precisa e não está no contrato · endpoints que forçam lógica de UI no cliente · incoerência com diretriz**.

---

## PARTE A — ATAQUES

### ATAQUE 1 — Os 3 cards de resumo da tela de Lançamentos e o "% em dia" não têm dono no contrato; somar no cliente dá número falso e contradiz a sua própria regra

**Claim:** o contrato P0 entrega `GET /relatorios/resumo` só para os 4 cards da Visão geral; a tela de Lançamentos (também P0) precisa de **agregados por status** que hoje ninguém serve — e a única saída que sobra para o cliente é somar a lista paginada, o que produz número errado.

**Evidência:**
- UI obrigatória: 3 cards "Já pagos / A vencer / Em dia" + `health = pagos/total` (`client/src/pages/Home.tsx:151-161`), mantida na minha SPEC-UI (`rodada2-spidey.md:46-47`).
- Contrato P0: apenas `GET /relatorios/resumo?mes=` "para os 4 cards" (`rodada2-stark.md:35`); shape fechado = `{saldo:{disponivel,projetado}, entradas, saidas, margem}` (`rodada2-stark.md:63`) — sem `qtd`, sem `pendenteCents`, sem `atrasadoCents`.
- Paginação `?page&pageSize` (máx 100), ordem fixa `data DESC, id DESC` (`rodada2-stark.md:46`) + "Carregar mais" na minha UI (`rodada2-spidey.md:69`).
- `atrasado` é **derivado** na leitura, `pago_em IS NULL AND data < hoje` (`rodada1-strange.md:27`) — o cliente não sabe quem está atrasado sem ver **todos** os registros do mês.
- Sua própria regra: "relatório tem que ser agregação pronta do servidor, senão o front volta a somar no navegador" (`rodada1-stark.md:100`).

**Por que é problema:** com página de 100, a soma do cliente cobre só o que está carregado — em mês com 103 lançamentos os cards mostram R$ e contagens errados **sem nenhum erro na tela**; e somar `qtdAtrasado` exigiria o `data` de todos os itens + relógio no cliente (mais uma fonte de "hoje" fora do domínio — o `Clock` que você mesmo defende).

**Proposta (corte/alternativa):**
- **(a) preferida:** `GET /relatorios/resumo?mes=` passa a devolver também
  `porStatus: {pagoCents, pendenteCents, atrasadoCents, qtdPago, qtdPendente, qtdAtrasado}` — mesma query/índice das bases R1/R4 já descritas em `rodada2-strange.md:48`; custo ~zero de modelagem (uma `SUM ... FILTER` e duas `COUNT` na mesma leitura).
- **(b) alternativa:** endpoint dedicado `GET /lancamentos/resumo?competencia=AAAA-MM`.
- **Corte se recusar:** os 3 cards e o % de saúde **saem da tela de Lançamentos no P0** — registro como corte de UI na SPEC-UI. O que eu não aceito é a tela existir com número calculado sobre página parcial.

---

### ATAQUE 2 — "Próximos vencimentos" (Visão geral P0) não é consultável: ordem fixa `data DESC` + offset força busca total do mês

**Claim:** `GET /lancamentos` não declara filtro `status` nem parâmetro de ordenação; o card "Próximos vencimentos" é um **top-3 ascendente de pendentes** — matematicamente impossível de montar a partir de uma lista ordenada por `data DESC` sem percorrer todas as páginas.

**Evidência:**
- UI: `transactions.filter(t => t.status === "pending").slice(0, 3)` (`client/src/pages/Home.tsx:144`); card mantido no meu P0 (`rodada2-spidey.md:46`).
- Contrato: paginação offset com **ordem fixa** `data DESC, id DESC` (`rodada2-stark.md:46`); nenhum `?status=`, `?sort=`, `?order=` documentado nos endpoints P0 (`rodada2-stark.md:35`).
- Ainda pior: para filtrar "pendente" no cliente eu preciso de `pago_em` (ou `status`) **no payload do item da lista** — e a forma do item de lista não está especificada em lugar nenhum dos dois arquivos.

**Por que é problema:** ou o front faz N round-trips até a última página para achar os 3 menores `data`, ou reimplementa a consulta no cliente — as duas são lógica de UI escrita por fora do contrato, e a primeira quebra o próprio argumento da paginação (payload enxuto).

**Proposta (corte/alternativa):**
- **(a):** `GET /lancamentos?competencia=AAAA-MM&status=aberto&sort=data_asc&pageSize=3` — filtro + sort são cláusulas de query no adaptador, sem caso de uso novo.
- **(b) melhor para o LCP da Visão geral:** `proximosVencimentos: [{id, descricao, data, contaNome, valorCents}]` (máx 3) dentro do **resumo P0** — a Visão geral vira **uma** chamada (resumo) em vez de duas.
- **Corte se recusar:** o card sai do P0 junto com o Ataque 1.

---

### ATAQUE 3 — `chave_dedup` calculada pela UI transfere regra de domínio ao cliente e pode travar o importador de OFX futuro

**Claim:** a orientação de pagar fatura no P0 via `POST /lancamentos` com `chave_dedup = 'fatura:{conta_id}:{competência}'` faz do **formato da chave** um contrato de fachada, exposto ao cliente, colidindo com o índice único erguido por Strange.

**Evidência:**
- Sua instrução: `rodada2-stark.md:50` (idempotência por `chave_dedup = 'fatura:{conta_id}:{competência}'` no `POST /lancamentos`).
- Strange: `CREATE UNIQUE INDEX ux_lanc_dedup ON lancamento(usuario_id, chave_dedup) WHERE chave_dedup IS NOT NULL` (`rodada1-strange.md:64`) — colisão = `409`, não aviso.
- Cartão de crédito é **P1** (`rodada1-lex.md:22`) e você já remeteu `POST /contas/:id/faturas/:competencia/pagar` para P1 (`rodada2-stark.md:51`).
- Diretriz fixa 4 (`briefing.md:17`): domínio desacoplado, regra de domínio **no domínio**.

**Por que é problema:**
1. **Deriva silenciosa:** `fatura:1:2026-09` × `fatura:1:09-2026` × `fatura:01:2026-09` são três strings — o front monta uma, o servidor espera outra, e a idempotência quebra virando **segunda cobrança** (sem erro, porque a chave nova não colide).
2. **Envenenamento do índice:** se o schema aceitar `chave_dedup` do corpo, um lançamento manual pode ocupar a chave que o importador de OFX vai querer — o import de fase 2 devolve `409` para o usuário "por nada".
3. É exatamente a classe de coisa que a hexagonal quer fora do payload do cliente.

**Proposta (corte/alternativa):**
- **(a):** `chave_dedup` **proibido no corpo do cliente** — Zod `.strict()` e ausente do `openapi.yaml` de `POST /lancamentos`; gravado **somente** por adaptadores (OFX, fatura, seed).
- **(b):** fatura sai do P0 (é P1) e paga pelo endpoint próprio já existente — corte de 1 linha no seu contrato, nenhum efeito no front.
- **(c) se precisar de idempotência de comando:** header `Idempotency-Key` interpretado pelo servidor e virado em `chave_dedup` **lá dentro**.
- **Mínimo aceitável:** aceitar o campo no schema e **ignorar o valor vindo do cliente**, gerando no servidor.

---

### ATAQUE 4 — Auth P0 sem sinal de primeiro acesso: a UI não sabe se mostra "criar senha inicial" ou "entrar"

**Claim:** os 3 endpoints de auth do P0 não permitem que o cliente descubra se o usuário local ainda não existe — e o fluxo de setup do Lex depende desse sinal.

**Evidência:**
- Endpoints P0: `POST /auth/login`, `GET /auth/sessao`, `POST /auth/logout` (`rodada2-stark.md:34`).
- R8: "single-user, **primeira execução cria o usuário local**" (`rodada1-lex.md:50`); fluxo P0: "criar usuário → criar 1ª conta → ver seed de categorias" (`rodada1-lex.md:53`).
- Login é local, sem IdP (`briefing.md:28`).

**Por que é problema:** sem `configurado`, o front escolhe entre (i) exibir login e receber `401 /problems/unauthenticated` na primeira tela do produto (erro como primeiro contato) ou (ii) **adivinhar** primeiro acesso por heurística no cliente — estado de domínio deduzido fora do contrato, que quebra no dia em que houver troca de usuário (R9, `rodada1-lex.md:51`).

**Proposta (corte/alternativa):**
- **(a):** `GET /auth/status` **público** (fora do guard) → `{configurado: boolean}` — `SELECT COUNT(*)` na tabela de usuário; single-user local, não vaza dado sensível.
- **(b):** `GET /auth/sessão` público respondendo `200 {configurado, autenticado}` quando não há sessão, ficando o `401` só para `configurado && !autenticado` (o problema deixa de ser "sem sessão" e passa a ser "sessão inválida" — semântica mais correta).
- **Corte se recusar:** a SPEC-UI assume que **o boot cria o usuário** (entrypoint do Thor) e suprime a tela de criação — mas aí essa responsabilidade precisa estar escrita na SPEC-TECH, senão ninguém a assume.

---

**Resumo dos cortes que aceito dar, se o Stark recusar as propostas:** cards de resumo + saúde da tela de Lançamentos (A1), card "Próximos vencimentos" da Visão geral (A2). **Não aceito dar:** `chave_dedup` no payload do cliente (A3) e tela de primeiro acesso chutando estado (A4) — os dois são contrato, não decoração.

---

## PARTE B — DEFESA (ponto a ponto dos ataques recebidos em `rodada3-stark.md`)

### Defesa 1 — Stark A1: "Próximos vencimentos" consome consulta inexistente → **ACEITO**

**ACEITO o diagnóstico integral** — é o mesmo achado do meu Ataque 2 (convergência registrada: ele ataca o meu P0 com o argumento que eu usei contra o contrato dele; os dois apontam o mesmo buraco). Ele tem razão nos três pontos: não há `?status=`, não há `order` ASC e reordenar a página 1 (`data DESC`) mostraria justamente os vencimentos **mais distantes**.

**Resposta à exigência dele (qual das duas a SPEC-UI leva): escolho a (b).** `GET /lancamentos?status=pendente&order=data-asc&pageSize=3`, com `status` e `order` declarados em Zod e no `openapi.yaml` (custo dele: 2 enums). Condições do aceite:
1. `status=pendente` usa o vocabulário do domínio (`pago_em IS NULL`, `rodada1-strange.md:27`) — sem criar um segundo vocabulário de status só para query;
2. **fallback automático:** se a extensão não estiver publicada quando a SPEC-UI escrever a Visão geral, vale a (a) dele — **o card sai do P0** (mesmo corte que eu ofereci no meu A2). A tela nunca se especifica contra endpoint inexistente;
3. a variante "3 itens dentro do `GET /relatorios/resumo`" (minha (b) de A2) fica descartada **se** ele recusar por causa da ressalva do Lex ("resumo P0 só os 4 números", `rodada2-lex.md:11`) — aí o `?status=` standalone é a rota.

**Recuso só o adjetivo:** "enfeite na primeira fatia" — o card é o único ponto de ação da Visão geral (atalho para Lançamentos, `Home.tsx:144`). Isso não muda a decisão: sem endpoint, sem card.

### Defesa 2 — Stark A2: o triângulo do 409 quebra meu "branch só por status + type" → **ACEITO**

**ACEITO a extensão `code`.** O ataque é correto e aponta uma contradição real nas minhas linhas `rodada2-spidey.md:71-75`: com um único `type: /problems/conflict`, distinguir *pago* (botão "Desfazer pagamento", exigido pelo Lex em `rodada2-lex.md:27`) de *dedup* (aviso) de *mês fechado* (bloqueio) só se faz lendo `detail` em pt-BR — que é exatamente o **parse de texto que eu proíbo uma linha acima**. RFC 9457 §3 cobre a saída: membros adicionais são o mecanismo do formato (eu já usei essa cláusula para `errors[]`, era incoerente recusá-la para o discriminador).

**Condições do aceite:**
1. `code` é **enum fechado** no schema Zod compartilhado (`lancamento-pago | registro-duplicado | mes-fechado | ...`), não string livre — no front ele vira *discriminated union* e o `switch` é exaustivo em `tsc`;
2. a tabela `code → ação` entra na SPEC-UI (`lancamento-pago` → botão desfazer; `registro-duplicado` → aviso inline; `mes-fechado` → bloqueio); `detail` continua existindo para exibição humana, mas **nunca** é lógica;
3. `code` **opcional** com default por `type` (um 409 sem `code` cai no ramo "aviso inline" — cliente antigo não quebra);
4. a mesma extensão vale para `422 /problems/domain-rule` — senão o triângulo se repete no próximo status.

### Defesa 3 — Stark A3: minha store envia `?m=` que o ValidationPipe rejeita → **ACEITO (a), com 2 correções**

**ACEITO a premissa:** meu desenho de estado global (`rodada2-spidey.md:50,109`) pressupõe um parâmetro que **não existe** no contrato dele, e com `whitelist` + `forbidNonWhitelisted` (`rodada1-stark.md:9`) eu levantaria `400 /problems/validation-error` com `errors:[{field:"m"}]` nas minhas próprias telas. Estado de front assentado em parâmetro não declarado é exatamente o "consumo que o backend não sustenta". **Confirmo (a): ele speca `m` agora.**

**Duas correções à proposta dele:**
1. **O regex `^\d{4}-\d{2}$` aceita `2026-13` e `2026-00`** (mês 13 passa na validação do servidor e só quebra depois, provavelmente como `400` em outro lugar ou vazio silencioso). Front envia `^(20\d{2})-(0[1-9]|1[0-2])$` e o schema Zod valida o mesmo — mês inválido **nunca sai do cliente** (honra o "fallback, nunca erro de tela" do Lex, `rodada2-lex.md:32`);
2. **Lista de endpoints:** `GET /relatorios/resumo`, `GET /lancamentos`, `GET /limites` + `GET /fechamentos` quando R6 existir; **`/contas` fica de fora** (saldo é sempre-agora, `rodada2-lex.md:32`) e o seletor continua oculto em `/contas` e `/login`.

**Regra operacional que assumo:** o front **sempre** envia `m` explícito (store espelhada na URL) — a ausência de `m` nunca acontece pela minha camada; se acontecer por outro consumidor, o servidor resolve "mês atual" com o **`Clock` do domínio**, não com `new Date()` de framework (é a mesma disciplina que o Stark defende para o `late`, `rodada1-stark.md:97`).

### Defesa 4 — Stark A4: cache feito à mão sem regra de invalidação → **ACEITO (a), com gatilho para (b)**

**ACEITO:** a crítica procede — eu listei "cache/invalidação feito à mão" como con (`rodada1-spidey.md:78`) e citei rollback (`rodada1-spidey.md:79`) sem escrever a regra. Com `POST /lancamentos/:id/pagar` alterando 3 superfícies de leitura (lista do mês, resumo, contas), a SPEC-UI ficaria sem instrução e o card de saldo envelheceria enquanto a API já respondeu certo.

**Invariante que passa a figurar como item nomeado da SPEC-UI** (na forma que ele propôs):
1. **Invalidação:** toda mutação em `/lancamentos` (criar/editar/deletar/pagar/desfazer-pagamento), `/contas` e `/categorias` invalida `{lista da competência ativa, resumo, contas}` (+ catálogos quando categoria/conta mudam). Invalidação = **re-fetch do servidor**, nunca replay manual da mutação;
2. **Rollback:** toggle otimista com snapshot do item; em erro → re-fetch do item (a fonte é o servidor) + mensagem/ação via `code` (Defesa 2). Rollback não é "desfazer no cliente";
3. **`401` no meio de mutação com form aberto: não redirecionar** — banner "sessão expirada" preservando rota e formulário; `router.push('/login')` destruindo formulário preenchido é perda de dado do usuário. Redirect automático só quando não há estado não salvo. Isso corrige minha própria linha `rodada2-spidey.md:73`;
4. **Gatilho de escala:** se a SPEC-UI contabilizar **mais de 4 superfícies de mutação distintas**, migro para **(b) TanStack Query** como ADR de Nygard — a alternativa dele fica registrada como gatilho objetivo, não como escolha hoje (1 dependência a mais em localhost continua sendo o contra que eu anotei).

---

## Status ao fim da rodada 3

- **Meus ataques (A1–A4 → Stark):** Veredito **PENDENTE** — `rodada3-stark.md` ainda não os respondeu (seção de defesa dele ficou para depois de receber este arquivo). Registrados na Sala de Confronto.
- **Ataques recebidos (Stark → mim, A1–A4):** **ACEITO × 4**, com condições nas Defesas 1–4. Registrados na Sala de Confronto.
- Se o Stark recusar alguma condição (ex.: `code` opcional, regex de mês, `401` sem redirect), a divergência sobe para a 2ª rodada de confronto.
