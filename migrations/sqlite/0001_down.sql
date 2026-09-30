-- migrations/sqlite/0001_down.sql
-- Plano de volta da 0001 (classe ADITIVA — SPEC-TECH III §5.2: NNNN_down.sql obrigatorio
-- no mesmo PR). Reverte o DDL na ordem inversa da criacao; os indices criados junto de
-- cada tabela descem com o DROP TABLE. Rollback aqui perde o que a 0001 criou — restore
-- de dado vive no snapshot VACUUM INTO do runner (III §5.1), nao neste arquivo.
DROP TABLE IF EXISTS lancamento;
DROP TABLE IF EXISTS importacao;
DROP TABLE IF EXISTS categoria;
DROP TABLE IF EXISTS conta;
DROP TABLE IF EXISTS sessao;
DROP TABLE IF EXISTS usuario;
