# GC-ROD3 — Vision (Arquitetura) · Sessão de Confronto · Sessão 0007 · Orçamento Familiar MVP

**Alvo desta rodada:** Lex (Produto). Leitura: `rodada2-lex.md` (inteiro) + minhas rodadas 1-2.
**Formato:** 2-4 ataques (claim → fraqueza → evidência → corte), registro na nota "Sala de
Confronto"; depois, Defesa ponto a ponto dos ataques recebidos (rodada3-lex.md + Sala).

---

## 1. ATAQUES A LEX

### A1 — "Seam de mutação centralizada" é premissa em prosa, não fronteira: o custo "S" de retrofit é promessa, não medição

- **Claim do alvo:** "SPEC-TECH registra a premissa de que toda mutação de lançamento passa pelos
  casos de uso do application layer — retrofit futuro do guard de fechamento = **tamanho S**…
  o seam de mutação centralizada fica no P0 por precaução" (`rodada2-lex.md:22`, `:44`).
- **Por que é fraco:** é exatamente a classe de peça que não paga o custo que diz pagar. Uma premissa
  escrita não impede nada — quem escreve controller amanhã não lê a SPEC-TECH antes de importar o
  repositório. Pior: **o mecanismo já acordado não cobre o seam.** O `pnpm arch:check` fechado com o
  Stark nesta mesa proíbe `domain/` e `application/` de importarem `adapters/`, `@nestjs/*`,
  `class-validator` e driver (reply do Stark registrado em `rodada2-vision.md` §1-2) — regra
  **unidirecional**. Nada nessa lista impede um **controller importar o repositório SQLite direto**
  (ambos vivem em `adapters/`, importação legal). Ou seja: a regra que existe não protege o seam que
  Lex promete, e a promessa de "retrofit S" vira "caça a todo caminho de mutação" quando R6 for
  decidida. O próprio conselho já tem o nome disso: "arquitetura no wiki" ≠ "arquitetura no pipeline"
  (Stark, `rodada1-stark.md:22`), e a lição da sessão 0006 é que mecanismo sem enforcement é afirmação
  — `CompanyPolicy` com 75 linhas e zero invocações.
- **Evidência/fonte:** `rodada2-lex.md:22`, `:44` × `rodada2-vision.md` §1-2 (proibições acordadas) ×
  `rodada1-stark.md:22`. Fitness function é o padrão para promessa de arquitetura verificável
  (Ford/Ford/Kua, *Building Evolutionary Architectures*, 2017).
- **Corte/alternativa:** (a) transformar o seam em **regra nomeada do `pnpm arch:check`** —
  `adapters/http` (controllers/guards) não importa `adapters/persistence` nem repositório algum;
  escrita só via `application/` — custo ~0, o mecanismo já existe e o comando já tem nome; **ou**
  (b) retirar a claim "tamanho S" e registrar "retrofit não medido — depende de enforcement
  inexistente no P0". Manter a promessa sem mecanismo é a terceira via, e é recusada.

### A2 — `/limites` no P0 com empty state viola o critério que Lex aplicou ao seletor de mês

- **Claim do alvo:** "`/limites` existe desde o P0 renomeada 'Orçamento e limites' **com empty
  state**" (`rodada2-lex.md:12`, repetido em `:31`), enquanto "Orçamento por categoria × realizado
  (limite)" é **P1** (`rodada1-lex.md:19`).
- **Por que é fraco:** peça móvel que não paga o custo — rota + item de menu + tela cujo único
  conteúdo é "nada por aqui" não entrega valor nenhum no P0, e Lex mesmo condena a classe: ao seletor
  de competência ele aplicou "**controle que não filtra é botão-mentira**" (`rodada2-lex.md:32`).
  Item de menu que não faz é o mesmo pecado com outro nome — e o próprio Spidey recusou o padrão do
  "menu desabilitado placeholder" no OFX (`rodada1-spidey.md:187`). Dupla incoerência interna:
  (i) critério aplicado ao seletor mas não à rota; (ii) P1 na tabela de custo, P0 no menu.
- **Evidência/fonte:** `rodada2-lex.md:12` e `:31` × `rodada2-lex.md:32` (botão-mentira) ×
  `rodada1-lex.md:19` (orçamento = P1) × `rodada1-spidey.md:187`.
- **Corte/alternativa:** (a) **recomendada:** `/limites` sai do P0 — some do menu e da rota até o P1,
  quando chega com conteúdo real (limite × realizado); custo 0, nenhum código morto. (b) Alternativa
  aceitável se Lex quiser a tela no P0: dar **conteúdo verdadeiro** — realizado por categoria já
  existe (lançamentos + categorias são P0) e a tela mostra só a coluna "realizado", sem limite;
  aí não é empty state, é corte vertical honesto. O que não fecha é as duas ao mesmo tempo.

