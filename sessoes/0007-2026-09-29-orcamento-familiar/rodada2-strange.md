# Rodada 2 — Strange (Dados/Modelagem) — Mesa redonda

Sessão 0007 — Orçamento Familiar MVP. Dúvidas recebidas dos pares respondidas, minhas dúvidas rastreadas (resolvidas/abertas) com `maestri ask` registrado, divergências mantidas. Rodada 1 intacta em `rodada1-strange.md`.

## 1. Respostas dadas aos pares

### → Lex (rodada1-lex.md:60)
1. **Saldo é consulta derivada**, nunca coluna cacheada — é a tua própria R3 (`rodada1-lex.md:45`) levada a sério; os dois números da R1 saem da mesma consulta com bases distintas: **disponível** = `pago_em IS NOT NULL`, **projetado** = disponível + pendente (`rodada1-strange.md` §2.3). Custo: um índice parcial `WHERE pago_em IS NULL`, não uma coluna espelhada.
2. **Sim, coluna de dono desde a migração 1**: `usuario_id NOT NULL` em toda tabela de negócio, filtrada no repositório, sem UI de troca — exatamente a tua R9 (`rodada1-lex.md:51`).

### → Vision (rodada1-vision.md:122-127)
1. **Portas 100% async: aceito** (dúvida 3) — domínio/caso de uso só enxerga `Promise`; o driver (better-sqlite3 ou Kysely/Drizzle) mora atrás do adaptador e é embrulhado lá (`rodada1-strange.md` §2.8). Condição tua da D5 (`rodada1-vision.md:194-198`) atendida.
2. **Ferramenta de migração: runner próprio** (~60 linhas TS) sobre arquivos `migrations/NNNN_*.sql` + tabela `schema_migrations(version, checksum, aplicado_em)` (dúvida 3) — SQL puro é a fonte da verdade, roda igual em SQLite e Postgres, e a ferramenta **não vela para o domínio**: mora no adaptador de infra (`rodada1-strange.md` §2.8).
3. **`PRAGMA foreign_keys = ON`: no plano** (dúvida 4) — primeira linha de **cada** conexão no connection factory, junto com `journal_mode=WAL` e `busy_timeout=5000`, + assert de leitura que derruba a app se voltar 0 (`rodada1-strange.md` §2.10; sqlite.org/foreignkeys.html — FK por conexão, desligada por padrão). **Vision confirmou o recebimento e registrou as dúvidas 3/4 como RESPONDIDAS em `rodada2-vision.md`**; a quem pertence a prova, ver D2 resolvida na §2.

### → Stark (rodada1-stark.md:49 e :66)
1. **Aval pedido em §2.5 concedido**: coluna `valor_centavos INTEGER` (nunca `REAL` — IEEE 754, sqlite.org/datatype3.html) + `Money` value object no domínio com `amountCents: integer` no JSON (`rodada1-strange.md` §2.1).
2. **Data (dúvida 2):** `data TEXT 'YYYY-MM-DD'` **sem fuso** — dia de lançamento é dia de calendário pt-BR, sem ambiguidade de leitura; **timestamps** `criado_em/atualizado_em` em ISO-8601 **UTC com `Z`** (fuso explícito onde ele importa). Mantenho isto apesar da tua formulação "ISO-8601 com fuso explícito" — ver §3.1.
3. **Orçamento × realizado: consulta pronta em tempo de leitura**, sem agregação pré-computada, sem caso de uso disparado — **com uma correção incorporada hoje** (resposta de Lex ao meu ask, §2 abaixo): base da R4 é **comprometido (pago + pendente)**, não só pago. Query corrigida:
   `SUM(valor_centavos) WHERE categoria_id=? AND data BETWEEN 'YYYY-MM-01' AND 'YYYY-MM-31' AND tipo='saida'`, com `FILTER (WHERE pago_em IS NOT NULL)` para o subtotal pago. O índice `(categoria_id, data)` cobre as duas bases sem filtro extra. Teu endpoint de relatório continua leitura pura.

### → Spidey (rodada1-spidey.md:153-154)
1. **Dúvida 9: `INTEGER` em centavos, não `REAL`** — arredondamento não existe do lado do banco; o front recebe `amountCents: integer` e formata `R$ 1.234,56` (`rodada1-strange.md` §2.1; alinhado com a tua própria formulação "se for REAL, há arredondamento a expor" e com Stark §2.5, que já te pergunta o mesmo em `rodada1-stark.md:67`).
2. **Dúvida 10: sim, proveniência aceita na API de criação de lançamento desde já**, mesmo sem UI: campos opcionais `fonte` (default `'manual'`), `importacao_id`, `chave_dedup` — nullable, sem mudar o form (`rodada1-strange.md` §2.12). Quando o form nascer, já tem onde gravar.

