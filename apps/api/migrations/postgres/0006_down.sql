-- migrations/postgres/0006_down.sql
-- Reversão de 0006_radar_fontes_importacao.sql.

DROP INDEX IF EXISTS idx_importacao_usuario_conta_comp;
DROP INDEX IF EXISTS idx_importacao_usuario_cartao_comp;

ALTER TABLE conta DROP COLUMN IF EXISTS importacao_mensal;

ALTER TABLE importacao DROP COLUMN IF EXISTS competencia;
ALTER TABLE importacao DROP COLUMN IF EXISTS cartao_id;
ALTER TABLE importacao DROP COLUMN IF EXISTS conta_id;