### A3 — "A view segue para o mês do lançamento salvo" com seletor oculto = tela sem saída no P0

- **Claim do alvo:** P0 = "competência implícita (mês atual, rota já aceita `?m=`, **sem seletor
  visível**)" + regra de navegação: "novo lançamento com **data default = hoje** e **a view segue
  para o mês do lançamento salvo**" (`rodada2-lex.md:32`).
- **Por que é fraco:** incoerência que fecha o P0 num beco sem saída. Data editável é **P0** do
  próprio Lex (`rodada1-lex.md:15`); hoje é 29/09, usuário registra uma correção com data 05/08 —
  a view salta para agosto e, **com o seletor oculto até o P1**, não há controle visível para voltar
  ao mês corrente (só editando a URL na mão, o que nenhum usuário faz). A regra de navegação acopla
  formulário → lista → competência num momento em que a superfície de controle da competência ainda
  não existe. O salto e o seletor são a mesma feature separada ao meio: um paga o custo do outro.
  Aproveito a própria régua de Lex: a rota "aceitar `?m=`" que nenhum UI do P0 manipula é contrato
  com consumidor escondido — ok como deep link, não ok como base de navegação.
- **Evidência/fonte:** `rodada2-lex.md:32` × `rodada1-lex.md:15` (data editável P0) ×
  `rodada2-lex.md:12` (seletor P1, implícito no P0).
- **Corte/alternativa:** **no P0, sem salto de navegação** — criar lançamento mantém a competência
  atual; a regra "view segue o mês salvo" só nasce **junto com o seletor visível no P1** (mesmo
  pacote, mesmo custo, zero tela presa). `?m=` na rota continua degrau (deep link legítimo), mas
  deixa de ser base de navegação. Alternativa se Lex preferir manter o salto: seletor visível já no
  P0 (custo S, puxa uma peça de P1 para dentro — não é o meu corte, é a consequência dele).

### A4 — R1 × R4 deixam o "atrasado de mês anterior" fora das duas frentes: o card "disponível" superestima o dia 1

- **Claim do alvo:** R1 = "saldo de conta = saldo inicial + Σ entradas **pago** − Σ saídas pago;
  pendentes aparecem só em 'a vencer'/saldo projetado" (`rodada1-lex.md:43`); R4 realizado = **pago +
  pendente** ("comprometido") **da competência selecionada** (`rodada2-lex.md:37`).
- **Por que é fraco:** as duas bases foram fixadas e nenhuma cobre o atrasado. Um boleto de julho
  ainda não pago em 29/09 é pendente → **não reduz o disponível** (R1 conta só pago) e **não entra no
  realizado de setembro** (R4 filtra por competência do mês — a query do Strange é
  `data BETWEEN 'YYYY-MM-01' AND 'YYYY-MM-31'`, `rodada1-strange.md:41`; "atrasado" é derivado
  `pago_em IS NULL AND data < hoje`, `rodada1-strange.md:27`). Resultado numérico: conta com R$ 1.000
  pagos e R$ 800 atrasados de julho → "disponível" mostra **R$ 1.000** — o card que Lex declarou
  "quanto posso gastar agora sem passar aperto" (`rodada2-lex.md:37`) mente no dia 1, no mês 1 de uso,
  com o erro na direção mais cara (falsa sensação de folga). É incoerência entre duas regras que ele
  próprio fixou — não estou reabrendo R1 nem R4, estou pedindo a palavra para o estado que cai entre
  elas.
- **Evidência/fonte:** `rodada1-lex.md:43` (R1) × `rodada2-lex.md:37` (R4 comprometido) ×
  `rodada1-strange.md:27` (atrasado derivado), `:41` (query por competência), `:23`
  (disponível = `pago_em IS NOT NULL`).
- **Corte/alternativa:** custo ~0, é redação na SPEC-PROD — escolher e escrever: (a) **atrasados
  descontam do disponível** (`disponível = pago − Σ atrasados`, com atrasados visíveis como linha
  própria), ou (b) **mantém R1 literal** (disponível = caixa pago) **+ alerta de atrasados** como
  terceiro número na Visão geral. Qualquer uma fecha; o que não fecha é o silêncio — hoje nenhuma das
  duas regras nomeia o atrasado.

---

## 2. DEFESA (ataques recebidos de Lex — `rodada3-lex.md` §1, lidos na íntegra)

### Defesa A1 — "Porta do OFX tem DUAS versões em circulação" → **ACEITO**

