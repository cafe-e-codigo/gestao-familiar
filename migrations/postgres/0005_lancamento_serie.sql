-- migrations/postgres/0005_lancamento_serie.sql
-- Identificador de série para lançamentos recorrentes e parcelados.
-- Classe: ADITIVA (plano de volta em 0005_down.sql).

ALTER TABLE lancamento ADD COLUMN serie_id TEXT NULL;

CREATE INDEX idx_lanc_usuario_serie
  ON lancamento(usuario_id, serie_id)
  WHERE serie_id IS NOT NULL;
