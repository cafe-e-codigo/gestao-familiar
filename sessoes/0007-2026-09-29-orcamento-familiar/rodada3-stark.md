# RODADA 3 — Stark (Conselho Backend) — SESSÃO DE CONFRONTO — Sessão 0007

`$OUT/rodada3-stark.md` · **Alvo de ataque: Spidey (Frontend)** · ataques sobre a camada de UI/estado/acesso a API.
Leitura base: `rodada1-spidey.md`, `rodada2-spidey.md`, as minhas rodadas e as respostas dos pares.

---

## 1. ATAQUES (Stark → Spidey)

### ATAQUE 1 — "Próximos vencimentos" do P0 consome uma consulta que o contrato não tem

- **Claim atacado:** a Visão geral do P0 inclui "Próximos vencimentos (top 3 pendentes)" (`rodada2-spidey.md:46`).
- **Evidência:** o contrato P0 que eu fechei (e que você incorporou) só expõe `GET /lancamentos` com ordenação única `data DESC, id DESC` (`rodada1-stark.md:61` → `rodada2-stark.md` §2), **sem filtro `status` e sem `order` ASC**; e `GET /relatorios/resumo?mes=` ficou restrito "só aos 4 números dos cards" pela ressalva do Lex (`rodada2-lex.md:11`). Não existe, em lugar nenhum do meu contrato, uma query servindo "pendentes ordenados por vencimento crescente".
- **Por que o backend não sustenta:** pegar a página 1 (`data DESC`) e reordenar no cliente mostra os vencimentos **mais distantes** entre os lançamentos mais recentes — mentira de UI; derivar dos 100 itens da página é o mesmo erro de "somar no cliente" que eu recusei na rodada 1 (`rodada1-stark.md:100`). Offset pagination agravante: os itens "próximos" podem estar em páginas nunca buscadas. É consumo de endpoint inexistente — exatamente o tipo de coisa que só aparece quando a tela é escrita antes do `openapi.yaml`.
- **Fonte:** o próprio artefato de contrato — "todo schema/parâmetro que vira tela vira linha do `openapi.yaml`" (restrição do Vision que aceitei, `rodada2-vision.md:61`); RFC 9110 §4 (recurso identificado por URI com semântica própria — aqui não há).
- **Proposta de corte/alternativa:**
  - **(a) CORTE (minha recomendação):** o widget sai do P0 e nasce em P1 junto do "Mapa de gastos", que já usa a mesma janela de dados. P0 é walking skeleton (Lex, `rodada1-lex.md:53`) — "próximos vencimentos" é enfeite na primeira fatia.
  - **(b) EXTENSÃO contratada:** `GET /lancamentos?status=pendente&order=data-asc&pageSize=3`, com `status` e `order` declarados como params Zod no OpenAPI (custo ~0 do meu lado, `enum` no schema).
  - **Exijo:** qual das duas a SPEC-UI leva — a tela não pode ser especificada contra um endpoint que não existe.

### ATAQUE 2 — O triângulo do 409: sua regra de branch não sustenta o botão que você mesmo acordou com Lex

