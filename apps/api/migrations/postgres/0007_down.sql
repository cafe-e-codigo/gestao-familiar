-- migrations/postgres/0007_down.sql
-- Reversão de 0007_assistente_ia.sql.

DROP TABLE IF EXISTS ia_auditoria;
DROP TABLE IF EXISTS ia_proposta_hitl;
DROP TABLE IF EXISTS ia_mensagem;
DROP TABLE IF EXISTS ia_conversa;
