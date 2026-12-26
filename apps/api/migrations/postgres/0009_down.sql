-- migrations/postgres/0009_down.sql
-- Reversão de 0009_carteira_investimentos.sql.

DROP TABLE IF EXISTS serie_mercado_diaria;
DROP TABLE IF EXISTS operacao_investimento;
DROP TABLE IF EXISTS ativo_carteira;
