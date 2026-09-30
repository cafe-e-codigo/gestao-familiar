> **DRAFT superado** — versão canônica: `specs/SPEC-TECH.md` (integração + correções). Arquivo de processo da sessão 0007; não seguir para construção.

# SPEC-TECH — Seção DADOS e persistência (assento Strange) — Sessão 0007

> **Seção autocontida**, pronta para integração na SPEC-TECH pelo dono do documento (**Vision**).
> **Fontes desta seção:** `rodada1-strange.md`, `rodada2-strange.md`, `rodada3-strange.md` + vereditos da Sala de Confronto (Sessão 0007). Onde a arena corrigiu uma posição minha, a §10 registra a mudança com o veredito — nada foi silenciosamente abandonado.
> **Dona das entidades/consultas/DDL/migrações:** este assento. **Dona do contrato HTTP:** Stark. **Dona das semânticas de produto** (o que "a vencer"/"atrasado" significam na tela): Lex (SPEC-PROD). **Inventário de provas** (artefato → comando → saída esperada): Vision (`rodada2-strange.md:49`). **Infra/orquestração:** Thor.
> O protótipo (`client/src/pages/Home.tsx`) é referência de UI, **não fonte de verdade de schema** — ele soma errado e mente sobre saldo (`rodada1-strange.md:99`).

---

## 1. Tabela de decisões canônicas

| # | Decisão | Escolha | Fonte |
|---|---|---|---|
| D1 | Dinheiro | `INTEGER` **centavos**, `CHECK (valor_centavos > 0)`; nunca `REAL` (IEEE 754) | `rodada1-strange.md:5,13`; sqlite.org/datatype3.html |
| D2 | Data de negócio | `TEXT` ISO `YYYY-MM-DD` (sem fuso); comparada lexicograficamente | `rodada1-strange.md:5`; sqlite.org/datatype3.html#date_time |
| D3 | Timestamps | `TEXT` ISO-8601 UTC `...Z`, **gerados só pelo relógio do servidor** (TZ=`America/Sao_Paulo` via env para derivar "hoje"; 12-factor III) | `rodada1-strange.md:5`; 12factor.net/config |
| D4 | Chave primária | `INTEGER PRIMARY KEY` (alias de rowid, sem `AUTOINCREMENT`); Postgres = `GENERATED ALWAYS AS IDENTITY` | `rodada1-strange.md:16`; sqlite.org/lang_autoinc.html; postgresql.org/datatype-numeric.html |
| D5 | Dono dos dados | `usuario_id NOT NULL` em toda tabela de negócio desde a migração 1 (T6 = parâmetro de porta, não coluna opcional) | `rodada1-strange.md:5`; `rodada2-strange.md:49` (D2) |
| D6 | Saldo | **Consulta derivada**, nunca coluna espelhada; `saldo_inicial_centavos` + entradas pagas − saídas pagas ± transferências | `rodada1-strange.md:21`; Lex R3 |
| D7 | Estado de pagamento | Coluna única `pago_em TEXT NULL`; "atrasado" derivado na leitura (`pago_em IS NULL AND data < hoje`) — enum de 3 estados recusado | `rodada1-strange.md:27,28` |
| D8 | Proveniência (OFX adiado, modelo não) | Colunas `fonte` / `importacao_id` / `chave_dedup` + tabela `importacao` + índice parcial único de dedup **no P0** | `rodada1-strange.md:5,63,64`; `briefing.md:22,30` |
| D9 | Dedup / idempotência | `CREATE UNIQUE INDEX ... WHERE chave_dedup IS NOT NULL` + upsert `ON CONFLICT`; chave gerada **só pelo servidor** | `rodada1-strange.md:64`; veredito Spidey→Stark A3 (Sala) |
| D10 | Migração | Runner próprio (~60 linhas TS) + `migrations/<dialeto>/NNNN_*.sql` numerados + `schema_migrations(version, checksum)`; rollback explícito sempre | `rodada1-strange.md:45,50,51` |
| D11 | Orquestração da migração | Serviço `db` **one-shot** no compose (`service_completed_successfully`); dev chama o mesmo runner no `pnpm dev`; nunca DDL dentro do processo da app | veredito Thor A2 (Sala); `rodada1-strange.md:60` (corrigido, ver §10) |
| D12 | Backup | `PRAGMA integrity_check` → `VACUUM INTO` → DDL; `VACUUM INTO` **antes de TODA migração**, retenção **5** (prune com log), destino `BACKUP_DIR` = bind `./backups` no host (fora de versionamento e build context) | veredito A1 na Sala (recusa do corte "só destrutiva" aceita pelo Thor) + `spec-tech-thor.md` §4.4; `rodada1-strange.md:50`; sqlite.org/lang_vacuum.html, pragma.html |
| D13 | Índice = asserção executável | Spec guarda **query canônica + índice esperado**; prova roda em `pnpm db:explain` (seed ~10k, container prod-like, exit≠0) | veredito Thor A3 (Sala); `rodada1-strange.md:41` |
| D14 | `DATABASE_URL` | **Caminho absoluto obrigatório** nos dois lados + fail-fast no composition root se relativo/inexistente/não-gravável | veredito Thor A4 (Sala); 12factor.net/backing-services |
| D15 | SQL portável | Subconjunto + ban list (§8): sem `strftime()/date()`, `AUTOINCREMENT`, `INSERT OR REPLACE`, `rowid` explícito, `COLLATE NOCASE`/`lower()` para busca pt-BR | `rodada1-strange.md:92`; `rodada2-strange.md:59` |
| D16 | CHECK mínimo | No banco só invariantes (FK, sinal, acoplamento transferência/destino); regras voláteis (tipo de conta, faixas) vivem no domínio (Zod) — CHECK novo = rebuild de 12 passos | `rodada1-strange.md:52,102` |

---

## 2. Modelo de dados

### 2.1 Entidades e relacionamentos (ER textual)

```
usuario 1 ──── N sessão          (token_hash; ON DELETE CASCADE — revogação = apagar linha)
usuario 1 ──── N conta           (FK NO ACTION — não exclui dono)
usuario 1 ──── N categoria       (FK NO ACTION)
usuario 1 ──── N importação      (FK NO ACTION)
usuario 1 ──── N lançamento      (usuario_id NOT NULL — escopo/tenancy, mesmo com FKs de apoio)
usuario 1 ──── N orçamento       (P1)

conta      1 ──── N lançamento   (conta_id — origem; FK NO ACTION: conta em uso não se exclui)
conta      1 ──── N lançamento   (conta_destino_id — destino, só tipo='transferencia', parcial)
categoria  1 ──── N lançamento   (FK NO ACTION: categoria em uso não se exclui)
categoria  1 ──── N orçamento    (P1)
importação 1 ──── N lançamento   (importacao_id — preenchido pelo adaptador de import, fase 2)
```