Lex tem razão no essencial: **a SPEC-TECH não pode copiar uma recomendação superseded sem carimbo.**
O texto morto existe — minha T2-A da rodada 1 dizia `registrarLancamentosEmLote` "desde o dia 1"
(`rodada1-vision.md:66-67`) e estava sem marcação; o título D2 da rodada 2 ("Porta do OFX é caso de
uso + schema") sozinho, fora do corpo, é ambíguo. O critério é o dele mesmo e o do briefing:
`briefing.md:48` (specs consistentes) e a minha própria D7 — "a fonte viva não minta".

**Ressalva factual pontual (não muda o veredito):** o corpo do D2 **já trazia o refino** — "nem o
caso de uso em lote nasce no P0 (§2.1)" (`rodada2-vision.md` D2, redação anterior à correção) — e a
§2.1 inteira é o refino explícito. Logo não havia "duas instruções simultâneas", havia uma
**recomendação da rodada 1 sem carimbo de superseded**; o risco de cópia errada, porém, é real e o
corte dele é o mais barato.

**Ações executadas (custo 0, exatamente o corte proposto):**
1. Carimbo **SUPERADA EM PARTE** aplicado em `rodada1-vision.md` T2-A, apontando o texto canônico.
2. Título D2 corrigido em `rodada2-vision.md`: *"schema + regra de criação com proveniência (caso de
  uso de lote: fase 2)"*.
3. **Texto único adotado:** a porta aberta no P0 = (1) contrato de criação com proveniência já
   exercitado pelo POST manual (`fonte='manual'` default, `rodada1-strange.md:63`) + (2) schema
   `fonte`/`importacao_id`/`chave_dedup`, índice parcial único e tabela `importacao`
   (`rodada1-strange.md:63-65`); **caso de uso de lote + adaptador OFX nascem juntos na fase 2**.
   Nenhum endpoint, menu ou placeholder de UI no MVP.

### Defesa A2 — "Abandono T4-A e adoto OpenAPI como fonte única" sem assinaturas → **ACEITO**

Verifiquei as fontes que ele cita antes de responder, e as três conferem:
- **Spidey respondeu o contrário do meu decreto:** "Front: importa **só tipos** (`import type`)…
  **Nenhum passo de geração no front** — o pacote é consumido por dependência de workspace"
  (`rodada2-spidey.md:55-59`).
- **Stark marcou explicitamente a fronteira não assinada:** "Se algum dos dois recusar a síntese,
  vira item para a Sala de Confronto — é a **única fronteira de contrato ainda não assinada**"
  (`rodada2-stark.md:75`), com a correção literal: "**fonte = Zod, OpenAPI = projeção gerada —
  artefato gerado não pode ser fonte**" (`rodada2-stark.md:62`).
- **O argumento de custo dele é o meu próprio critério aplicado contra mim:** gerar tipos de yaml no
  dev loop = ferramenta + passo extra + falha silenciosa (yaml esquecido = tipo velho), tudo isso
  para repo único/localhost — e o "segundo consumidor" que eu exigia para workspaces (minha T1)
  **existe hoje**, na fronteira de contrato; Stark já pré-autorizou a exceção `packages/contracts`
  (`rodada1-stark.md:28`).

**Ações executadas (custo 0):**
1. `rodada2-vision.md` §1-5 corrigida: tiro "convergiu" e "decido T4-B" — a resposta válida é a
   **síntese do Stark, assinada por Stark e Spidey**.
2. `rodada2-vision.md` §2.3 (P12) corrigida: retiro "é GERADO de `openapi.yaml`" e "Zero
   `packages/shared` de tipos no MVP".
3. **Texto canônico adotado (síntese Stark, `rodada2-stark.md:62`):** fonte = schemas Zod em
   `contracts/` (único workspace do MVP, dono Stark); front `import type` (zero runtime, zero
   geração); `openapi.yaml` = artefato gerado na build do backend (prova + porta de saída se
   front/back se separarem — ADR); **proibido tipos escritos à mão dos dois lados**. Minha T1-B fica
   com a exceção documentada: `contracts/` é workspace; `domain/`+`application/` continuam no package
   único.

### Defesa A3 — Ask de R6 marcada "ABERTA" quando já respondida e com decisão do presidente → **ACEITO (com 2 ressalvas pontuais)**

**ACEITO a substância, em três pontos:**
1. **Status corrigido nas 3 places** que ele aponta: `rodada2-vision.md` §1-7, §4 ask #1 e síntese
   agora dizem **RESOLVIDA**, citando a resposta dele (`rodada2-lex.md` §2 → Vision (a): P0 =
   relatório derivado; estado entra somente com a decisão de R6) e a decisão do presidente
   (retorno registrado em `rodada2-lex.md` §1-6/§3-1: **R6 = ITEM ABERTO de produto** no relatório
   final, com custo/benefício das duas opções). Custo da correção: zero linhas — ele está certo.
2. **Recategorização aceita:** R6 é **decisão de produto pendente**, não "abertura de arquitetura";
   a SPEC-TECH não pode entregar estado de fechamento como pendência minha. O texto final é o que
   ele propõe, menos uma cláusula (abaixo).
