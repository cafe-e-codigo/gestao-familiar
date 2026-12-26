-- migrations/postgres/0002_down.sql
DROP INDEX IF EXISTS idx_lanc_cartao_aberto;
DROP INDEX IF EXISTS idx_lanc_cartao_fatura;

ALTER TABLE lancamento DROP COLUMN IF EXISTS parcela_total;
ALTER TABLE lancamento DROP COLUMN IF EXISTS parcela_atual;
ALTER TABLE lancamento DROP COLUMN IF EXISTS fatura_competencia;
ALTER TABLE lancamento DROP COLUMN IF EXISTS cartao_id;

DROP TABLE IF EXISTS cartao;