Regras de exclusão: **nenhuma FK de negócio usa `CASCADE`** (exceto `sessão`) — apagar conta/categoria com lançamentos é negado pelo próprio banco (erro de domínio mapeado na API). Soft-delete não existe no P0 (fora de escopo; se entrar, é migração aditiva).

### 2.2 DDL P0 — SQLite no subconjunto portável (rodada 0001)

Ordem importa: tabelas referenciadas antes das referenciadas (exigência do Postgres; o SQLite toleraria o inverso, mas o subconjunto portável nasce certo).

```sql
-- migrations/sqlite/0001_init.sql
-- Tipos e padrões: INTEGER centavos | TEXT ISO | PK rowid | nada de AUTOINCREMENT.
-- Timestampos = ISO-8601 UTC ...Z gerados pela aplicacao.

CREATE TABLE usuario (
  id            INTEGER PRIMARY KEY,
  nome          TEXT NOT NULL,
  senha_hash    TEXT NOT NULL,                -- Argon2id (OWASP Password Storage; contrato Stark)
  criado_em     TEXT NOT NULL,
  atualizado_em TEXT NOT NULL
);

CREATE TABLE sessao (                        -- contrato de auth: Stark (rodada1-stark.md:53)
  token_hash TEXT PRIMARY KEY,                -- SHA-256 do token; o cookie guarda o token bruto
  usuario_id INTEGER NOT NULL REFERENCES usuario(id) ON DELETE CASCADE,
  criado_em  TEXT NOT NULL,
  expira_em  TEXT NOT NULL                    -- limpeza lazy no login (tabela = 1 usuario; sem indice extra)
);

CREATE TABLE conta (
  id                     INTEGER PRIMARY KEY,
  usuario_id             INTEGER NOT NULL REFERENCES usuario(id),
  nome                   TEXT NOT NULL,
  tipo                   TEXT NOT NULL,       -- dominio Zod: corrente|poupanca|cartao|dinheiro (sem CHECK, ver 2.3-8)
  saldo_inicial_centavos INTEGER NOT NULL DEFAULT 0,
  criado_em              TEXT NOT NULL,
  atualizado_em          TEXT NOT NULL
);
CREATE UNIQUE INDEX ux_conta_usuario_nome ON conta(usuario_id, nome);

CREATE TABLE categoria (
  id            INTEGER PRIMARY KEY,
  usuario_id    INTEGER NOT NULL REFERENCES usuario(id),
  nome          TEXT NOT NULL,
  padrao        INTEGER NOT NULL DEFAULT 0 CHECK (padrao IN (0,1)),
  criado_em     TEXT NOT NULL,
  atualizado_em TEXT NOT NULL
);
CREATE UNIQUE INDEX ux_categoria_usuario_nome ON categoria(usuario_id, nome);

CREATE TABLE importacao (                     -- existe no P0 e nasce VAZIA (briefing.md:30; OFX = fase 2)
  id            INTEGER PRIMARY KEY,
  usuario_id    INTEGER NOT NULL REFERENCES usuario(id),
  fonte         TEXT NOT NULL,                -- 'ofx' na fase 2
  arquivo_hash  TEXT NOT NULL,                -- SHA-256 do arquivo
  arquivo_nome  TEXT,
  linhas_total  INTEGER,
  linhas_novas  INTEGER,
  criado_em     TEXT NOT NULL,
  processado_em TEXT
);

CREATE TABLE lancamento (
  id                INTEGER PRIMARY KEY,
  usuario_id        INTEGER NOT NULL REFERENCES usuario(id),
  conta_id          INTEGER NOT NULL REFERENCES conta(id),
  categoria_id      INTEGER NOT NULL REFERENCES categoria(id),
  conta_destino_id  INTEGER REFERENCES conta(id),
  tipo              TEXT NOT NULL CHECK (tipo IN ('entrada','saida','transferencia')),
  descricao         TEXT NOT NULL CHECK (length(trim(descricao)) > 0),
  valor_centavos    INTEGER NOT NULL CHECK (valor_centavos > 0),
  data              TEXT NOT NULL CHECK (data LIKE '____-__-__'),  -- forma YYYY-MM-DD; calendario = dominio
  pago_em           TEXT NULL,                -- ISO-8601 UTC ou NULL (D7) — 'status' nunca e coluna
  recorrente        INTEGER NOT NULL DEFAULT 0 CHECK (recorrente IN (0,1)),   -- marker R7, geração P2+
  fonte             TEXT NOT NULL DEFAULT 'manual',
  importacao_id     INTEGER NULL REFERENCES importacao(id),
  chave_dedup       TEXT NULL,
  criado_em         TEXT NOT NULL,
  atualizado_em     TEXT NOT NULL,
  -- transferencia e linha unica; "meia transferencia" impossivel (rodada1-strange.md:32)
  CHECK ((tipo = 'transferencia') = (conta_destino_id IS NOT NULL)),
  CHECK (conta_destino_id IS NULL OR conta_destino_id <> conta_id)
);

-- Indices (cada um cobre uma query canonica da §3/§4)
CREATE INDEX idx_lanc_usuario_data   ON lancamento(usuario_id, data);
CREATE INDEX idx_lanc_conta_data     ON lancamento(conta_id, data);
CREATE INDEX idx_lanc_categoria_data ON lancamento(categoria_id, data);
CREATE INDEX idx_lanc_aberto         ON lancamento(conta_id, data) WHERE pago_em IS NULL;        -- "a vencer" por conta
CREATE INDEX idx_lanc_destino        ON lancamento(conta_destino_id) WHERE conta_destino_id IS NOT NULL; -- FK child key (sqlite.org/foreignkeys.html#childkeys)
CREATE UNIQUE INDEX ux_lanc_dedup    ON lancamento(usuario_id, chave_dedup) WHERE chave_dedup IS NOT NULL;
```

`schema_migrations` é criada pelo **runner** (idempotente, antes de qualquer NNNN), não pelo DDL de negócio:

```sql
CREATE TABLE IF NOT EXISTS schema_migrations (
  version     TEXT PRIMARY KEY,               -- '0001'
  nome        TEXT NOT NULL,
  checksum    TEXT NOT NULL,                  -- sha256 do arquivo; divergiu do disco = aborta
  aplicado_em TEXT NOT NULL
);
```

**P1 (migração futura, não na 0001)** — `orcamento`, nascendo só quando o P1 de orçamento abrir (Lex:19):

