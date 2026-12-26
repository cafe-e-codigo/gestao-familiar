-- migrations/postgres/0006_radar_fontes_importacao.sql
-- Metadados de origem e competência na importação + flag mensal em conta para o Radar Financeiro.
-- Classe: ADITIVA (plano de volta em 0006_down.sql).

ALTER TABLE importacao ADD COLUMN conta_id INTEGER NULL REFERENCES conta(id);
ALTER TABLE importacao ADD COLUMN cartao_id INTEGER NULL REFERENCES cartao(id);
ALTER TABLE importacao ADD COLUMN competencia TEXT NULL CHECK (competencia IS NULL OR competencia LIKE '____-__');

ALTER TABLE conta ADD COLUMN importacao_mensal BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX idx_importacao_usuario_cartao_comp
  ON importacao(usuario_id, cartao_id, competencia)
  WHERE cartao_id IS NOT NULL AND competencia IS NOT NULL;

CREATE INDEX idx_importacao_usuario_conta_comp
  ON importacao(usuario_id, conta_id, competencia)
  WHERE conta_id IS NOT NULL AND competencia IS NOT NULL;
