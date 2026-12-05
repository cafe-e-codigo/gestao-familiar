# Orçamento Familiar

Monolito modular em TypeScript (NestJS + PostgreSQL 17 + Vue 3 + Tailwind CSS v4) com núcleo hexagonal e contratos compartilhados via Zod.

## Pré-requisitos

- Node.js 24+
- pnpm 12+
- Docker / Docker Compose (para PostgreSQL 17 Alpine)

## Setup local

1. Instale as dependências:
   ```bash
   pnpm install --frozen-lockfile
   ```
2. Copie `.env.example` para `.env`:
   ```bash
   cp .env.example .env
   ```
3. Suba o banco **PostgreSQL 17 Alpine**:
   ```bash
   docker compose up -d postgres
   ```
4. Execute as migrações (opcional no host — `pnpm dev` também verifica e aplica pendentes automaticamente):
   ```bash
   pnpm db:migrate
   ```
5. Suba a API e o frontend em terminais separados:
   ```bash
   pnpm dev
   pnpm dev:web
   ```
   A SPA fica disponível em `http://localhost:8080` com proxy automático para `/api` e `/healthz` na porta `3000`.

## Scripts úteis

- `pnpm arch:check` — valida fronteiras hexagonais e lint (`eslint --max-warnings 0 .`)
- `pnpm build` — gera `openapi.yaml`, compila `contracts/` e `src/`
- `pnpm test` — executa testes de domínio, migração, integração HTTP e utilitários web contra PostgreSQL 17
- `pnpm db:migrate` — aplica migrações pendentes em `migrations/postgres/`
- `pnpm db:status` — exibe versão do PostgreSQL, migrations aplicadas e contagem de registros
- `pnpm --filter @orcamento-familiar/web typecheck` — checa tipos do frontend Vue 3
- `pnpm --filter @orcamento-familiar/web build` — gera o bundle de produção em `web/dist`

## Docker Compose

- **Somente banco de dados (para rodar API/Web no host):**
  ```bash
  docker compose up -d postgres
  ```
- **Stack completo prod-like (`postgres` + `db` + `api` + `web` via Nginx):**
  ```bash
  docker compose up --build --wait
  ```
- **Desenvolvimento completo em containers (`postgres` + `db` + `api` + `web`):**
  ```bash
  docker compose -f compose.yml -f compose.dev.yml up --build --wait
  ```

## Especificações e governança

| Diretório | Finalidade |
|---|---|
| `specs/` | Fonte única de verdade (`SPEC-PROD.md`, `SPEC-TECH.md`, `SPEC-UI.md`, `diagrams/`) |
| `contracts/` | Schemas Zod compartilhados entre backend, frontend e `openapi.yaml` |
| `migrations/` | DDL PostgreSQL (`migrations/postgres/`) e histórico SQLite |