> ✅ **DECIDIDA (Lex, 29/09 — INC-13 / review-tech C9):** limite **vigente/permanente por categoria**, linha única por `(usuario_id, categoria_id)`, **sem `ano`/`mes`** (`SPEC-PROD.md:95,146`); tabela só na migração P1 (fora da 0001). Consequência aceita por produto e registrada em R4: **histórico não versiona o limite** — julho é avaliado com o limite vigente hoje; **proibido criar coluna de competência para "resolver"** (isso seria exatamente a instância por mês recusada). Histórico do confronto: §2.5.

```sql
-- migrations/sqlite/000N_orcamento_p1.sql   (nasce SO na migracao P1)
-- Limite VIGENTE/PERMANENTE por categoria — Lex 29/09 (C9/INC-13), SPEC-PROD.md:95,146.
-- Sem linha = categoria fora do orcamento (limite opcional, nao erro).

CREATE TABLE orcamento (
  id              INTEGER PRIMARY KEY,
  usuario_id      INTEGER NOT NULL REFERENCES usuario(id),
  categoria_id    INTEGER NOT NULL REFERENCES categoria(id),
  limite_centavos INTEGER NOT NULL CHECK (limite_centavos > 0),
  criado_em       TEXT NOT NULL,
  atualizado_em   TEXT NOT NULL
);
CREATE UNIQUE INDEX ux_orcamento ON orcamento(usuario_id, categoria_id);
```

### 2.3 Invariantes — o que o banco garante (e o que fica no domínio)

1. **Dado com dono:** `usuario_id NOT NULL` em toda tabela de negócio desde a migração 1 (`rodada1-strange.md:5`).
2. **Dinheiro:** `INTEGER` centavos, `> 0`; o sinal é `tipo` na leitura (`rodada1-strange.md:13`).
3. **Transferência atômica:** CHECK de acoplamento `tipo ↔ conta_destino_id` + auto-exclusão (`rodada1-strange.md:32`). Pagamento de fatura (P1) é transferência — não há tabela `fatura` (§2.4).
4. **Saldo derivado:** nunca coluna, nunca dual-write (`rodada1-strange.md:21`; Lex R3; veredito Vision T6-A).
5. **Status = `pago_em` NULL/data:** "atrasado" é derivado; enum de 3 estados recusado (`rodada1-strange.md:27,28`).
6. **Chave de dedup é propriedade do servidor:** `chave_dedup` (e `importacao_id`) **fora do schema de entrada** de `POST /lancamentos` — Zod strict, tentativa = 400; gerada só por seed/importação/fatura (`rodada1-strange.md:63` refinado pelo veredito Spidey→Stark A3: "gerada só pelo servidor; 'aceitar e ignorar' recusado"). `fonte` continua aceita no input, default `'manual'`.
7. **FKs:** `ON DELETE NO ACTION` em todo dado de negócio (exclusão em uso = erro do banco, não cascade silencioso); único `CASCADE` é `sessão` (revogação natural). FK ativa **por conexão** — ver §6.
8. **Vai para o domínio (sem CHECK, de propósito):** `conta.tipo` (Zod enum; produto pode criar tipo novo sem rebuild — `rodada1-strange.md:102`), validade de calendário de `data` (CHECK garante só a forma; dia 30/02 = domínio), normalização de busca (NFKC + lower no app antes de gravar — `lower()`/`NOCASE` são ASCII-only no SQLite, `rodada1-strange.md:92`).
9. **Unicidade de nome:** `UNIQUE (usuario_id, nome)` em conta e categoria; o app grava o nome normalizado — evita "Casa"/"casa" sem depender de collation não portável.

### 2.4 Fora do P0 (registro explícito — ninguém "adivinha" depois)

- **Tabela `fatura`: não existe.** P0 não tem fluxo de cartão (cartão+fatura = P1, `rodada1-lex.md:22`; veredito Spidey→Stark A3: "P0 não tem fluxo de fatura, só transferência genérica sem chave"). Fatura = derivada (`Σ` despesas da conta-cartão no período, `rodada1-strange.md:37`); pagamento P1 = `POST /lancamentos` tipo transferência com `chave_dedup` gerada no servidor no formato `fatura:{conta_id}:{competencia}` (Stark, `rodada2-stark.md:50` + veredito).
- **Parcela/parcelamento:** não existe no schema (fora do MVP, `rodada1-strange.md:34`).
- **Fechamento mensal (R6):** sem tabela — R6 é item aberto de produto (decisão do presidente via Rodada 2); estado só nasce se o usuário escolher congelamento.
- **Metas/Goals (tela do protótipo):** não decidido em nenhuma rodada; fora do schema.
- **Seed × primeiro-acesso — ✅ INC-7 FECHADA por produto (Lex, pós-conselho 29/09; base do integrador RATIFICADA; Spidey concorda, sem DIVERGENCIA; gravado em `SPEC-PROD.md:135`):**
  - **`pnpm db:seed` reusa o MESMO caso de uso de `POST /auth/primeiro-acesso`** — transação única que cria **usuário + categorias padrão**; **é nessa transação que `GET /categorias` passa a devolver a lista** e `GET /auth/status` vira `configurado=true` (fecha review-tech **C11** — Spidey ajustou SPEC-UI §2.4.1/§5.1: catálogos só pós-sessão, nunca no boot anônimo; lista vazia ⇒ select cai no fallback "Outros"). Nunca existe dado sem `usuario_id NOT NULL`: o seed não cria usuário "silencioso" fora do fluxo — ele **É** o fluxo, em transação única.
  - **1ª conta NÃO nasce no seed:** saldo inicial continua **ato do usuário** no onboarding (`POST /contas`); `db:seed:bulk` não cria dado fora do caso de uso — se `lancamento.conta_id` exige conta, a **FK resolve** contra a conta já criada no onboarding.
  - **`pnpm db:seed:bulk` = SÓ volume de lançamentos** (~10k para `db:explain`); **nunca cria usuário** (FK `usuario_id NOT NULL`).
  - **Condições do aval (Lex):** (a) senha do seed vem de **argumento/env — `SEED_SENHA`** (variável fixada pelo Thor em `SPEC-TECH.md` §6, registro de env), **recusada se vazia/ausente — PROIBIDO senha default hardcoded**; (b) `db:seed` é passo documentado **só do modo 3 (dev)**; produção continua boot → onboarding R8.
  - `ux_categoria_usuario_nome` torna o seed idempotente. A lista de categorias é da SPEC-PROD (Lex; candidatos em `Home.tsx:170`), não deste documento.

---

