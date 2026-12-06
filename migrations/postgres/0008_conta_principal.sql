-- migrations/postgres/0008_conta_principal.sql
-- Marcação de conta principal por usuário (padrão da Visão Geral).
-- Classe: ADITIVA (plano de volta em 0008_down.sql).

ALTER TABLE conta ADD COLUMN principal BOOLEAN NOT NULL DEFAULT FALSE;

CREATE UNIQUE INDEX ux_conta_usuario_principal
  ON conta(usuario_id)
  WHERE principal = TRUE;

UPDATE conta c
   SET principal = TRUE
 WHERE c.id = (SELECT MIN(c2.id) FROM conta c2 WHERE c2.usuario_id = c.usuario_id)
   AND NOT EXISTS (
     SELECT 1 FROM conta c3 WHERE c3.usuario_id = c.usuario_id AND c3.principal = TRUE
   );