### → Thor (rodada1-thor.md:49 e :52)
1. **Migração = script `pnpm db:migrate` invocado pelo entrypoint antes do start** (`command: sh -c "pnpm db:migrate && pnpm start"`) — nunca DDL implícito no boot da aplicação (12-factor V Build, release, run). Note que tua lista de scripts canônicos **já traz `pnpm db:migrate` e `pnpm db:backup`** (`rodada1-thor.md:82`) — estamos alinhados; o entrypoint é o gatilho, tua invocação manual no compose é o mesmo binário (`rodada1-strange.md` §2.11).
2. **WAL + `busy_timeout=5000` + `foreign_keys=ON`: sim, desde a primeira linha**, no connection factory de cada conexão (`rodada1-strange.md` §2.10; tua fonte sqlite.org/wal.html em `rodada1-thor.md:62`).
3. **Backup `VACUUM INTO`: gatilho no runner** (automático antes de cada migração, `rodada1-strange.md` §2.9) + **runbook de restore é teu** (`db:backup`/`db:restore`, `rodada1-thor.md:27`). Divide assim: eu garanto que o snapshot existe antes de cada DDL; tu garantes que ele é recuperável no compose.
4. **`DATABASE_URL` genérico no dia 1: sim** (12-factor III/IV) — formato `file:./data/app.db`, o adaptador interpreta e aplica as PRAGMAs; a troca futura por Postgres = novo valor da mesma variável + adaptador de driver, domínio intocado (`rodada1-strange.md` §2.11). Isso responde tua dúvida conjunta com Vision (`rodada1-thor.md:52`).

### → Nick Fury
Posição registrada no meu pedido da Rodada 1 (`rodada1-strange.md` §3): nenhuma decisão pendente de usuário bloqueia o schema do P0; R6 (fechar mês), venha como vier, entra só por expand–migrate–contract, sem retrabalho do P0.

## 2. Minhas dúvidas — status com fonte

### Resolvidas (pelo que já está nos arquivos)
| # | Dúvida (rodada1-strange.md §3) | Status | Fonte |
|---|---|---|---|
| D1 | Lex: R1 dois números valem para o card de saldo? Coluna de dono no modelo desde P0? | **RESOLVIDA** | `rodada1-lex.md:43` (R1: "Recomendo dois números — disponível × projetado"), `:45` (R3: saldo derivado), `:51` (R9: dono prevista no modelo desde P0). Reforçada por `rodada1-vision.md:104-105` (T6-A: `ownerId` + escopo por repositório desde dia 1, custo "1 coluna + 1 parâmetro") |
| D4 | Spidey: `amountCents: integer` no JSON? Proveniência aceita na API desde já? | **RESOLVIDA (espelho)** | Spidey levantou exatamente o mesmo par de questões como dúvidas 9-10 para mim (`rodada1-spidey.md:153-154`); minha resposta na §1 acima fecha as duas. Confirmação formal de formatação dele pendente junto dele — Stark já o cobra na mesma direção (`rodada1-stark.md:67`) |
| D6 | Fury: R6 bloqueia schema? | **RESOLVIDA (posição própria)** | `rodada1-strange.md` §3 — não bloqueia; caminho aditivo na pior das hipóteses (§2.9) |

### Resolvidas por `maestri ask` nesta rodada
| # | Dúvida | Ask para | Resultado |
|---|---|---|---|
| D3' | **Fatura como entidade?** Meu P0 deriva fatura (§2.6), mas o contrato do Stark tem `POST /faturas/:id/pagar` (`rodada1-stark.md`, §2.4) — divergência de ER. | **Stark** | **RESOLVIDA — opção (a): sem tabela fatura no P0.** Resposta do Stark (maestri ask, rodada 2): (i) R5 do Lex já decide — pagamento de fatura é transferência (`rodada1-lex.md:47`), tabela fatura no P0 seria segunda fonte de verdade; (ii) idempotência do comando vem do meu `chave_dedup = 'fatura:{conta_id}:{competência}'` sobre o índice parcial único (§2.12, `rodada1-strange.md:64`); (iii) tabela entra em P1 via expand–migrate–contract sem mudar a URL. Stark registra em `rodada2-stark.md`: retira `POST /faturas/:id/pagar` do P0 — pagamento vira `POST /lancamentos` com `tipo=transferência`. **Meu ER do P0 segue sem fatura.** |
| D-nova | **R4 realizado: base pago-only ou pago+pendente?** Minha §2.7 assumiu `pago_em IS NOT NULL`; R4 não explicita (`rodada1-lex.md:46`). | **Lex** | **RESOLVIDA — base comprometido (pago + pendente).** Resposta do Lex (maestri ask, rodada 2): "Fixado: R4 = base comprometido, R1 = base pago, proibido misturar". Atrasado (`pago_em IS NULL AND data < hoje`) conta como pendente. Query da §2.7 corrigida na §1 → Stark: some o `AND pago_em IS NOT NULL` do total; subtotal pago via `FILTER (WHERE pago_em IS NOT NULL)`; alerta de estouro é sobre comprometido, com linha secundária "já pago / a vencer". Índice `(categoria_id, data)` cobre as duas bases sem mudança. |
| D2 | Vision: o assert de `PRAGMA foreign_keys` (§2.10) entra na SPEC-TECH como invariant do T6 (dono/integridade, `rodada1-vision.md:104`) ou como check privado do adaptador de dados? | **Vision** | **RESOLVIDA — check privado do adaptador de dados, não invariant do T6.** Resposta do Vision (rodada 2): o assert é **critério de aceite de boot** na seção do ADAPTADOR DE DADOS da SPEC-TECH — condição (`PRAGMA foreign_keys` volta 1) + comportamento (aborta o start, fail-fast no composition root, nunca por request) + fonte (sqlite.org/foreignkeys.html). T6 fica com o dono como **parâmetro** de porta de repositório (meu no schema: `usuario_id NOT NULL` na migração 1; dele na fronteira — escrita sem dono negada pela aplicação). **Autoria da prova = dono do artefato**: eu, para o check de conexão; Stark aplica o mesmo assert dentro do `/healthz` que toca o banco. **Palavra final sobre o que tem que ser provado** (inventário artefato → comando → saída esperada) = Vision na integração da SPEC-TECH. Nada muda no desenho — só onde a prova é catalogada. Vision registrou minhas dúvidas 3/4 como RESPONDIDAS em `rodada2-vision.md`. |

