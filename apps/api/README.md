# API — orçamento familiar

Backend NestJS (ESM) + TypeScript + PostgreSQL 17, organizado em DDD leve:
domínio puro, casos de uso/portas e adaptadores de entrada/saída.

## Requisitos

- Node.js `>=20.11` (recomendado 24; verificado no CI com Node 24)
- `pnpm@12.30.1` (`corepack enable`)
- PostgreSQL 17 (Docker Compose ou instância local)

## Configuração

1. Instale dependências na raiz do monorepo:

   ```bash
   pnpm install
   ```

2. Crie `apps/api/.env` a partir de `apps/api/.env.example` e ajuste `DATABASE_URL`.
   Para testes de integração, defina também `TEST_DATABASE_URL` apontando para um
   banco separado cujo nome contenha `test` (ex.: `orcamento_familiar_test`).
   Nunca use o banco real de desenvolvimento/produção nos testes.

3. Banco local via Docker Compose (a partir da raiz):

   ```bash
   docker compose up -d db
   ```

As migrações rodam automaticamente no boot da API (`src/main.ts`). O diretório é
resolvido relativo ao pacote/módulo (`import.meta.dirname`), portanto funciona
rodando de `apps/api`, da raiz do monorepo ou dentro do container. Para apontar
para outro diretório, use `MIGRATIONS_DIR` (diretório que contém `postgres/`, ou
o próprio diretório do dialeto).

## Scripts

Execute a partir da raiz com `--filter api` (ou dentro de `apps/api`):

| Script | Comando | Descrição |
|---|---|---|
| build | `pnpm --filter api build` | Compila `packages/contracts`, gera `openapi.yaml` (prebuild) e roda `nest build` |
| typecheck | `pnpm --filter api typecheck` | Compila contratos e roda `tsc --noEmit` |
| lint | `pnpm --filter api lint` | `oxlint --type-aware src/ tests/` |
| format | `pnpm --filter api format` | Formata `src/**/*.ts` e `tests/**/*.ts` com Prettier |
| test | `pnpm --filter api test` | `vitest run`; `pretest` gera `dist/`, contratos e OpenAPI se faltarem ou estiverem desatualizados |
| test:cov | `pnpm --filter api test:cov` | Cobertura com Vitest |
| test:e2e | `pnpm --filter api test:e2e` | Configuração e2e do Vitest |
| db:migrate | `pnpm --filter api db:migrate` | Aplica migrações pendentes (idempotente, com checksum) |
| db:status | `pnpm --filter api db:status` | Diagnóstico somente-leitura do banco |
| openapi:generate | `pnpm --filter api openapi:generate` | Regenera `openapi.yaml` a partir dos schemas Zod |
| start:prod | `pnpm --filter api start:prod` | Executa `node dist/main.js` |

Na raiz do monorepo também existem `pnpm typecheck`, `pnpm build` e `pnpm test`
(recursivos por workspace).

## Estrutura

```text
apps/api/
├── src/
│   ├── domain/              entidades, value objects, erros de domínio
│   ├── application/         casos de uso, portas, comandos
│   ├── adapters/
│   │   ├── auth/            sessão, cookie e guard
│   │   ├── http/            borda HTTP, mappers, validação, segurança
│   │   ├── infra/           clock, extrato/fatura, health, OpenAPI
│   │   └── persistence/     conexão PostgreSQL e repositórios
│   ├── infrastructure/      composition root NestJS (módulos), config e runner de migração
│   └── main.ts              boot: dotenv, migrações, Nest, HOST/PORT
├── migrations/postgres/     migrações SQL versionadas (NNNN_descricao.sql / _down.sql)
├── scripts/                 db-migrate, db-status, openapi-generate, ensure-build
├── tests/                   Vitest (unitários e integração PostgreSQL)
├── docs/architecture/       notas de arquitetura
└── openapi.yaml             contrato gerado por `openapi:generate`
```

## Testes de integração

Os testes que tocam PostgreSQL criam um schema exclusivo por suíte
(`test_<prefixo>_<random>`) no banco indicado por `TEST_DATABASE_URL` e o removem
no `afterAll`; recusam rodar se o nome do banco não contiver `test`. Os testes
HTTP (`tests/http.test.ts` e `tests/investimentos-integracao.test.ts`) importam
`dist/`, por isso o `pretest` garante build atualizado (compara mtime das fontes
com os artefatos) antes de executar o Vitest.

No CI, o workflow sobe um service PostgreSQL 17 com banco
`orcamento_familiar_test` e exporta `TEST_DATABASE_URL`.

## Docker

O build usa o contexto da raiz do monorepo (`context: .`) e o arquivo
`apps/api/Dockerfile`. O estágio final contém apenas `dist/`, `migrations/`,
`openapi.yaml`, `package.json` e dependências de produção; roda como usuário
non-root `node`, com `HOST=0.0.0.0` e porta 3000.

```bash
docker compose build api
docker compose up -d api
```

Healthchecks: `GET /healthz/live` (processo vivo) e `GET /healthz/ready`
(conectividade com o banco). O Compose verifica `/healthz/live` no serviço `api`.
