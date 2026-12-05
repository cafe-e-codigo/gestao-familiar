-- migrations/postgres/0005_down.sql
-- Reversão da 0005_lancamento_serie.sql.

DROP INDEX IF EXISTS idx_lanc_usuario_serie;
ALTER TABLE lancamento DROP COLUMN IF EXISTS serie_id;
