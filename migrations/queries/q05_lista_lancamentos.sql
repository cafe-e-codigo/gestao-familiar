-- migrations/queries/q05_lista_lancamentos.sql
-- SPEC-TECH III §3.2-(d) — Lista de lancamentos (GET /lancamentos, veredito Spidey->Stark A2).
-- Indice cobrindo: idx_lanc_usuario_data (assercao E5; ordenacao por varredura reversa —
-- o rowid e o desempate implicito da folha do indice).
-- Variacao "proximos vencimentos": ?status=pendente&order=data_asc&pageSize=3 (D4, G1).
SELECT id, conta_id, categoria_id, conta_destino_id, tipo, descricao, valor_centavos,
       data, pago_em, recorrente, fonte, criado_em, atualizado_em
  FROM lancamento
 WHERE usuario_id = :usuario_id
   AND (:status IS NULL OR (:status = 'pendente' AND pago_em IS NULL))   -- enum Zod, 'pendente' nunca 'aberto'
 ORDER BY data DESC, id DESC          -- default data_desc; variantes data_asc|data_desc via :order
 LIMIT :pageSize OFFSET :offset;
