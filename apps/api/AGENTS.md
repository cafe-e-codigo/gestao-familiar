# AGENTS.md — apps/api

## Contexto

- NestJS 12 + TypeScript em ESM (`"type": "module"`), executado com Node.js `>=20.11` (CI usa Node 24).
- PostgreSQL 17 como banco; persistência via `pg` e repositórios em `src/adapters/persistence/`.
- Sem `app.module.ts` na raiz: o módulo raiz é `src/infrastructure/app.module.ts`; o boot é `src/main.ts`.
- Não existem `AppController`/`AppService` de exemplo. A borda HTTP fica em `src/adapters/http/` e `src/adapters/infra/`.

## Estrutura real

- `src/domain/` — entidades, value objects e erros de domínio (sem I/O).
- `src/application/` — casos de uso, portas, comandos e DTOs de aplicação.
- `src/adapters/auth|http|infra|persistence/` — adaptadores de entrada/saída.
- `src/infrastructure/` — composition root NestJS (módulos), `app.config.ts` e `runner-migracao.ts`.
- `src/main.ts` — carrega `.env`, aplica migrações e sobe o Nest em `HOST`/`PORT`.
- `migrations/postgres/` — migrações SQL (`NNNN_descricao.sql` e `NNNN_down.sql`).
- `scripts/` — `db-migrate.ts`, `db-status.ts`, `openapi-generate.ts`, `ensure-build.mjs`.
- `tests/` — testes Vitest (`tests/**/*.test.ts`) e helpers; `src/**/*.spec.ts` também é aceito pelo Vitest.
- `openapi.yaml` — artefato gerado; nunca edite à mão (rode `pnpm openapi:generate`).

## Convenções

- Imports relativos terminam em `.js`; `__dirname` não existe — use `import.meta.dirname` (ou `fileURLToPath`).
- Testes usam `vitest` (`vi.fn()`, não `jest.fn()`). Testes HTTP importam `dist/`, então rode `build` antes (o `pretest` garante build quando os artefatos faltam ou estão mais antigos que `src`/`migrations`/contratos/`openapi.yaml`).
- Migrações são resolvidas relativas ao módulo/pacote; `MIGRATIONS_DIR` pode sobrescrever. Não dependa de `process.cwd()`.
- Testes de integração exigem `TEST_DATABASE_URL` com banco cujo nome contenha `test`; cada suíte isola um schema `test_*`.
- Nunca imprima `.env`, `DATABASE_URL` completa ou senhas em logs/erros; use `descreverUrlSegura`/`mascararSegredosEmTexto` de `src/adapters/persistence/conexao.ts`.
- Scripts úteis: `pnpm --filter api build`, `typecheck`, `lint`, `format`, `test`, `db:migrate`, `db:status`, `openapi:generate`, `start:prod`.

## Documentação do NestJS

Este app usa NestJS 12; a documentação oficial está indexada em
https://docs.nestjs.com/llms.txt (uma página markdown por capítulo). Verifique
a documentação primeiro antes de adicionar novas bibliotecas ou padrões.