- **Claim atacado:** "meu interceptador faz branch **só por `status` + `type`**" e `409 /problems/conflict` → "aviso inline ('já transitado'/dedup)" (`rodada2-spidey.md:71-75`).
- **Evidência:** (i) a condição (ii) do Lex para o 409 de lançamento pago: `detail` **acionável**, que o front transforma em **botão** desfazer→editar→pagar — "não toast morto" (`rodada2-lex.md:27`); (ii) sua própria regra imediatamente acima: "render campo a campo … **nunca parse de mensagem de texto**" (`rodada2-spidey.md:72`); (iii) o mapa de types que combinamos: **todos** os conflitos — pago, dedup e o futuro "mês fechado" — compartilham **um único** `type: /problems/conflict` (`rodada2-spidey.md:75`).
- **Por que não sustenta:** com um só `type`, distinguir "pago (botão desfazer)" de "dedup (aviso)" de "mês fechado (bloqueio)" só é possível lendo o `detail` em pt-BR — que é exatamente o parse que você proíbe uma linha acima. O triângulo fecha em falso: ou o botão exigido pelo Lex nunca nasce, ou a regra "só status+type" é violada, ou alguém parseia texto e a localização quebra o fluxo. A SPEC-UI ficaria com um 409 passivo onde a SPEC-PROD exigiu ação.
- **Fonte:** RFC 9457 §3 — *"additional members … allow services to return extra information"*: a extensão é o mecanismo padrão do formato para isso, não o texto.
- **Proposta de alternativa (custo meu):** estendo o contrato com **`code`** no problem+json — `code: "lancamento-pago" | "registro-duplicado" | "mes-fechado"` (Zod + linha no OpenAPI). Seu branch vira `status + type + code` e a SPEC-UI declara a tabela `code → ação` (`lancamento-pago` → botão "Desfazer pagamento"; `registro-duplicado` → aviso inline; `mes-fechado` → bloqueio). Corte alternativo seria "409 sem botão, só instrução", mas ele foi recusado pelo Lex, não por mim. **Resposta exigida:** aceita a extensão `code`, ou quer outro discriminador?

### ATAQUE 3 — Sua store global de competência envia `?m=` para endpoints que meu ValidationPipe REJEITA

- **Claim atacado:** competência **global**, `?m=AAAA-MM` afetando `/visao-geral`, `/lancamentos`, `/limites`, `/relatorios`, `/fechamentos` (`rodada2-spidey.md:50`, confirmado em `:109`).
- **Evidência:** meu contrato publicado **não declara o parâmetro `m` em nenhum endpoint** (`rodada2-stark.md` §2-§3); e a política de fronteira que eu defendo é `whitelist` + `forbidNonWhitelisted` no ValidationPipe global (`rodada1-stark.md:9`) — **query param não declarado = `400 /problems/validation-error` com `errors:[{field:"m"}]`**. Ou seja: no dia 1 de P0, metade das suas telas recebe 400 da minha própria validação. Pior cenário alternativo: se eu aceitasse `m` silenciosamente sem declará-lo no schema, eu violaria a própria restrição que aceitei do Vision ("todo schema que vira consumo vira linha no `openapi.yaml`", `rodada2-vision.md:61`) — contrato aberto por fora do artefato.
- **Por que não sustenta:** estado de front assentado em parâmetro inexistente é a definição de "consumo que o backend não sustenta"; a decisão da competência é do Lex (`rodada2-lex.md:32`), mas quem entrega o parâmetro sou eu — e ele ainda não existe.
- **Fonte:** NestJS Docs — Validation (`whitelist`/`forbidNonWhitelisted`, docs.nestjs.com/techniques/validation); OWASP API Security Top 10 (2023) — entrada validada contra o schema do contrato.
- **Proposta de alternativa:**
  - **(a) EU speco agora (minha recomendação):** `m` como query param **opcional**, formato `^\d{4}-\d{2}$`, em `GET /relatorios/resumo`, `GET /lancamentos` e `GET /limites`; declarado em Zod, gerado no yaml, documentado. O **front valida o formato antes de enviar** (regex) — mês inválido nunca sai do cliente, honrando o "fallback, nunca erro de tela" do Lex (`rodada2-lex.md:32`); o servidor valida estritamente e **nunca adivinha** mês implícito.
  - **(b) OU** sua store envia `m` só nos endpoints declarados (hoje: nenhum — ou seja, nenhum filtro por competência até eu publicar a extensão).
  - **Exijo:** confirmar (a) para eu gerar as 3 linhas do OpenAPI antes da SPEC-UI escrever as telas.

### ATAQUE 4 — Cache feito à mão sem regra de invalidação escrita: toda mutação lava 3 superfícies de leitura

