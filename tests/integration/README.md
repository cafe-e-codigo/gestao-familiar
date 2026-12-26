# Testes de integração — orcamento-familiar

Esta pasta é apenas um ponto de referência; no estado atual não há testes aqui.

Os testes de integração reais vivem em:

- `apps/api/tests/` — Vitest contra PostgreSQL 17 (schemas `test_*` isolados por
  suíte, removidos no `afterAll`), borda HTTP (importa `dist/`), migrações e
  persistência. Exigem `TEST_DATABASE_URL` apontando para um banco separado cujo
  nome contenha `test` (ex.: `orcamento_familiar_test`); o helper recusa rodar
  contra banco real. Rode com `pnpm --filter api test` (o `pretest` garante build
  atualizado).
- `apps/web/` — testes de componentes/estado com Vitest (`pnpm --filter web test`).

Use fakes/dublês nos testes unitários e mantenha os testes de integração
determinísticos.
