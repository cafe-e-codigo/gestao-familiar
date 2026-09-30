-- migrations/queries/q02_realizado_por_categoria.sql
-- SPEC-TECH III §3.2-(b) — Realizado x orcamento (R4, base COMPROMETIDO, subtotal pago).
-- Indices cobrindo: idx_lanc_categoria_data (assercao E2: USING INDEX idx_lanc_categoria_data).
-- FILTER e portavel (SQLite >= 3.30, PostgreSQL >= 9.4) — III §3.2-b.
SELECT categoria_id,
       SUM(valor_centavos)                                        AS comprometido_centavos,
       SUM(valor_centavos) FILTER (WHERE pago_em IS NOT NULL)     AS pago_centavos
  FROM lancamento
 WHERE usuario_id = :usuario_id
   AND tipo = 'saida'
   AND data >= :inicio_mes AND data <= :fim_mes                  -- 'YYYY-MM-01'..fim, comparacao de texto
 GROUP BY categoria_id;