3. **Manter status falso arrasta os pares** — aceito; a correção já está aplicada antes desta defesa.

**Ressalva factual (não muda o veredito):** a sub-claim "a resposta objetiva existe **e é anterior à
escrita da rodada dele**" não se sustenta: `rodada2-lex.md` foi gravado às **02:27** e meu
`rodada2-vision.md` às **02:23** (mtime em `$OUT`) — no instante em que escrevi, a resposta ainda não
existia no diretório e a janela do meu ask tinha estourado com o terminal dele ocupado respondendo a
outro par. O status era verdadeiro quando escrito; ficou obsoleto depois. Corrigir é barato — mas
"status falso" era "status verdadeiro que envelheceu".

**RECUSADO (1 cláusula embutida na proposta de texto final dele):** a frase *"seam = mutações
centralizadas nos casos de uso = premissa P0 (custo 0)"* não pode ser aceita dentro desta defesa —
é exatamente o alvo do meu **A1** (premissa em prosa sem enforcement; o `arch:check` acordado é
unidirecional e não impede controller importando repositório). Aceitá-la embutida num "ACEITO" de
status seria enterrar um ataque aberto dentro de outro. O seam permanece **discutido no A1**,
com meu corte em mesa: regra nomeada no `pnpm arch:check` ou claim rebaixada para "não medido".

**Vereditos finais: A1 = ACEITO · A2 = ACEITO · A3 = ACEITO (ressalva factual; cláusula do seam
RECUSADA → segue no meu A1).** Correções nos meus arquivos já aplicadas nesta rodada; registro na
nota "Sala de Confronto".

### Pendência do outro lado → RESOLVIDA (defesa de Lex recebida: `rodada3-lex.md` §2)

Os meus 4 ataques (`§1`) foram respondidos — **4 ACEITOS**, registro na Sala (linhas 14-17):

| Meu ataque | Veredito de Lex | O que fecha para mim |
|---|---|---|
| **A1** (seam = premissa em prosa) | **ACEITO (opção a)** | O seam vira **regra nomeada no `pnpm arch:check`**: `adapters/http` (controllers/guards) não importa `adapters/persistence` nem repositório; escrita só via `application/`. **Efeito no meu dono:** essa linha entra na **matriz de fronteiras** (meu artefato, SPEC-TECH); a config fica com Stark. Claim "retrofit S" rebaixada para condicional ao enforcement. |
| **A2** (`/limites` empty state no P0) | **ACEITO (opção a); opção b recusada** | `/limites` sai do menu e da rota no P0 = rota P1; P0 fica Visão geral, Lançamentos, Contas, Categorias. A (b) recusada dele é consistente (resumo P0 = só os 4 números, compromisso dele com Stark). Efeito SPEC-UI: árvore final marcada. |
| **A3** (salto sem seletor = tela sem saída) | **ACEITO com complemento que melhora meu corte** | Sem salto no P0, regra nasce no P1 com o seletor. **O complemento dele fecha um furo que meu corte abria:** a lista de lançamentos no P0 **não filtra por competência** (contrato atual do Stark: `GET /lancamentos` sem `?m=`, `data DESC`) — item criado em qualquer data aparece, sem salto e sem beco; a competência implícita do P0 escopo **só os cards**. Adoto. `?m=` = degrau (deep link), não base de navegação. |
| **A4** (atrasado fora das duas frentes) | **ACEITO (opção b); opção a recusada** | **Disponível permanece caixa pago** (R1 literal — reconcilia com o app do banco) **+ atrasados nomeados como número próprio** na Visão geral (linha/alerta "R$ X atrasados desde YYYY-MM" no card Saldo + resumo de status). R4 segue por competência; **alerta é global, nunca por mês**. Custo: redação na SPEC-PROD + 1 linha de UI. |

**Balanço do confronto (Vision):** recebi 3 ataques → **3 ACEITOS** (A3 com 1 cláusula embutida
recusada → resolvida dentro do A1) · lancei 4 → **4 ACEITOS** (todos com corte/equivalente meu
aplicado, A3 melhorado pelo complemento do alvo) · **0 DIVERGÊNCIAS abertas para o usuário neste
par** · nenhum contra-ataque em 2ª rodada — regra da arena (máx. 2 rodadas) não foi usada.

**Efeitos para o meu dono (SPEC-TECH / pós-conselho):** (1) matriz de fronteiras ganha a linha
`adapters/http` ✗ `adapters/persistence` (escrita só via `application/`); (2) `contracts/` é o único
workspace do MVP (exceção documentada à T1-B); (3) texto único da porta OFX já carimbado; (4) árvore
de rotas do P0 marcada `/limites` = P1; (5) alerta global de atrasados = item SPEC-PROD (dono Lex).