### 2.5 COMO DECIDIR-SE-LEX → ✅ DECIDIDA — DDL de `orcamento` (INC-13 / review-tech C9)

**Estado: ✅ DECIDIDA por produto (Lex, 29/09) — VARIANTE B APLICADA** no bloco P1 da §2.2 desta seção e na SPEC-TECH (`SPEC-TECH.md:864-869`, INC-13 atualizada). Resposta de integração emitida: `C9 ok: limite permanente por (usuario_id, categoria_id), sem ano/mes, ux_orcamento(usuario_id, categoria_id), tabela só na migração P1`.

**Decisão (Lex, 29/09):** o limite é **vigente/permanente por categoria** (R4, `SPEC-PROD.md:95,146` — "não instância por mês"); linha única por `(usuario_id, categoria_id)` com `limite_centavos` + `criado_em`/`atualizado_em`, **sem `ano`/`mes`**; índice `ux_orcamento(usuario_id, categoria_id)`; tabela nascendo **só na migração P1**. **Consequência aceita por produto e registrada em R4:** histórico não versiona o limite (julho é avaliado com o limite vigente hoje) — **proibido criar coluna de competência para "resolver" isso**; era justamente a instância por mês que a decisão recusou.

**Comparativo (registro histórico — Variante A SUPERADA pela decisão):**

| | Variante A — instância mensal (DDL original, SUPERADA) | Variante B — limite permanente (**ADOTADA**) |
|---|---|---|
| Granularidade | 1 linha por `(usuario_id, categoria_id, ano, mes)` | 1 linha por `(usuario_id, categoria_id)` |
| UNIQUE | `ux_orcamento_comp (usuario_id, categoria_id, ano, mes)` | `ux_orcamento (usuario_id, categoria_id)` |
| Aderência a `SPEC-PROD.md:95,146` | ❌ contradizia | ✅ literal (base da decisão do Lex) |
| Histórico de alterações de limite | implícito (linhas antigas ficavam) | **não versiona** — alterar = `UPDATE` (só `atualizado_em`); consequência **aceita por produto**; se um dia pedir histórico, vira tabela de vigências (adiativo) |
| Sem limite | linha ausente no mês (ambígua) | **linha ausente = fora do orçamento** — casa com "limite opcional" (`SPEC-PROD.md:95`) |
| Query R4 | JOIN por 3 chaves | JOIN em 2 chaves (`usuario_id, categoria_id`); realizado **continua por competência**, limite é fixo |
| Custo da troca | — | zero: tabela não existia em ambiente nenhum (só migração P1, ainda não escrita) |

**Aplicado nesta correção final:**
1. **§2.2:** bloco P1 substituído — sem `ano`/`mes`, sem os CHECKs de faixa, `ux_orcamento_comp` → `ux_orcamento`; nota ✅ DECIDIDA.
2. **`SPEC-TECH.md:864-869`:** mesma DDL substituída; INC-13 (`SPEC-TECH.md:61`) marcada RESOLVIDA — bloqueio review-tech C9 fecha.
3. **Query R4 (§3.2-b):** `limite_centavos` vem de `orcamento` por `(usuario_id, categoria_id)` (nenhum filtro de competência do lado do limite); `realizado` permanece por competência. Nenhuma linha da §4 muda; `db:explain` ganha caso **E8** (probe em `ux_orcamento`) quando a tabela nascer no P1.
4. **Escrita:** `PUT /limites/:categoriaId` = upsert `ON CONFLICT (usuario_id, categoria_id) DO UPDATE` — contrato nunca teve parâmetro de competência (Stark/Spidey), coerente com o modelo permanente; `DELETE` da linha = fora do orçamento, não é erro de domínio.

---

## 3. Consultas canônicas e bases de cálculo

### 3.1 Definições fixas (proibido misturar bases)

| Termo | Definição | Fonte |
|---|---|---|
| **pago** | `pago_em IS NOT NULL` | `rodada1-strange.md:27` |
| **pendente** | `pago_em IS NULL` | idem |
| **atrasado** | pendente **E** `data < :hoje` (relógio do servidor) — **conta como pendente** | Lex (ask Rodada 2, `rodada2-strange.md:48`) |
| **disponível (R1)** | base **pago** por conta (+ `saldo_inicial_centavos`) — reconcilia com o app do banco; atrasados **não** descontam daqui | Lex R1 + veredito Vision→Lex A4 ("alternativa b; alternativa a RECUSADA") |
| **projetado** | disponível + pendentes (dois números, Lex R1) | `rodada1-lex.md:43` |
| **comprometido (R4)** | base **pago + pendente** da competência; alerta de estouro é sobre comprometido | Lex (ask Rodada 2); `rodada2-strange.md:19,20` |
| **alerta de atrasados** | **global** (nunca por mês): `atrasadoDesde` = `MIN(data)` dos pendentes vencidos; atrasado de julho fica fora do realizado de setembro | veredito Vision→Lex A4 (Sala) |

### 3.2 Queries canônicas

**(a) Saldo disponível de uma conta** — base pago; transferência entra como `CASE` nos dois lados (índices `idx_lanc_conta_data` + `idx_lanc_destino`, MULTI-INDEX OR):

```sql
SELECT c.saldo_inicial_centavos + COALESCE(SUM(
         CASE
           WHEN l.tipo = 'entrada'                            THEN  l.valor_centavos
           WHEN l.tipo = 'saida'                              THEN -l.valor_centavos
           WHEN l.tipo = 'transferencia' AND l.conta_destino_id = c.id THEN  l.valor_centavos
           WHEN l.tipo = 'transferencia' AND l.conta_id         = c.id THEN -l.valor_centavos
         END), 0) AS disponivel_centavos
  FROM conta c
  LEFT JOIN lancamento l
    ON (l.conta_id = c.id OR l.conta_destino_id = c.id)
   AND l.usuario_id = :usuario_id
   AND l.pago_em IS NOT NULL
 WHERE c.id = :conta_id AND c.usuario_id = :usuario_id
 GROUP BY c.id, c.saldo_inicial_centavos;
```

*Projetado* = mesma query sem o filtro `pago_em IS NOT NULL`.

**(b) Realizado × orçamento (R4 — base comprometido, subtotal pago):**

```sql
SELECT categoria_id,
       SUM(valor_centavos)                                        AS comprometido_centavos,
       SUM(valor_centavos) FILTER (WHERE pago_em IS NOT NULL)     AS pago_centavos
  FROM lancamento
 WHERE usuario_id = :usuario_id
   AND tipo = 'saida'
   AND data >= :inicio_mes AND data <= :fim_mes                  -- 'YYYY-MM-01'..fim, comparacao de texto
 GROUP BY categoria_id;
```

