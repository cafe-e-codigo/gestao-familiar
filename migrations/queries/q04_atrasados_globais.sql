-- migrations/queries/q04_atrasados_globais.sql
-- SPEC-TECH III §3.2-(c) — atrasadosGlobais {totalCents, desde} (veredito Lex A4).
-- ESCOPO GLOBAL: sem filtro de competencia e SEM filtro de tipo (espelha SPEC-PROD §2.1;
-- INC-14). Alinhado com EXPR_DATA_EFETIVA de src/adapters/persistence/repositorios.ts.
WITH efetivos AS (
  SELECT l.valor_centavos,
         l.pago_em,
         CASE
           WHEN l.pago_em IS NOT NULL THEN
             TO_CHAR((l.pago_em::timestamptz AT TIME ZONE 'America/Sao_Paulo'), 'YYYY-MM-DD')
           WHEN l.cartao_id IS NOT NULL AND l.fatura_competencia IS NOT NULL THEN
             COALESCE(
               l.fatura_vencimento,
               l.fatura_competencia || '-' || LPAD(
                 EXTRACT(DAY FROM (TO_DATE(l.fatura_competencia || '-01', 'YYYY-MM-DD') + INTERVAL '1 month - 1 day'))::int::text,
                 2,
                 '0'
               )
             )
           ELSE COALESCE(l.data_vencimento, l.data)
         END AS data_efetiva
    FROM lancamento l
   WHERE l.usuario_id = :usuario_id
)
SELECT MIN(data_efetiva) AS desde,
       SUM(valor_centavos) AS total_centavos
  FROM efetivos
 WHERE pago_em IS NULL
   AND data_efetiva < :hoje;