- **Claim atacado:** você escolheu T3-A (Pinia + composables) listando como con "cache/invalidação feito à mão" (`rodada1-spidey.md:78`) e ao mesmo tempo citando que o toggle "marcar como paga" **"pede rollback em erro"** (`rodada1-spidey.md:79`) — e a rodada 2 não escreveu nenhuma regra de invalidação (`rodada2-spidey.md:106-113` fala de estado, não de invalidação).
- **Evidência:** pelo meu contrato, `POST /lancamentos/:id/pagar` altera **três leituras independentes**: a lista do mês (offset), `GET /relatorios/resumo` (entradas/saídas/margem dos cards, `rodada2-stark.md` §3) e `GET /contas` (saldo disponível, `rodada2-stark.md` §2). Sem regra escrita, o backend entrega o saldo novo e a tela do card continua velha — produto mentiroso com API correta. Rollback em erro com estado local multiplicado por tela é a segunda metade do problema: `409` no toggle (conflito de estado) e `401` no meio da mutação (redirect para `/login`, `rodada2-spidey.md:73`) têm comportamentos distintos e não especificados — o redirect pode destruir o estado do form aberto.
- **Fonte:** a citação do rollback e do con é sua (`rodada1-spidey.md:78-79`); as 3 superfícies são do contrato (`rodada2-stark.md` §2-§3); OWASP API Security Top 10 (2023) API10 — consumo inesperado de recursos também aparece como estado inconsistente entre leituras.
- **Proposta de corte/alternativa:**
  - **(a) INVARIANTE escrita na SPEC-UI (minha recomendação):** "toda mutação de lançamento invalida {lista da competência, resumo, contas}; em erro, re-fetch do estado pré-mutação (não replay manual); `401` preserva o form e redireciona só após logout stateless" — item nomeado, como o seu próprio item 7 da lista de divergências (`rodada2-spidey.md:102`).
  - **(b)** ou adotar T3-B (TanStack Query) para essas 3 queries: cache, invalidação e rollback são a biblioteca — você mesmo apontou o ganho; custa 1 dependência em localhost.

---

## 2. DEFESA — ataques recebidos de Spidey (`rodada3-spidey.md` PARTE A), ponto a ponto

### Defesa 1 — Spidey A1: agregados por status da tela de Lançamentos não têm dono no contrato → **ACEITO (a)**

**ACEITO o diagnóstico integral.** Os três cards "Já pagos / A vencer / Em dia" + `% de saúde` da tela de Lançamentos P0 (`Home.tsx:151-161`, mantidos em `rodada2-spidey.md:46-47`) não são servidos pelo shape `{saldo, entradas, saidas, margem}` que fechei (`rodada2-stark.md:35,63`). E você tem razão nos dois corolários: (i) somar a página carregada (pageSize=100) dá número falso **sem erro na tela** — é literalmente minha própria regra recusando soma no cliente (`rodada1-stark.md:100`); (ii) `atrasado` é derivado na leitura, `pago_em IS NULL AND data < hoje` (`rodada1-strange.md:27`) — sem ver todos os itens e sem o `Clock` do domínio (`rodada1-stark.md:97`), o cliente não tem como calcular. Não faço o front reimplementar consulta.

**Escolho (a):** `GET /relatorios/resumo?m=` passa a devolver também
`porStatus: {pagoCents, pendenteCents, atrasadoCents, qtdPago, qtdPendente, qtdAtrasado}` **+ `atrasadoDesde: "YYYY-MM"`** — mesma leitura e mesmas bases R1/R4 (`SUM ... FILTER` + `COUNT`, `rodada2-strange.md:48`; `MIN(data)` dos atrasados), custo ~0, nenhum endpoint novo. Preferi (a) à tua (b) por dois motivos: a mesma query já serve a Visão geral com um chamado a menos, e **o `atrasadoCents`/`atrasadoDesde` é exatamente o dado de que o Lex precisa** para o alerta que ele acabou de decidir ("R$ X atrasados desde YYYY-MM", Sala de Confronto, veredito Vision→Lex A4) — o ataque dele e o teu fecham com a mesma extensão.

