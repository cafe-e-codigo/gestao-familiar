-- migrations/queries/q06_dedup_idempotente.sql
-- SPEC-TECH III §3.2-(e) — Dedup idempotente (importacao fase 2 / fatura P1).
-- Indice cobrindo: ux_lanc_dedup (assercao E7). Colunas abreviadas "..." na spec:
-- aqui ficam as reais da tabela lancamento; chave_dedup/importacao_id sao SERVER-ONLY
-- (M7: fora do schema de entrada de POST /lancamentos).
-- Alvo parcial: declarar o predicado igual ao indice (SQLite e PostgreSQL aceitam).
INSERT INTO lancamento (
  usuario_id, conta_id, categoria_id, conta_destino_id, tipo, descricao,
  valor_centavos, data, pago_em, recorrente, fonte, importacao_id, chave_dedup,
  criado_em, atualizado_em
)
VALUES (
  :usuario_id, :conta_id, :categoria_id, :conta_destino_id, :tipo, :descricao,
  :valor_centavos, :data, :pago_em, :recorrente, :fonte, :importacao_id, :chave_dedup,
  :criado_em, :atualizado_em
)
ON CONFLICT (usuario_id, chave_dedup) WHERE chave_dedup IS NOT NULL
DO NOTHING;
