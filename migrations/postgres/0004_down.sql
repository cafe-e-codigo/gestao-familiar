-- migrations/postgres/0004_down.sql
ALTER TABLE lancamento DROP COLUMN IF EXISTS data_vencimento;