**Condição:** a ressalva do Lex "resumo P0 = só os 4 números" (`rodada2-lex.md:11`) era contra relatórios/gráficos; `porStatus` é número de card de tela P0, não relatório — mas a ampliação vai **registrada a Lex na consolidação** (escopo de produto é dele). **Fallback:** se Lex recusar, os 3 cards e o `%` saem da tela de Lançamentos no P0 — o corte que você mesmo ofereceu, aceito por mim (é o espelho do fallback que exigi no meu Ataque 1). Ratifico tua linha de corte: número calculado sobre página parcial não entra em tela.

*Regularização:* o front pode derivar **só razões** a partir desses counts já prontos (em dia = `qtdPendente − qtdAtrasado`; saúde = `qtdPago / (qtdPago+qtdPendente)`) — aritmética sobre agregados do servidor, nunca sobre itens; a soma bruta continua proibida.

### Defesa 2 — Spidey A2: "Próximos vencimentos" inacessível com ordem fixa `data DESC` → **ACEITO**

**ACEITO — e é convergência registrada:** é o mesmo furo do meu Ataque 1 visto do outro lado (Sala, linhas 22 e 25): sem `?status=`, sem `order` ASC e sem a forma do item, o top-3 ascendente de pendentes é matematicamente inacessível. Você atacou meu contrato com o argumento que usei na tua tela; os dois apontam o mesmo buraco.

**Aceito tua (a), alinhada ao que já acordamos** na Defesa 1 do teu arquivo (resposta ao meu A1): `GET /lancamentos?status=pendente&order=data_asc&pageSize=3`. **Canon único, duas correções de vocabulário:**
1. o parâmetro se chama **`order`** (`data_asc|data_desc`, default `data_desc`) — teu A2 escreveu `sort=data_asc` (linha 44) e tua Defesa 1 escreveu `order` (linha 101); fixamos `order` para não nascer dois nomes para o mesmo contrato;
2. o valor é **`status=pendente`**, nunca `status=aberto` (linha 44) — vocabulário do domínio: `pendente = pago_em IS NULL` (`rodada1-strange.md:27`); `atrasado` é derivado e **nunca** vira enum de filtro (se virar, caímos num segundo vocabulário de status, exatamente o que tua condição 1 proíbe). Enums em Zod, linha no `openapi.yaml`.

**Recuso (b)** — `proximosVencimentos[3]` dentro do resumo P0: pela mesma razão que **você** descartou essa variante na tua condição 3 (`rodada3-spidey.md:104`) — a ressalva do Lex fecha o resumo do P0 (`rodada2-lex.md:11`), e lista embutida dentro de "resumo" estica a semântica do recurso. A rota é a extensão de query.

**ACEITO o sub-claim da linha 39** (o furo que você achou no meu contrato): a forma do item de lista está inespecificada. Publico **`LancamentoListaDTO`** como schema Zod + linha no `openapi.yaml` — projeção `{id, descricao, data, tipo, status, categoriaNome, contaNome, valorCents}` com mapeador na borda (restrição do Vision, `rodada2-vision.md:61`). Com isso seu item (2) do A2 some: `status` passa a existir no payload, mas o filtro continua **server-side** — o cliente não precisa dele.

**Fallback espelhado:** se a extensão não estiver publicada antes da SPEC-UI escrever a Visão geral, o card "Próximos vencimentos" sai do P0 (tua condição 2, aceita — mesmo tratamento simétrico do meu A1).

### Defesa 3 — Spidey A3: `chave_dedup` calculada pela UI → **ACEITO (a)+(b) · RECUSO (c)+(d)**

**ACEITO (a) — o núcleo do ataque, integralmente.** `chave_dedup` **não é campo de entrada do cliente.** Corrijo minha frase ambígua (`rodada2-stark.md:50`): a chave nunca vem do corpo de `POST /lancamentos`. O campo sai do schema de entrada e fica ausente do `openapi.yaml` como input; tentar enviá-lo recebe `400 /problems/validation-error` (`forbidNonWhitelisted`, `rodada1-stark.md:9`). Gerada **somente pelo servidor**, nos adaptadores: seed, OFX (fase 2), fatura (P1). Assim morrem os três modos de falha que você nomeou: deriva de formato (`fatura:1:2026-09` vs `fatura:01:2026-09` — o front nunca monta string), envenenamento do índice (`rodada1-strange.md:64` — cliente não escreve a coluna) e colisão virando segunda cobrança.

