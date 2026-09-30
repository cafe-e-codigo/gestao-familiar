-- migrations/queries/q04_atrasados_globais.sql
-- SPEC-TECH III §3.2-(c) — atrasadosGlobais {totalCents, desde} (veredito Lex A4).
-- ESCOPO GLOBAL: sem filtro de competencia e SEM filtro de tipo (espelha SPEC-PROD §2.1;
-- INC-14). Indice cobrindo: idx_lanc_usuario_data (assercao E4: range data < :hoje).
SELECT MIN(data) AS desde, SUM(valor_centavos) AS total_centavos FROM lancamento
 WHERE usuario_id = :usuario_id AND pago_em IS NULL AND data < :hoje;
