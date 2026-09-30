-- migrations/queries/q03_resumo_competencia.sql
-- SPEC-TECH III §3.2-(c) — Resumo porStatus da competencia (GET /relatorios/resumo).
-- Indices cobrindo: idx_lanc_usuario_data (assercoes E3 e E4).
-- Invariantes: pago + pendente = comprometido; atrasado SUBCONJUNTO de pendente.
-- DUAS BASES declaradas (III §3.1): esta query = por competencia + tipo='saida' (cards, G2);
-- a segunda = atrasadosGlobais GLOBAL (qualquer tipo, alerta R1a) — ver q04.
SELECT
  SUM(valor_centavos) FILTER (WHERE pago_em IS NOT NULL)                          AS pago_centavos,
  SUM(valor_centavos) FILTER (WHERE pago_em IS NULL)                              AS pendente_centavos,  -- inclui atrasados
  SUM(valor_centavos) FILTER (WHERE pago_em IS NULL AND data < :hoje)             AS atrasado_centavos,  -- subconjunto
  COUNT(*) FILTER (WHERE pago_em IS NOT NULL)                                     AS qtd_pago,
  COUNT(*) FILTER (WHERE pago_em IS NULL)                                         AS qtd_pendente,
  COUNT(*) FILTER (WHERE pago_em IS NULL AND data < :hoje)                        AS qtd_atrasado
  FROM lancamento
 WHERE usuario_id = :usuario_id AND tipo = 'saida'
   AND data >= :inicio_mes AND data <= :fim_mes;
