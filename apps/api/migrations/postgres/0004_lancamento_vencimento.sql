-- migrations/postgres/0004_lancamento_vencimento.sql
-- Data de vencimento separada da data de lançamento para lançamentos manuais.
-- Classe: ADITIVA (plano de volta em 0004_down.sql).

ALTER TABLE lancamento
  ADD COLUMN data_vencimento TEXT NULL
  CHECK (data_vencimento IS NULL OR data_vencimento LIKE '____-__-__');

UPDATE lancamento
   SET data_vencimento = data
 WHERE cartao_id IS NULL AND data_vencimento IS NULL;
