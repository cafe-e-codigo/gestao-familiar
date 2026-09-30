-- migrations/sqlite/0001_down.sql
-- Plano de volta da 0001 (classe ADITIVA — SPEC-TECH III §5.2: NNNN_down.sql obrigatorio
-- no mesmo PR). Reverte o DDL na ordem inversa da criacao; os indices criados junto de
-- cada tabela descem com o DROP TABLE. Rollback aqui perde o que a 0001 criou — restore
-- de dado vive no snapshot VACUUM INTO do runner (III §5.1), nao neste arquivo.
--
-- RESTORE (comandos documentados — SPEC-TECH III §5.2: "restore do down = comandos
-- documentados"). Pre-condicao: 0001 ja aplicada (existe o ledger schema_migrations) e
-- nenhum outro escritor aberto (WAL — SPEC-TECH Secao IV): dev = feche o `pnpm dev`;
-- prod-like = `docker compose stop api`. No repo:
--   DB=<DATABASE_URL sem o prefixo "file:">        # dev: data/app.db
--   sqlite3 "$DB" < migrations/sqlite/0001_down.sql
--   # sem CLI sqlite3 no host, mesmo passo:
--   node -e "const D=require('better-sqlite3');const db=new D(process.argv[1]);db.exec(require('fs').readFileSync(process.argv[2],'utf8'));db.close()" "$DB" migrations/sqlite/0001_down.sql
--   pnpm db:migrate                                # 0001 volta a ficar pendente e re-aplica (exit 0)
-- O DELETE no fim limpa o ledger da 0001: sem ele o runner diria "nenhuma pendente" com
-- as tabelas ja descartadas (round-trip quebrado).
DROP TABLE IF EXISTS lancamento;
DROP TABLE IF EXISTS importacao;
DROP TABLE IF EXISTS categoria;
DROP TABLE IF EXISTS conta;
DROP TABLE IF EXISTS sessao;
DROP TABLE IF EXISTS usuario;
-- Ledger (III §2.2, criado pelo runner): desfaz o registro para o pnpm db:migrate
-- voltar a enxergar a 0001 como pendente (round-trip completo do down).
DELETE FROM schema_migrations WHERE version = '0001';