(`FILTER` é portável: SQLite ≥ 3.30 e PostgreSQL ≥ 9.4 — `rodada2-strange.md:20`. Índice `(categoria_id, data)` cobre as duas bases; sem `strftime()` — `rodada1-strange.md:39`.)

**(c) Resumo `porStatus` da competência** (contrato: `GET /relatorios/resumo`, veredito Spidey→Stark A1; cards em `Home.tsx:151-161`):

```sql
SELECT
  SUM(valor_centavos) FILTER (WHERE pago_em IS NOT NULL)                          AS pago_centavos,
  SUM(valor_centavos) FILTER (WHERE pago_em IS NULL)                              AS pendente_centavos,  -- inclui atrasados
  SUM(valor_centavos) FILTER (WHERE pago_em IS NULL AND data < :hoje)             AS atrasado_centavos,  -- subconjunto
  COUNT(*) FILTER (WHERE pago_em IS NOT NULL)                                     AS qtd_pago,
  COUNT(*) FILTER (WHERE pago_em IS NULL)                                         AS qtd_pendente,
  COUNT(*) FILTER (WHERE pago_em IS NULL AND data < :hoje)                        AS qtd_atrasado
  FROM lancamento
 WHERE usuario_id = :usuario_id AND tipo = 'saida'
   AND data >= :inicio_mes AND data <= :fim_mes;
-- +, no MESMO endpoint (escopo GLOBAL, sem filtro de competencia — veredito Lex A4):
SELECT MIN(data) FROM lancamento
 WHERE usuario_id = :usuario_id AND pago_em IS NULL AND data < :hoje;            -- atrasadoDesde
```

Invariantes: `pago + pendente = comprometido`; `atrasado ⊆ pendente`; alerta global de atrasados = SPEC-PROD (Lex).

**(d) Lista de lançamentos** (contrato: `GET /lancamentos`, veredito Spidey→Stark A2 — vocabulário fixo):

```sql
SELECT ... FROM lancamento
 WHERE usuario_id = :usuario_id
   AND (:status IS NULL OR (:status = 'pendente' AND pago_em IS NULL))   -- enum Zod, 'pendente' nunca 'aberto'
 ORDER BY data DESC, id DESC          -- default data_desc; variantes data_asc|data_desc via :order
 LIMIT :pageSize OFFSET :offset;
```

Variação `?status=pendente&order=data_asc&pageSize=3` = card "Próximos vencimentos" (veredito Stark→Spidey A1, alternativa b). A ordem `(data, id)` é satisfeita por varredura reversa do índice `(usuario_id, data)` no SQLite (o rowid é o desempate implícito da folha do índice).

**(e) Dedup idempotente** (importação fase 2 / fatura P1 — `rodada1-strange.md:64`):

```sql
INSERT INTO lancamento (..., usuario_id, ..., chave_dedup, ...)
VALUES (...)
ON CONFLICT (usuario_id, chave_dedup) WHERE chave_dedup IS NOT NULL
DO NOTHING;   -- alvo parcial: declarar o predicado igual ao indice (SQLite e PostgreSQL aceitam)
```

---

## 4. Índices × asserções EXPLAIN (`pnpm db:explain`)

A spec guarda a **asserção** (query canônica + índice esperado); a **prova executável** é o script. Veredito Thor A3: "EXPLAIN colado envelhece" — aceito; recusa registrada: a asserção **não sai da spec**, sem ela o script não tem expected value (`rodada3-strange.md` §2, Defesa A3).

| # | Query canônica | Índice esperado | Asserção (SQLite `EXPLAIN QUERY PLAN`) |
|---|---|---|---|
| E1 | Saldo por conta (§3.2-a) | `idx_lanc_conta_data` + `idx_lanc_destino` | plano contém `MULTI-INDEX OR` com os dois índices; **nunca** `SCAN lancamento` |
| E2 | Realizado por categoria (§3.2-b) | `idx_lanc_categoria_data` | `USING INDEX idx_lanc_categoria_data` |
| E3 | `porStatus` da competência (§3.2-c) | `idx_lanc_usuario_data` | `USING INDEX idx_lanc_usuario_data` (faixa `data`, `pago_em` residual) |
| E4 | `atrasadoDesde` global (§3.2-c) | `idx_lanc_usuario_data` | `USING INDEX idx_lanc_usuario_data` (range `data < :hoje`) |
| E5 | Lista do mês / próximos vencimentos (§3.2-d) | `idx_lanc_usuario_data` | `USING INDEX idx_lanc_usuario_data`; ordenação por varredura reversa do índice |
| E6 | "A vencer" por conta | `idx_lanc_aberto` | `USING INDEX idx_lanc_aberto` (índice parcial `pago_em IS NULL`) |
| E7 | Upsert de dedup (§3.2-e) | `ux_lanc_dedup` | plano de escrita cita `ux_lanc_dedup` (probe no índice parcial) |

**Script `pnpm db:explain`** (autoria: este assento; inventário: Vision — D2, `rodada2-strange.md:49`): seed sintético ~10k lançamentos (~3 anos de família), roda **dentro do container do perfil prod-like** (versão do SQLite = a de produção), compara cada plano contra a §4; desvio → **exit ≠ 0**. Nunca roda no host como prova da spec (versão/plano divergem — é o mesmo defeito que recusei no EXPLAIN estático).

---

## 5. Migração e rollback

### 5.1 Runner

- Arquivos `migrations/sqlite/NNNN_descricao.sql`, numerados, ordem lexical; **dono: este assento** (`rodada1-strange.md:45`).
- `pnpm db:migrate` = script TS próprio (~60 linhas; sem Knex/Prisma — `rodada1-strange.md:46`), mora no adaptador de infra (nunca vaza para domínio/uso; `rodada1-strange.md:45`).
- Para cada pendente: confere `checksum` sha256 do arquivo gravado — **divergiu do disco = aborta** (arquivo editado pós-aplicação nunca é "absorvido" em silêncio).
- Ordem de cada execução (ciclo consolidado):

```
1. SELECT dos pendentes + conferência de checksum dos já aplicados
2. PRAGMA integrity_check          → ≠ "ok"  ⇒ ABORTA (nada de DDL sobre banco suspeito)
3. VACUUM INTO $BACKUP_DIR/<db>-NNNN-<timestamp>.db  → erro ⇒ ABORTA (DDL não roda)
     retenção: mantém os 5 snapshots mais recentes (prune com log)
     -- a flag -- @destructive NÃO gateia o snapshot: ela marca a classe de plano de
     -- volta obrigatório (down + expand–migrate–contract), ver §5.2
4. BEGIN → executa o SQL → INSERT schema_migrations → COMMIT
   erro em qualquer passo ⇒ ROLLBACK + exit ≠ 0 (o one-shot derruba o up — §5.3)
```