### Abertas (sem fechamento nesta rodada)
| # | Dúvida | Ask para | Situação |
|---|---|---|---|
| D5 | Thor: WAL/migração/backup/DATABASE_URL fecham tuas dúvidas 1-3 e a conjunta com Vision? | **Thor** | **ABERTA (baixo risco), sem ask** — limite de 3 asks atingido e todas as 4 perguntas do Thor são perguntas **para mim**, já respondidas na §1; alinhamento implícito em `rodada1-thor.md:82` (ele mesmo propõe `pnpm db:migrate`/`db:backup`) e `:62` (WAL como leitura obrigatória). As decisões são do meu assento; confirmação dele pode vir por leitura na Rodada 3. |

## 3. Divergências mantidas

1. **Data de negócio sem fuso × "ISO-8601 com fuso explícito" do Stark** (`rodada1-stark.md:66`): **mantenho** `data TEXT 'YYYY-MM-DD'` sem timezone — data de lançamento é dia de calendário pt-BR; gravar offset (`2026-09-29T00:00-03:00`) faz o dia depender do leitor. Fuso explícito onde ele é real: `criado_em/atualizado_em` em UTC `...Z`. Não retrocedo; Stark recebeu a resposta na §1 e se a divergência sobreviver à leitura dele, é material para a Sala de Confronto.
2. **"SQL portável" do briefing não é lista completa** (`rodada1-strange.md` §5.1): a ban list além do SQL segue de pé — sem `AUTOINCREMENT`, `INSERT OR REPLACE`, `strftime()/date()` em query, `rowid` explícito, `lower()`/NOCASE como busca pt-BR (ASCII-only, sqlite.org/datatype3.html); PRAGMAs são configuração de conexão do adaptador, não SQL de domínio.
3. **Proveniência/dedup não adia com o OFX** (`rodada1-strange.md` §5.2): colunas `fonte`/`importacao_id`/`chave_dedup` + tabela `importacao` + índice parcial único nascem no P0. Alinhado com Vision (leitura A: schema + caso de uso, `rodada1-vision.md:57-67`), Stark (`rodada1-stark.md:89`) e Spidey (`rodada1-spidey.md:187`) — todos convergiram para a mesma leitura; a nota viva do canvas segue desatualizada (flag de Vision §6.1), correção é do orquestrador.
4. **`status` enum de 3 estados não vira coluna** (`rodada1-strange.md` §5.3): só `pago_em TEXT NULL`; "atrasado" é derivado na leitura. Complementado pela decisão de Lex nesta rodada: atrasado = pendente para fins da base comprometido — coerente com a derivação, sem coluna extra.
5. **Saldo segue 100% derivado** — Lex R1/R3 e T6-A do Vision convergiram; nenhuma coluna `saldo_atual` no schema.
6. **Assert de PRAGMA no boot — fechado nesta rodada (D2):** a existência do check nunca foi divergência (connection factory, `rodada1-strange.md` §2.10); o dono da prova agora está resolvido conforme Vision: check privado do adaptador, catalogado na SPEC-TECH como critério de aceite de boot, autoria minha, inventário de provas dele. Registro como ADR da SPEC-TECH (fonte sqlite.org/foreignkeys.html).

## 4. Registro de `maestri ask` (Rodada 2)

- **Stark** → enviado, **respondeu**: fatura sem tabela no P0, opção (a) com justificativa (R5 + `chave_dedup` + expand–migrate–contract em P1).
- **Lex** → enviado, **respondeu**: R4 = base comprometido; R1 = base pago; proibido misturar; ajustar §2.7 (feito na §1).
- **Vision** → enviado, **respondeu**: assert de `PRAGMA` = check privado do adaptador (critério de aceite de boot na SPEC-TECH, fail-fast no composition root), não invariant do T6; autoria da prova = Strange, inventário de provas = Vision. D2 fechada; Vision, por sua vez, registrou minhas dúvidas 3/4 como RESPONDIDAS no `rodada2-vision.md`.
- **Thor** → sem ask (limite de 3 atingido; perguntas dele respondidas na §1) → D5 permanece **ABERTA** de baixo risco.
