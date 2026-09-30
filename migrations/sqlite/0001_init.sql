-- migrations/sqlite/0001_init.sql
-- Tipos e padrões: INTEGER centavos | TEXT ISO | PK rowid | nada de AUTOINCREMENT.
-- Timestampos = ISO-8601 UTC ...Z gerados pela aplicacao.
-- Fonte: SPEC-TECH Seção III §2.2 (DDL P0 — SQLite no subconjunto portável).
-- Classe: ADITIVA (SPEC-TECH III §5.2) — plano de volta em 0001_down.sql.
-- Tabela orcamento NAO nasce aqui (INC-13: so na migracao P1).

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