- Fontes: `sqlite.org/pragma.html` (integrity_check), `sqlite.org/lang_vacuum.html` (`VACUUM INTO` — o alvo **não pode existir**, por isso timestamp no nome), `sqlite.org/lang_transaction.html`.

### 5.2 Classificação e planos de volta (nenhuma migração sem dois caminhos escritos)

| Classe | Exemplos | Plano de volta |
|---|---|---|
| **Aditiva** | `CREATE TABLE/INDEX`, `ADD COLUMN` | `NNNN_down.sql` obrigatório no mesmo PR (`rodada1-strange.md:51`); restore do down = comandos documentados |
| **`-- @destructive`** | `DROP`, troca de tipo, mudança de constraint | Snapshot `VACUUM INTO` obrigatório (§5.1) **e** viaje só no padrão **expand–migrate–contract** (Fowler, martinfowler.com/bliki/ParallelChange.html): expand em paralelo → backfill/duplo-write → contract remove a antiga só depois de provada (`rodada1-strange.md:51`) |
| **Rebuild de constraint/tipo** | SQLite só faz RENAME/ADD/DROP COLUMN direto | rebuild de 12 passos (`sqlite.org/lang_altertable.html`); por isso CHECKs mínimos desde a 1 (`rodada1-strange.md:52`); `ADD COLUMN ... REFERENCES` exige `DEFAULT NULL` |

**Backup frame (fecha a divergência com `spec-tech-thor.md` §4.4 — vereditos A1 e D1 da Sala):** `VACUUM INTO` roda **antes de TODA migração** — meu RECUSA do corte "só destrutiva" foi aceita pelo Thor (`rodada3-strange.md` §2 Defesa A1; `spec-tech-thor.md` §4.4: "recusa aceita → snapshot antes de toda migração"); a flag `-- @destructive` permanece como **classe obrigatória de plano de volta** (down + expand–migrate–contract), não como gate do snapshot. `pnpm db:backup` (runbook do Thor, `rodada1-thor.md:27`) cobre snapshot sob demanda. `BACKUP_DIR` (absoluto, validado no boot):
- **prod-like:** bind `./backups` no host montado em `/backups` **só no serviço `db`**; `.gitignore` + `.dockerignore` (dado financeiro não versiona nem vai para imagem); sobrevive ao `down -v` — bind não é volume destruível, e nenhum script apaga `backups/` (`spec-tech-thor.md` §4.4-5);
- **dev (host):** o mesmo `<repo>/backups/` — **uma regra só nos dois modos**; named volume `orcamento_backups` descartado na integração (veredito D1 do Thor: destino `./backups/` host).
- Restore = parar app → trocar arquivo → subir → `integrity_check` (**restore drill** é item de aceite, §9).

### 5.3 Orquestração (vereditos Thor A2/A3)

- **Prod-like = default do compose:** `docker compose up --build --wait` sobe `api+web+db` (diretriz literal da regra da casa).
  - serviço `db` = **one-shot** (`command: pnpm db:migrate`) → `api: depends_on: db: condition: service_completed_successfully` → `web: depends_on: api: condition: service_healthy` (Docker Docs, compose conditions). Migração falhou ⇒ `up` sai com exit ≠ 0 — erro de release barulhento, nunca crash-loop calado (é o corte do ataque A2 do Thor, aceito).
- **Dev P0 = inteiro no host** (`pnpm dev` roda API+Vite+arquivo SQLite no host — corte A3 aceito com as condições do Thor): o `pnpm dev` chama o **mesmo** `pnpm db:migrate` antes do watch — **uma fonte, dois gatilhos** (`rodada1-strange.md:60`). Sem container no dev: writer único fecha por física, caveat de bind/WAL cai junto.
- Nenhuma migração roda dentro do processo da aplicação (12-factor V, `12factor.net/build-release-run` — minha fonte em `rodada1-strange.md:88`).

---

## 6. Integridade em runtime (connection factory)

Tudo no **primeiro bloco de cada conexão**, dentro do adaptador SQLite (`rodada1-strange.md:55`):

```sql
PRAGMA foreign_keys = ON;      -- SQLite nasce com FK DESLIGADA, por conexão (sqlite.org/foreignkeys.html)
PRAGMA journal_mode = WAL;     -- leitura concorrente + durabilidade (sqlite.org/wal.html)
PRAGMA busy_timeout = 5000;
PRAGMA synchronous = NORMAL;   -- recomendado em WAL (mesma fonte)
```

- **Assert de boot (fail-fast):** logo após, `PRAGMA foreign_keys` deve voltar `1`; ≠ 1 ⇒ **aborta o start** (composition root, nunca por request). É **check privado do adaptador de dados** — critério de aceite de boot desta SPEC-TECH; autoria da prova = este assento, inventário = Vision (D2 fechada, `rodada2-strange.md:49`); **Stark aplica o mesmo assert em `/healthz/ready`** (idem). ADR da SPEC-TECH, fonte sqlite.org/foreignkeys.html.
- **`DATABASE_URL` absoluto (D14):** dev host = `file:<repo>/data/app.db`; prod-like = `file:/data/app.db` (named volume `orcamento_data`). O adaptador **recusa path relativo** no boot (mesma mecânica do assert acima — veredito Thor A4). `.env.example` documenta o formato; `.env` (git-ignorado) traz o path absoluto da máquina; `TZ=America/Sao_Paulo` documentado para o relógio de "hoje".
- **Escritor único:** assegurado pela topologia (§5.3), não por disciplina. Driver síncrono (`better-sqlite3`) embrulhado no adaptador — portas 100% `Promise` (`rodada2-strange.md:12`).

---

## 7. Caminho Postgres futuro

### 7.1 Hook de dialeto (síntese do confronto A4)

- O runner lê o scheme do `DATABASE_URL` (`file:`/`sqlite` × `postgres:`/`pg`) e escolhe `migrations/<dialeto>/NNNN_*.sql` — **~5 linhas** de custo hoje.
- P0: existe só `migrations/sqlite/`. **`migrations/postgres/` nasce quando `postgres:17` entrar de fato no compose** (com one-shot de migração e healthcheck) — recusa do Thor ao meu "espelho desde a migração 1" foi aceita por mim: DDL que nunca roda é a mesma prova morta do EXPLAIN estático (`rodada3-strange.md` §3, A4).
- **ADR obrigatório no dia do swap**, autoria Thor (compromisso do veredito dele): a promessa corrigida é "o **código da aplicação** não muda; driver + adaptador + **DDL das migrações** trocam junto" (12-factor IV garante a troca do *recurso* por config, não DDL idêntico — `12factor.net/backing-services`).

