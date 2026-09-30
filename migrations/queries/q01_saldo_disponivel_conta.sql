-- migrations/queries/q01_saldo_disponivel_conta.sql
-- SPEC-TECH III §3.2-(a) — Saldo DISPONIVEL de uma conta (base PAGO, D1/R1).
-- Projetado = MESMA query SEM o filtro "l.pago_em IS NOT NULL" (III §3.1).
-- Indices cobrindo: idx_lanc_conta_data + idx_lanc_destino (MULTI-INDEX OR — assercao E1).
-- Sem strftime()/date(): comparacao de string ISO (ban list, III §8).
SELECT c.saldo_inicial_centavos + COALESCE(SUM(
         CASE
           WHEN l.tipo = 'entrada'                            THEN  l.valor_centavos
           WHEN l.tipo = 'saida'                              THEN -l.valor_centavos
           WHEN l.tipo = 'transferencia' AND l.conta_destino_id = c.id THEN  l.valor_centavos
           WHEN l.tipo = 'transferencia' AND l.conta_id         = c.id THEN -l.valor_centavos
         END), 0) AS disponivel_centavos
  FROM conta c
  LEFT JOIN lancamento l
    ON (l.conta_id = c.id OR l.conta_destino_id = c.id)
   AND l.usuario_id = :usuario_id
   AND l.pago_em IS NOT NULL
 WHERE c.id = :conta_id AND c.usuario_id = :usuario_id
 GROUP BY c.id, c.saldo_inicial_centavos;