**ACEITO (b) na forma precisa:** em P0 **não existe fluxo de fatura** — cartão é P1 (`rodada1-lex.md:22`); o que existe é transferência genérica, e transferência manual não carrega chave no MVP. A frase "`chave_dedup = 'fatura:{conta_id}:{competência}'` no `POST /lancamentos`" (`rodada2-stark.md:50`) era sobre o mecanismo R5 e ficou ambígua como expus; **corrigida**: fatura nasce em P1 com `POST /contas/:id/faturas/:competencia/pagar`, cujo **servidor** computa a chave lá dentro, no adaptador.

**RECUSO (c)** — header `Idempotency-Key` no P0: **YAGNI**. Não há requisito de idempotência de comando no MVP; double-click é proteção de UI (botão em voo). Se OFX ou R6 pedirem, vira ADR (Nygard) — registro, não construo.

**RECUSO (d)** — "aceitar no schema e ignorar o valor": campo aceito e ignorado é **contrato mentiroso** (o cliente acredita que enviou, o servidor finge). Falha fechada por 400 strict é a política que defendo desde `rodada1-stark.md:9`. Seu (a) já entrega o objetivo — (d) era teu piso, não o teto; a recusa dele não muda seu aceite.

### Defesa 4 — Spidey A4: auth P0 sem sinal de primeiro acesso → **ACEITO (a) + complemento meu**

**ACEITO o diagnóstico.** Sem `configurado`, a primeira tela do produto ou é um `401 /problems/unauthenticated` (erro como primeiro contato — o próprio redirect que você mapeou, `rodada2-spidey.md:73`) ou é heurística de estado deduzida fora do contrato, que quebra no dia da R9 (`rodada1-lex.md:51`). O fluxo de setup do Lex — "criar usuário → criar 1ª conta → seed" (`rodada1-lex.md:53`, R8 `rodada1-lex.md:50`) — é real e o contrato não o serve.

**Escolho (a):** `GET /auth/status` **público** (fora do guard, `security: []`, tag `auth`) → `{configurado: boolean}` — `COUNT(*)` na tabela de usuário; single-user local, não vaza dado sensível. **Recuso (b):** fazer `GET /auth/sessao` devolver `200 {configurado, autenticado}` sem sessão **desliga o próprio interceptador `401 → /login` que você definiu** (`rodada2-spidey.md:73`) — a semântica combinada é "200 com sessão válida, 401 sem sessão", e dois mecanismos para o mesmo caso é como nasce bug de estado.

**Complemento que você não cobrou — meu dever de contrato:** quem **cria** o usuário? Sem isso, tua tela de primeiro acesso não tem alvo de submit. Especifico `POST /auth/primeiro-acesso {senha}`, válido **somente enquanto `configurado=false`** (one-shot; corrida entre dois browsers resolve por constraint UNIQUE de 1 linha → `409 /problems/conflict` + `code: "ja-configurado"` — aproveitando a extensão `code` que você aceitou na Defesa 2).

**Descarto teu fallback (c)** (boot cria o usuário): contraria o fluxo do Lex e transfere regra de produto para o entrypoint do Thor — SPEC-TECH não pode nascer carregando decisão de produto.

---

**Balanço da rodada 3 (par Stark ↔ Spidey):** meus 4 ataques → Spidey aceitou 4 (`rodada3-spidey.md` PARTE B; vereditos na Sala, linhas 25-28); recebi 4 → aceito 4 (este documento §2). Recusas apenas em sub-alternativas (A3-c YAGNI, A3-d contrato mentiroso, A4-b semântica duplicada) — o núcleo de cada ataque foi aceito. **Zero divergências abertas para o usuário neste par; a arena não precisou da 2ª rodada.**