### 7.2 O que muda de verdade (mapa)

| Elemento | SQLite (P0) | PostgreSQL | Nota |
|---|---|---|---|
| PK | `INTEGER PRIMARY KEY` | `INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY` | `rodada1-strange.md:16`; postgresql.org/datatype-numeric.html |
| Centavos | `INTEGER` | `INTEGER` (teto 2^31−1 centavos ≈ R$ 21,4 mi por conta — ampla; `BIGINT` se um dia precisar, é aditiva no PG, 12-step no SQLite) | `rodada1-strange.md:5` |
| Datas | `TEXT` ISO | `TEXT` ISO — permanece (comparação lexicográfica idêntica); evolução para `date`/`timestamptz` = ADR à parte, não bloqueia o swap | `rodada1-strange.md:5` |
| `CHECK` / índice parcial / `FILTER` / `ON CONFLICT` | ✓ | ✓ (PG ≥ 9.4 FILTER, ≥ 9.5 ON CONFLICT) | sintaxe idêntica no subset |
| PRAGMAs | connection factory + assert | **não existem** — FK é sempre ativa; assert de boot condiciona ao dialeto | `rodada1-strange.md:56` |
| Ordenação `(data, id)` | varredura reversa do índice (rowid implícito) | se a paginação exigir plano perfeito: índice composto `(usuario_id, data, id)` — registrado como ajuste do checklist, não surpresa | divergência documentada agora |

### 7.3 Checklist de swap (execução única, ordem fixa)

1. `postgres:17` + volume + `healthcheck` no compose (Thor); 2. `DATABASE_URL` absoluto `postgres://...` (D14 mantida); 3. `pnpm db:migrate` aplica `migrations/postgres/`; 4. adaptador de repositório troca de driver — **portas idênticas, domínio intocado** (fronteiras Vision); 5. `pnpm db:seed` = **reuso do caso de uso de primeiro-acesso** (usuário + categorias na transação única — INC-7; 1ª conta é ato do onboarding, fora do seed); 6. `pnpm db:explain` na variante PG (saída `using <idx>`); 7. smoke das queries (a)-(e) + checagem de violações de FK. Tudo é troca por config + adaptador: 12-factor IV.

---

## 8. Ban list portável (vai na SPEC-TECH como regra de escrita de código e de migração)

| Proibido | Por quê | Alternativa | Fonte |
|---|---|---|---|
| `strftime()/date()/julianday()` em query | funções do SQLite; migração dobra código | comparação de string ISO (`>=`/`<=`) — indexável e idêntica nos dois SGBDs | `rodada1-strange.md:39,92` |
| `INTEGER PRIMARY KEY AUTOINCREMENT` | monstros de semântica + sequence extra | `INTEGER PRIMARY KEY` comum | sqlite.org/lang_autoinc.html |
| `INSERT OR REPLACE` | apaga e reinsere (dispara FK/cascade, perde audit) | `INSERT ... ON CONFLICT DO UPDATE/DO NOTHING` | sqlite.org/lang_upsert.html |
| `rowid`/`oid` explícito | dependência física | PK declarada | sqlite.org/datatype3.html |
| `lower()`, `LIKE`, `COLLATE NOCASE` para busca pt-BR | ASCII-only: "Café" ≠ "café" em fold | normalização NFKC+lower **no domínio** ao gravar/buscar | `rodada1-strange.md:92` |
| `GLOB`, `RANDOM()`, `CURRENT_TIMESTAMP` | exclusivos ou relógio errado | domínio/`crypto` + relógio do servidor | 12factor.net/config |
| `PRAGMA` fora do adaptador | config de conexão, não SQL de domínio | connection factory (§6) | `rodada2-strange.md:59` |
| `DDL` fora do runner | sem checksum, sem registro, sem plano de volta | `pnpm db:migrate` | §5 |
| Tabela `fatura` / enum `status` de 3 estados / saldo coluna | duplicam fonte (ver §2.3-5, §2.4) | derivar na leitura | `rodada1-strange.md:27,21` |

---

## 9. Provas mecânicas (formato do inventário: artefato → comando → saída esperada — dono Vision)

| # | Artefato | Comando | Saída esperada |
|---|---|---|---|
| P1 | runner | `pnpm db:migrate` (2×) | 1ª: aplica 0001, exit 0, `schema_migrations` = 1 linha; 2ª: "nenhuma pendente", exit 0 |
| P2 | checksum | editar um NNNN já aplicado e rodar de novo | **aborta** com erro de checksum (exit ≠ 0) |
| P3 | integridade | rodar contra arquivo corrompido/truncado | `integrity_check` ≠ ok ⇒ aborta **antes** do DDL, zero snapshots gravados |
| P4 | rollback de migração | `pnpm db:migrate` (6×) | snapshot `app-NNNN-<ts>.db` criado em `BACKUP_DIR` **em toda rodada**; após 6 execuções só **5** sobrevivem (prune logado) |
| P5 | restore drill | restaurar snapshot em arquivo temporário + `pnpm db:check` | `integrity_check` = ok; dados do momento do snapshot presentes |
| P6 | asserções de índice | `pnpm db:explain` (container prod-like, seed 10k) | exit 0; E1–E7 conforme §4; qualquer `SCAN lancamento` ⇒ exit ≠ 0 |
| P7 | assert de boot | subir app com `PRAGMA foreign_keys=0` forçado | processo **aborta** antes de aceitar request; `/healthz/ready` idem (Stark) |
| P8 | caminho absoluto | `DATABASE_URL=file:./data/app.db` | boot **aborta** (fail-fast do adaptador) |
| P9 | dedup | 2 inserts com o mesmo `chave_dedup` (2ª via upsert) | 1 linha; índice parcial único prova o comportamento |
| P10 | migração one-shot | `docker compose up --wait` com NNNN inválida | exit ≠ 0 do `up`; `api` **nunca** sobe (`service_completed_successfully`) |

---

## 10. Mudanças sobre as rodadas (registro honesto para a integração)

