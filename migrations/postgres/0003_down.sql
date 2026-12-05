-- migrations/postgres/0003_down.sql
ALTER TABLE lancamento DROP COLUMN IF EXISTS cartao_final;
ALTER TABLE lancamento DROP COLUMN IF EXISTS cartao_tipo;
ALTER TABLE lancamento DROP COLUMN IF EXISTS fatura_vencimento;
