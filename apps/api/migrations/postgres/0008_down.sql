-- migrations/postgres/0008_down.sql
DROP INDEX IF EXISTS ux_conta_usuario_principal;
ALTER TABLE conta DROP COLUMN IF EXISTS principal;
