# Rodada 1 — Strange (Dados/Modelagem)

## 1. Posição

O schema nasce em SQLite **no subconjunto portável** (o mesmo DDL roda no PostgreSQL sem reescrita), com dinheiro em `INTEGER` centavos — nunca `REAL`, que é IEEE 754 com erro de arredondamento (sqlite.org/datatype3.html) e é exatamente o que o protótipo faz em `client/src/pages/Home.tsx:11` e soma errado em `client/src/pages/Home.tsx:93` — e data de negócio em `TEXT` ISO-8601 (`YYYY-MM-DD`), conforme a própria recomendação do SQLite para datas (sqlite.org/datatype3.html#date_time). Toda tabela de negócio nasce com `usuario_id NOT NULL` desde a migração 1 (responde Lex R9 e a pergunta do Lex) e toda coluna de lançamento nasce com as colunas de proveniência `fonte` / `importacao_id` / `chave_dedup` NULL — a tabela `importacao` e o índice parcial único de dedup já existem no P0, mesmo com o OFX adiado (`briefing.md:22`), porque adiar a *funcionalidade* não pode virar adiar o *modelo* (briefing, linha 30). Saldo é consulta derivada, nunca coluna espelhada; migração = arquivos SQL numerados + runner próprio + tabela `schema_migrations` + backup `VACUUM INTO` antes de cada passo, no padrão expand–migrate–contract, com rollback explícito — migração destrutiva sem plano de volta não entra na spec.

## 2. Trade-offs

### 2.1 Dinheiro: `INTEGER` centavos vs `REAL` vs decimal string
- **INTEGER centavos (recomendo):** inteiro soma/compara sem erro; idêntico em SQLite e Postgres (`INTEGER`/`BIGINT`); casa com `amountCents` que Stark propõe no contrato (rodada1-stark.md, §2.5) e com `money()` do front formatar a partir de inteiros (`Home.tsx:51`).
- **REAL:** recusado — protótipo soma floats em `Home.tsx:93` (`acc.income += item.amount`); acúmulo de arredondamento em R$ ao longo de anos é erro silencioso de livro-caixa.
- **Decimal string / NUMERIC:** legível, mas exige parsing e regra de arredondamento em cada consumidor; Postgres tem `numeric` (postgresql.org/datatype-numeric.html), SQLite não — vira SQL divergente entre os dois, quebrando a portabilidade do briefing.
- Custo aceito: todo formata no front; `valor_centavos > 0` com CHECK + `tipo` define o sinal na leitura.

### 2.2 Chave primária: `INTEGER PRIMARY KEY` (rowid) vs `AUTOINCREMENT` vs UUID
- **`INTEGER PRIMARY KEY` (recomendo):** alias de rowid, autoatribuição implícita, índice de folha única e rápido; em Postgres migra-se para `GENERATED ... AS IDENTITY` (postgresql.org/datatype-numeric.html) no adaptador de DDL.
- **`INTEGER PRIMARY KEY AUTOINCREMENT`:** recusado — a própria doc recomenda evitar (sqlite.org/lang_autoinc.html): tabela de monotonia garantida extra, mais lento, e não existe no Postgres.
- **UUID:** sem dependência de sequência e idempotente p/ import lote — mas ocupa 4× em índice, atrapalha paginação offset por ordenação e é YAGNI para app local single-user (Fowler, martinfowler.com/bliki/Yagni.html). Se um dia precisar de id remoto (OFX idempotente), isso vive em `chave_dedup`, não na PK.

### 2.3 Saldo: consulta derivada vs coluna cacheada — *resposta a Lex (§3, dúvida ao Strange)*
- **Consulta derivada (recomendo):** `saldo = saldo_inicial_centavos + Σ entradas pagas − Σ saídas pagas ± transferências` por `conta_id`, com índice `(conta_id, data)`. Uma fonte da verdade só — é a própria R3 do Lex ("saldo é derivado, nunca coluna espelhada de duas fontes"): coluna cacheada é dual-write, e dual-write quebra exatamente quando o usuário edita/exclui lançamento por outro caminho. Protótipo já prova o anti-padrão: saldo hardcoded em `Home.tsx:144` (`money(7850)`) e `Home.tsx:163` (outra vez `money(7850)`) enquanto entradas/saídas somam de verdade em `Home.tsx:93`.
- **Coluna cacheada:** leitura de 1 linha — mas exige recompute em toda mutação (insert/update/delete/pagar/estornar/transferir), hoje e para sempre. Custo alto, benefício nulo em SQLite local (índice cobre a query em µs).
- **Projeção:** dois números conforme Lex R1 — "disponível" = só `pago_em IS NOT NULL`; "projetado" = pago + pendente. Pendentes custam um `WHERE pago_em IS NULL` no índice parcial, não uma segunda coluna.
- **Coluna de dono (mesma dúvida de Lex): sim, `usuario_id NOT NULL` em todas as tabelas de negócio desde a migração 1**, filtrada pelo repositório; sem UI de troca de usuário (Lex R9) — sem dívida, sem escopo extra.

### 2.4 Status do lançamento: `pago_em TEXT NULL` vs enum `status` armazenado
- **`pago_em` nullable (recomendo):** estado real = "pago em X" / "não pago". O `status` "late"/"atrasado" do protótipo (`Home.tsx:11`, badge em `Home.tsx:69`) é **derivado** na leitura: `pago_em IS NULL AND data < hoje` — armazenar três estados enum exige job que reclassifica todo dia e cria divergência entre relógio e dado.
- **Enum `status paid|pending|late` armazenado (recusado):** o toggle do protótipo só transiciona paid↔pending (`Home.tsx:98-101`), então "late" já hoje é calculado de qualquer forma — guardar no banco é duplicar fonte.
- Índice parcial cobrindo a query de "a vencer"/saldo projetado: `CREATE INDEX idx_lanc_aberto ON lancamento(conta_id, data) WHERE pago_em IS NULL` — `CREATE INDEX ... WHERE` existe em SQLite (sqlite.org/partialindex.html) **e** em PostgreSQL, é portável, e é o caso canônico de "o índice cobre essa query".

### 2.5 Transferência (e pagamento de fatura, Lex R5): 1 linha vs 2 pernas linkadas
- **Linha única com `conta_id` (origem) + `conta_destino_id` (destino), `CHECK((tipo='transferencia') = (conta_destino_id IS NOT NULL))` (recomendo):** atômica, um id, impossível existir "meia transferência"; pagamento de fatura é transferência conta-corrente → conta-cartão (R5), então a query de saldo por conta vira um `CASE WHEN conta_id=:c THEN -valor WHEN conta_destino_id=:c THEN +valor END`.
- **Duas pernas linkadas (`transferencia_id`):** cada perna é um lançamento comum (queries uniformes) — mas exige regra de pareamento, transação sempre, e o "saldo transferido" pode divergir se alguém editar uma perna. Custo de consistência > ganho.
- Parcelamento fora do MVP (Lex R5) — nada no schema de parcela; `recorrente INTEGER 0/1` marker conforme R7.

### 2.6 Fatura de cartão: entidade vs derivada
- **Derivada (recomendo no P0):** conta `tipo='cartao'` + ciclo de fechamento → "fatura" = Σ despesas da conta-cartão no período. Não duplica dado; pagamento = transferência (R5, não contabiliza duas vezes no orçamento).
- **Entidade `fatura`:** só se R6 (fechamento) congelar o ciclo e precisar congelar fatura junto — decisão pendente do usuário; criar tabela agora para regra ainda não decidida é speculative generality. O schema não impede: virar tabela = expand (coluna nova `fatura_id` na conta/lancamento) em migrate, depois contract.

### 2.7 Orçamento × realizado (P1, Lex R4): leitura vs pré-agregação — *resposta a Stark (dúvida 2)*
- **Leitura com índice (recomendo):** `realizado = SUM(valor_centavos) WHERE categoria_id=? AND data BETWEEN 'YYYY-MM-01' AND 'YYYY-MM-31' AND tipo='saida' AND pago_em IS NOT NULL` sobre índice `idx_lanc_categoria_data(categoria_id, data)`. Comprovado por `EXPLAIN QUERY PLAN` (sqlite.org/lang_explain.html) na spec — não por feeling. Endpoint de relatório = leitura pura, sem caso de uso disparado.
- **Pré-agregação no fechamento:** só quando (a) EXPLAIN + volume real mostrar lentidão e (b) R6 existir e for "congelamento" — hoje R6 é regra aberta (Lex R6, depende do usuário). Construir agregado hoje é YAGNI (Fowler, martinfowler.com/bliki/Yagni.html) e adiciona regra de invalidação. Alerta ≠ bloqueio (R4) não muda nada no dado.

### 2.8 Migração: runner próprio + SQL puro vs ferramenta (Knex/Prisma) — *resposta a Vision (dúvida 3)*
- **Runner próprio (~60 linhas TS) + arquivos `migrations/0001_*.sql` (recomendo):** SQL puro é a fonte da verdade e roda igual nos dois SGBDs; runner abre transação, aplica, grava `schema_migrations(version, checksum, aplicado_em)`, roda `VACUUM INTO` backup antes. A ferramenta mora no adaptador de infra — o domínio nunca a vê (a resposta curta para Vision: **sim, portas 100% async desde a migração 1**, e a ferramenta de migração não vaza: domínio/uso só enxerga portas `Promise`).
- **Knex/Prisma migrate:** gera DDL por dialeto (útil) — mas introduz código gerado que diverge entre dialetos, dependência pesada, e o gerador vira fonte da verdade em vez do SQL. Para 6-8 tabelas, custo > ganho.
- Ferramenta de migração ≠ ferramenta de query: leituras/escritas da aplicação podem ir por Kysely/Drizzle ou `better-sqlite3` embrulhado — decisão do Vision/Stark, contanto que o driver fique atrás do adaptador.

### 2.9 Rollback de migração — *resposta a Thor (dúvida 1) e à minha pergunta-assinatura ("da pra reverter?")*
- **Ciclo por migração:** (1) `VACUUM INTO migrations/backups/<db>-NNNN.db` antes de aplicar (sqlite.org/lang_vacuum.html — backup de DB vivo, não precisa parar); (2) aplica `NNNN.sql` em transação (DDL do SQLite é transacional); (3) registra versão+checksum.
- **Rollback:** migração aditiva (ADD COLUMN/INDEX/TABELA) tem `NNNN_down.sql` que desfaz; mudança destrutiva (DROP/rename/12-step) **só em expand–migrate–contract** (Fowler, martinfowler.com/bliki/ParallelChange.html): expand = coluna/tabela nova em paralelo, migrate = backfill duplo-write, contract = remove a antiga só depois de provada. E o plano de volta real é o snapshot `VACUUM INTO`: restore = parar app, trocar arquivo, subir. **Nenhuma migração entra sem os dois caminhos escritos.**
- SQLite só permite `ALTER TABLE` de RENAME/ADD COLUMN/DROP COLUMN direto; mudança de constraint/tipo é o rebuild de 12 passos (sqlite.org/lang_altertable.html) — por isso a regra da casa: **CHECKs e FKs mínimos no v1, o que sobrar se paga com rebuild**. E `ADD COLUMN ... REFERENCES` exige default NULL (mesma fonte) — restrição de escrita das migrações.

### 2.10 Integridade referencial: `PRAGMA foreign_keys = ON` — *resposta a Vision (dúvida 4)*
- **Sim, no connection factory, na primeira linha de cada conexão:** `PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;` + assert de leitura (`PRAGMA foreign_keys` volta `1`) que **derruba a app se falhar**. SQLite tem FK desligada **por padrão e por conexão** (sqlite.org/foreignkeys.html) — se o adaptador esquecer numa conexão nova (pool, retry), a integridade que o domínio assume não existe no banco; exatamente o ponto do Vision.
- WAL + `busy_timeout` = resposta à outra pergunta do Thor: **sim, desde a primeira linha** (é config de conexão, não SQL de domínio — não viola portabilidade; a spec isola tudo no adaptador SQLite, o adaptador Postgres não emite PRAGMA).

### 2.11 `DATABASE_URL` genérico no dia 1 — *resposta a Vision + Thor (dúvida conjunta)*
- **Sim, `DATABASE_URL` desde o `.env.example` da primeira commit** (12-factor III Config e IV Backing services: banco é backing service endereçável por URL). Formato SQLite `file:./data/app.db`; o adaptador interpreta e aplica as PRAGMAs. A troca futura = novo valor de URL + adaptador de driver — domínio e portas intocados. Não é prever demais: é a mesma variável que o 12-factor já manda existir.
- **Migração como passo:** script explícito `pnpm db:migrate` (runner acima), invocado pelo entrypoint do container antes de subir a app (`command: sh -c "pnpm db:migrate && pnpm start"`) — nunca DDL implícito no boot da aplicação (mudança de comportamento de release não pode ser efeito colateral de ligar o processo; 12-factor V Build, release, run). Orquestrador/Thor pode chamar o mesmo script no compose — uma fonte, dois gatilhos.

### 2.12 Proveniência/dedup para OFX futuro — *resposta a Spidey (dúvida 10)*
- **Sim, aceitar já na API de criação de lançamento** (campos opcionais, default `fonte='manual'`): `fonte TEXT NOT NULL DEFAULT 'manual'`, `importacao_id INTEGER NULL REFERENCES importacao(id)`, `chave_dedup TEXT NULL`.
- Dedup = `CREATE UNIQUE INDEX ux_lanc_dedup ON lancamento(usuario_id, chave_dedup) WHERE chave_dedup IS NOT NULL` (índice parcial único, portável SQLite+Postgres) + upsert `ON CONFLICT` (sqlite.org/lang_upsert.html). Reimportar o mesmo extrato = no-op, não duplicata.
- Tabela `importacao(id, usuario_id, arquivo_hash, criado_em)` já existe no P0 vazio — quando o OFX entrar, é `INSERT` em tabela nova, zero alteração em `lancamento`. Isso é o que torna o adiamento (`briefing.md:22`) barato de verdade.

## 3. Dúvidas aos pares (lista; `maestri ask` só na Rodada 2)

- **→ Lex:** saldo deriva por consulta (§2.3) e `usuario_id NOT NULL` nasce na migração 1 — confirma que R1 (dois números: disponível × projetado) vale para o card "Saldo consolidado" do protótipo (`Home.tsx:144`), hoje um `money(7850)` fixo?
- **→ Vision:** portas 100% async + runner de migração próprio em SQL puro (§2.8) fecha o teu ponto 3? E a assert de `PRAGMA foreign_keys` que derruba a app na boot (§2.10) entra como invariant do teu T6 (ownerId/integridade) ou como check do adaptador?
- **→ Stark:** confirmo `INTEGER` centavos e `data TEXT 'YYYY-MM-DD'` (sem fuso — dia de lançamento é dia de calendário pt-BR, sem ambiguidade) + timestamps `criado_em/atualizado_em` em ISO-8601 UTC `...Z`; "orçamento × realizado" é leitura pura com índice (§2.7). Isso fecha tua dúvida 2 — o relatório não dispara caso de uso.
- **→ Spidey:** `amountCents: integer` no JSON e centavos no banco (§2.1) — tu formatas `R$ 1.234,56` no front; e sim, campos de proveniência aceitos na API desde já (§2.12), nullable, sem UI (fecha dúvidas 9 e 10).
- **→ Thor:** WAL + `busy_timeout=5000` + `foreign_keys=ON` no connection factory (§2.10), migração via `pnpm db:migrate` no entrypoint antes do start (§2.11), backup `VACUUM INTO` automático dentro do runner antes de cada migração (§2.9 — o runbook de restore é teu, o gatilho de backup é meu), `DATABASE_URL` no `.env.example` dia 1 (§2.11). Fecha as tuas dúvidas 1-3 e a conjunta com Vision?
- **→ Nick Fury:** nenhuma decisão pendente de usuário bloqueia o schema do P0; a única que pode alterá-lo depois é R6 (fechar mês) — e só de forma aditiva (expand–migrate–contract, §2.9), sem retrabalho do P0.

## 4. Fontes de mercado

1. **SQLite — Datatypes In SQLite** (sqlite.org/datatype3.html): INTEGER/REAL (IEEE 754), armazenar data/hora como TEXT ISO-8601, boolean como 0/1, `lower()`/NOCASE ASCII-only.
2. **SQLite — Foreign Keys** (sqlite.org/foreignkeys.html): FK **desligada por padrão, por conexão**; recomendação de indexar as child keys.
3. **SQLite — ALTER TABLE** (sqlite.org/lang_altertable.html): só RENAME/ADD/DROP COLUMN direto; rebuild de 12 passos p/ constraints; `ADD COLUMN ... REFERENCES` exige default NULL.
4. **SQLite — AUTOINCREMENT** (sqlite.org/lang_autoinc.html): doc recomenda evitar; `INTEGER PRIMARY KEY` é alias de rowid.
5. **SQLite — Partial Indexes** (sqlite.org/partialindex.html) e **UPSERT** (sqlite.org/lang_upsert.html): índice parcial único p/ dedup + `ON CONFLICT` — os dois existem também no PostgreSQL.
6. **SQLite — VACUUM** (sqlite.org/lang_vacuum.html): `VACUUM INTO` = backup de DB vivo (pre-migração).
7. **SQLite — EXPLAIN QUERY PLAN** (sqlite.org/lang_explain.html): prova mecânica de "o índice cobre essa query".
8. **PostgreSQL — Numeric Types** (postgresql.org/datatype-numeric.html): `numeric` p/ dinheiro; colunas `IDENTITY`/serial — caminho do swap de DDL.
9. **Martin Fowler — bliki "Parallel Change"** (martinfowler.com/bliki/ParallelChange.html): expand–migrate–contract, a técnica para refatoração destrutiva de schema com rollback.
10. **Martin Fowler — bliki "YAGNI"** (martinfowler.com/bliki/Yagni.html): UUID, pré-agregação de orçamento e tabela `fatura` não nascem sem demanda.
11. **The Twelve-Factor App** — III Config (12factor.net/config), IV Backing services (12factor.net/backing-services), V Build, release, run (12factor.net/build-release-run): `DATABASE_URL`, banco como backing service, migração como passo de release — não efeito colateral do boot.

## 5. Divergências com o contexto herdado

1. **"SQL portável, sem funções exclusivas" (briefing) é necessário, mas não suficiente — e não significa "sem PRAGMA".** Portabilidade real exige uma *ban list* na spec que vá além do SQL: `AUTOINCREMENT` (sqlite.org/lang_autoinc.html), `INSERT OR REPLACE`, `strftime()/date()` na query (substituir por comparação de string ISO — é portável e indexável), confiar em `rowid` explícito, e o `lower()` ASCII-only do SQLite (busca por "ção"/"ação" não faz fold case-insensitive — normalizar no app com NFKC+lower desde o dia 1, senão virá reindexação depois). PRAGMAs, ao contrário, **não** são SQL de domínio: são configuração de conexão e pertencem ao adaptador (§2.10). Se o resumo herdado leu "portável" como "nada além de SELECT/INSERT", ele está estreito demais; se alguém leu como "vamos usar strftime e depois traduzir", é dívida garantida.
2. **OFX "COMPLETO" na nota do canvas (linha 17) vs adiado (`briefing.md:22`)** — repito o achado do Vision (§6.1) e do Stark (§5.1) com a consequência de dado: o que não pode ser adiado são as **colunas e o índice de dedup** (§2.12); adiar a UI/ofx está ok, adiar o modelo não. Minha linha na pauta ("proveniência para OFX futuro", `pauta.md:17`) se materializa assim.
3. **O `status` de três estados do protótipo não é modelo, é projeção.** `paid|pending|late` (`Home.tsx:11`) não deve virar enum de coluna (§2.4) — se o resumo/algum par tratar o tipo `Transaction` do protótipo como fonte do schema, contesto: o protótipo também minta `id: Date.now()` e data fixa `"28/08/2026"` (`Home.tsx:110`), não há ali nenhuma identidade ou data real para herdar.
4. **Nenhum dado real a migrar.** O "servidor" de referência é estático puro, zero API/DB (`server/index.ts:9-33`) — logo migração 1 é `CREATE TABLE` do zero; qualquer linguagem de "migrar os dados do protótipo" no contexto herdado está falando de nada.

## 6. Novidade (o que vi e o resumo não cobre)

1. **O protótipo não tem banco nenhum e o "saldo" é mentira codificada duas vezes:** `money(7850)` hardcoded no card de saldo consolidado (`Home.tsx:144`) e de novo na página de contas (`Home.tsx:163`), enquanto entradas/saídas somam de verdade em memória (`Home.tsx:93`) — dois comportamentos concorrentes de "saldo" no mesmo arquivo. O schema deriva uma vez só (§2.3) e essa é a prova de por que coluna espelhada/valor fixo não entra na spec.
2. **Data de negócio sem fuso vs timestamp com fuso são coisas diferentes** e o briefing só diz "ISO-8601": proponho `data TEXT 'YYYY-MM-DD'` (dia de calendário, sem TZ — ambíguo seria gravar `2026-09-29T00:00-03:00` e o dia "mudar" dependendo do leitor) e `criado_em/atualizado_em TEXT` ISO-8601 UTC com `Z`. Isso responde o "com timezone?" do Spidey (`rodada1-spidey.md`, dúvidas 8-10) pela metade: timezone no timestamp, não na data de negócio.
3. **Índice parcial único é o mecanismo que faz o adiamento do OFX sair de graça** — dedup não é regra de código que alguém esquece, é `CREATE UNIQUE INDEX ... WHERE chave_dedup IS NOT NULL`, e roda idêntico no Postgres (§2.12). Nenhum outro assento tocou nisso.
4. **Regra de escrita de migrações que ninguém perguntou mas que decide o desenho:** SQLite não deixa alterar constraint sem rebuild de 12 passos (sqlite.org/lang_altertable.html) — então CHECKs/FKs do v1 têm que ser os que valham a pena pagar rebuild depois. Isso empurra regras voláteis (ex.: faixas de status) para o domínio e deixa no banco só o que é invariante real (FK, `valor_centavos > 0`, exclusividade origem/destino).
5. **Prova mecânica na spec:** cada índice proposto (`(conta_id, data)`, `(categoria_id, data)`, parcial `WHERE pago_em IS NULL`, dedup parcial) entra com seu `EXPLAIN QUERY PLAN` anexado (sqlite.org/lang_explain.html) — é a resposta executável à minha pergunta-assinatura "o índice cobre essa query?", e material para o entregável pós-conselho (ER em drawio + plano de migração com rollback).
