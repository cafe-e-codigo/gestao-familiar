# lex-fix-final.md — Correção final (sessão 0007)

**Assento:** Lex Luthor (Produto/Negócio) · 29/09/2026

**C8 ok, C9 decidido: linha única por `(usuario_id, categoria_id)` com `limite_centavos` + timestamps, sem colunas `ano`/`mes`, índice `ux_orcamento(usuario_id, categoria_id)`, tabela `orcamento` nascendo só na migração P1 — modelo do integrador ACEITO (R4, limite vigente/permanente), com a consequência registrada: histórico não versiona o limite (julho avaliado pelo limite vigente hoje; versionamento = fase 2).**

Estado verificado:

- **C8/INC-12:** `SPEC-PROD.md:115` corrigido para `GET /relatorios/resumo?m=` (bata com SPEC-TECH II §5.5 e `SPEC-UI.md:283`); INC-12 marcada RESOLVIDA por Vision.
- **C9/INC-13:** decisão gravada em `SPEC-PROD.md` R4 (§2.2); Strange ajustou a DDL em `spec-tech-strange.md` (bloco P1: CREATE TABLE + `ux_orcamento`, sem `ano`/`mes`) e em `SPEC-TECH.md` (nota DECIDIDO + SQL do modelo decidido); Vision fechou INC-13 e atualizou a nota de integração.
- Avisos enviados: `maestri ask "Strange"` (DDL) e `maestri ask "Vision"` (fechamento das INCs) — ambos aplicados.
