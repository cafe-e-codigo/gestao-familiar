-- migrations/postgres/0003_fatura_metadados.sql
-- Vencimento real por fatura + tipo/final do cartão (físico/virtual) por item.
-- Classe: ADITIVA (plano de volta em 0003_down.sql).

ALTER TABLE cartao ALTER COLUMN dia_vencimento DROP NOT NULL;

ALTER TABLE lancamento ADD COLUMN fatura_vencimento TEXT NULL;
ALTER TABLE lancamento ADD COLUMN cartao_tipo TEXT NULL;
ALTER TABLE lancamento ADD COLUMN cartao_final TEXT NULL;