| # | Nas rodadas 1-2 | Consolidado aqui | Fonte do veredito |
|---|---|---|---|
| M1 | `VACUUM INTO` antes de **cada** migração (`rodada1-strange.md:50`, `rodada2-strange.md:29`) | **mantido: antes de TODA migração** + retenção **5** + destino bind `./backups` no host. Correção de registro: a "moldura Thor (VACUUM só destrutiva, retenção 3, named volume)" que eu citei vinha apenas da instrução da Rodada 4 ao meu assento e **não consta em Sala nem em `briefing.md`/`pauta.md`** (grep negativo, conferido na integração); o registro formal é o **veredito A1 na Sala** + `spec-tech-thor.md` §4.4, onde o Thor aceita minha recusa do corte "só destrutiva" — a instrução foi redigida com base no corte que o próprio Thor depois retirou | veredito A1 (Sala); `spec-tech-thor.md` §4.4 |
| M2 | destino `migrations/backups/` dentro do repo (`rodada1-strange.md:50`) | bind `<repo>/backups` no host com `.gitignore`+`.dockerignore` (fora de versionamento e build context); named volume `external: true` **descartado** — veredito D1 do Thor fixa `./backups/` host | vereditos A1/D1 (Sala); `spec-tech-thor.md` §4.4 |
| M3 | retenção: "últimos 5" (minha defesa A1), "3" na instrução da Rodada 4 | **5** — convergido com `spec-tech-thor.md` §4.4 ("número do veredito A1") | veredito A1 (Sala) + §4.4 do Thor |
| M4 | `DATABASE_URL` relativa `file:./data/app.db` (`rodada1-strange.md:59`) | **absoluta** + fail-fast no boot | veredito Thor A4 |
| M5 | migração no `command:` do serviço `api` (`rodada1-strange.md:60`) | serviço **one-shot** `db` + `service_completed_successfully` | veredito Thor A2 (ACEITO integral) |
| M6 | EXPLAIN anexado à spec como output (`rodada1-strange.md:41`) | spec anexa **asserção**; prova = `pnpm db:explain` executável | veredito Thor A3 (aceito com a ressalva da asserção) |
| M7 | proveniência aceita no input da API (`rodada1-strange.md:63`, `rodada2-strange.md:30`) | `fonte` sim (default `'manual'`); **`chave_dedup`/`importacao_id` server-only** (400 strict; "aceitar e ignorar" recusado) | veredito Spidey→Stark A3 |
| M8 | meu voto: `migrations/postgres/` espelho desde a 1 (A4-a) | recusado por Thor e **concedido**: hook de dialeto + diretório PG só com PG real + ADR | veredito Thor A4 |
| M9 | D3' (rodada 2): pagamento de fatura = transferência + `chave_dedup` no P0 | confirmado, com corte: **P0 sem fluxo de fatura** (cartão = P1); chave gerada no servidor quando o fluxo nascer | veredito Spidey→Stark A3 |
| M10 | não coberto pelas minhas rodadas 1-2 | `porStatus {pago,pendente,atrasado} + atrasadoDesde` entram no inventário de queries (§3.2-c); vocabulário `status=pendente`/`order` fixado (§3.2-d); alerta **global** de atrasados = SPEC-PROD | vereditos Spidey→Stark A1/A2 e Vision→Lex A4 |
| M11 | DDL P1 `orcamento` com `ano`/`mes` (`ux_orcamento_comp`) — §2.2 original, integrada em `SPEC-TECH.md:864-869` | **limite permanente:** linha única `(usuario_id, categoria_id)` com `limite_centavos` + timestamps, **sem competência**, índice `ux_orcamento`; tabela só na migração P1; histórico não versiona o limite (aceito por produto; coluna de competência proibida) | decisão do Lex 29/09 (C9/INC-13); `SPEC-PROD.md:95,146`; §2.5 desta seção |
| M12 | §2.4 dizia só "dados criados no fluxo", sem definir quem é o `db:seed` (INC-7 aberta desde o review-tech) | `pnpm db:seed` = **reuso do caso de uso de primeiro-acesso** (transação única usuário + categorias; `configurado=true` e `GET /categorias` na mesma transação — C11); `db:seed:bulk` = **só volume** p/ `db:explain`, nunca cria usuário; **1ª conta fora do seed**; senha de arg/env (vazia = erro, default hardcoded proibido); seed = passo documentado **só do modo 3 (dev)**, produção = boot → onboarding R8 | INC-7 fechada por Lex pós-conselho 29/09 (`SPEC-PROD.md:135`); base do integrador ratificada; Spidey sem divergência; §2.4 desta seção |

**Divergências minhas que permanecem (nenhuma bloqueante):** nenhuma. Os 4 ataques que recebi foram aceitos com nuance (defesa em `rodada3-strange.md` §2) e meus 4 ataques ao Thor fecharam como síntese (§3 do mesmo arquivo). Zero itens em aberto para o usuário neste par (Sala de Confronto, fechamentos).

---

## 11. Fontes

**Documentação técnica**
- SQLite — Data Types (datatype3.html) · URI Filenames (uri.html) · Foreign Keys (foreignkeys.html) · WAL (wal.html) · VACUUM / `VACUUM INTO` (lang_vacuum.html) · ALTER TABLE 12 passos (lang_altertable.html) · PRAGMA (pragma.html) · EXPLAIN (lang_explain.html) · UPSERT (lang_upsert.html) · AUTOINCREMENT (lang_autoinc.html) · Transactions (lang_transaction.html) — sqlite.org
- PostgreSQL — Numeric Types / IDENTITY (postgresql.org/datatype-numeric.html)
- Twelve-Factor App — III Config (12factor.net/config) · IV Backing services (12factor.net/backing-services) · V Build, release, run (12factor.net/build-release-run) · X Dev/prod parity (12factor.net/dev-prod-parity)
- Docker Docs — Compose `depends_on` conditions (docs.docker.com/reference/compose-file/services) · Volumes (docs.docker.com/engine/storage/volumes) · Dockerfile best practices (docs.docker.com/build/building/best-practices)
- OWASP Cheat Sheet Series — Password Storage (cheatsheetseries.owasp.org/project-password-storage/) e Session Management (cheatsheetseries.owasp.org/cheatsheets/session_management/) — contrato de hash/cookie do Stark (`rodada1-stark.md:78`)

**Engenharia de projeto**
- Martin Fowler — *Parallel Change* / Expand and Migrate (martinfowler.com/bliki/ParallelChange.html) · *YAGNI* (martinfowler.com/bliki/Yagni.html)
- Nygard & Cunningham — *Documenting Architecture Decisions* (2011) — ADR do swap de dialeto (§7.1)

**Sessão 0007** — `briefing.md` (:22 OFX adiado, :26 sem CI, :30 proveniência não adiada) · `rodada{1,2,3}-strange.md` · vereditos da nota canvas "Sala de Confronto" · respostas de pares citadas inline (`rodada2-lex.md`, `rodada2-stark.md`, `rodada2-thor.md`, `rodada2-vision.md`).
