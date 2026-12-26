# orcamento-familiar

Gestão familiar e carteira de investimentos familiar, organizada como monorepo
com API NestJS/DDD e SPA React/Vite sobre PostgreSQL 17.

> Este repositório é a versão reorganizada do projeto. As melhorias internas
> desta versão (containers, configuração de ambiente, CI e documentação) foram
> aplicadas aqui; o projeto de origem permanece intacto.

## Stack

- **API (`apps/api`)**: TypeScript + Node.js (`>=20.11`, CI com Node 24), NestJS 12
  em ESM, arquitetura DDD leve, PostgreSQL 17 via `pg`, migrações SQL automáticas
  no boot, Vitest.
- **Web (`apps/web`)**: TypeScript + React 19 + Vite, Tailwind CSS, shadcn/ui,
  servida em produção por Nginx não privilegiado (`nginxinc/nginx-unprivileged`).
- **Contratos (`packages/contracts`)**: schemas/contratos compartilhados entre API
  e Web.
- **Orquestração local**: Docker Compose (`api`, `web`, `db`) e pnpm workspaces.
- **CI**: GitHub Actions (`.github/workflows/ci.yml`) com lint, typecheck, build e
  testes.

## Estrutura

```text
.
├── apps/
│   ├── api/                     # API NestJS (src/, tests/, migrations/, scripts/)
│   └── web/                     # SPA React + Vite (src/, tests/, nginx.conf)
├── packages/contracts/          # Contratos compartilhados
├── tests/integration/           # Documentação/apoio a testes de integração
├── docker/postgres/init/        # Initdb: cria banco de teste em volumes novos
├── docs/                        # ADR e documentação de arquitetura
├── docker-compose.yml           # api + web + db
├── .env.example                 # Variáveis do Compose (sem segredos reais)
├── .github/workflows/ci.yml     # Pipeline de CI
├── apps/api/README.md           # Detalhes da API
└── apps/web/README.md           # Detalhes da Web
```

## Subindo com Docker Compose

Pré-requisitos: Docker com Compose v2.

1. Copie o exemplo de ambiente e preencha apenas o que precisar no `.env` local
   (ele é ignorado pelo Git; nunca versione segredos):

   ```bash
   cp .env.example .env
   ```

2. Suba os serviços reconstruindo as imagens:

   ```bash
   docker compose up -d --build
   ```

3. Acesse:

   | Serviço | Endereço | Observação |
   |---|---|---|
   | Web (SPA + proxy) | http://localhost:8080 | container Nginx não-root na porta 8080 |
   | API | http://localhost:3000 | healthcheck em `/healthz/live` |
   | PostgreSQL | `127.0.0.1:5432` | publicado apenas no loopback |

O serviço `web` aguarda `api` ficar `healthy`; `api` aguarda `db` ficar `healthy`.
O `api` recebe o `.env` da raiz via `env_file` (quando existir), mas o Compose
sobrescreve `HOST=0.0.0.0`, `PORT=3000` e
`DATABASE_URL=postgresql://app:app@db:5432/app`.

### Health checks e verificação rápida

```bash
docker compose ps
curl -i http://127.0.0.1:3000/healthz/live       # API
curl -i http://127.0.0.1:3000/healthz/ready      # API + banco
curl -i http://127.0.0.1:8080/healthz/ready      # via proxy do Nginx
curl -i http://127.0.0.1:8080/                   # SPA
curl -i http://127.0.0.1:8080/investimentos      # fallback SPA
curl -i http://127.0.0.1:8080/api/docs           # Swagger/API docs
curl -i http://127.0.0.1:8080/api.yaml           # OpenAPI
```

O Nginx faz fallback SPA para `/index.html`, cache imutável em `/assets/`,
aceita uploads de até 12 MB e encaminha `/api/`, `/api.yaml` e `/healthz` para
`http://api:3000`.

### Banco, volume e banco de teste

- Credenciais padrão do Compose: usuário `app`, senha `app`, banco `app`.
- O volume nomeado `orcamento-familiar_db_data` (chave `db_data`) guarda os dados
  persistentes. Recriar os containers com `docker compose up -d --force-recreate`
  preserva o volume; **evite `docker compose down -v`**, que apaga os dados.
- Em volumes **novos**, `docker/postgres/init/01-create-test-db.sql` cria
  automaticamente o banco `orcamento_familiar_test`.
- Em um volume **já existente**, o entrypoint do PostgreSQL não executa scripts
  de init; crie o banco de teste uma vez com:

  ```bash
  docker compose exec -T db createdb -U app orcamento_familiar_test
  ```

  Para checar se já existe (somente leitura):

  ```bash
  docker compose exec -T db psql -U app -d app -tAc \
    "SELECT 1 FROM pg_database WHERE datname='orcamento_familiar_test'"
  ```

- Consulta de diagnóstico somente leitura:

  ```bash
  docker compose exec -T db psql -U app -d app -tAc \
    "SELECT count(*) FROM information_schema.tables WHERE table_schema='public'"
  ```

## Desenvolvimento local e testes

Pré-requisitos: Node.js `>=20.11` (recomendado 24), pnpm `12.30.1`
(`corepack enable`) e PostgreSQL acessível em `127.0.0.1:5432`.

```bash
pnpm install
pnpm --filter orcamento-familiar-contracts build
```

Crie `apps/api/.env` a partir de `apps/api/.env.example`. Para execução no host:

```dotenv
DATABASE_URL=postgresql://app:app@127.0.0.1:5432/app
TEST_DATABASE_URL=postgresql://app:app@127.0.0.1:5432/orcamento_familiar_test
```

O bootstrap da API em container usa `HOST=0.0.0.0`; no host o default do código
é `HOST=127.0.0.1`. O Compose sobrescreve `DATABASE_URL` do container para o host
`db`; o `.env` da raiz não controla a conexão do serviço `api` no Compose.

Comandos úteis:

```bash
pnpm typecheck
pnpm build
pnpm test
pnpm --filter api lint
pnpm --filter web lint
pnpm --filter api test          # testes da API (integração usa TEST_DATABASE_URL)
pnpm --filter web test          # testes da Web
```

Os testes de integração exigem `TEST_DATABASE_URL` apontando para um banco cujo
nome contenha `test` (ex.: `orcamento_familiar_test`) e isolam schemas `test_*`.
Nunca aponte `TEST_DATABASE_URL` para o banco real.

Para rodar a Web em desenvolvimento:

```bash
pnpm --filter web dev           # Vite em 0.0.0.0:8080 (HTTP_PORT) com proxy /api e /healthz
```

## Variáveis de ambiente

- `.env` (raiz, git-ignorado): lido pelo serviço `api` via `env_file`. Use para
  `AI_ENABLED`, `AI_PROVIDER`, `AI_PROVIDER_API_KEY`, `AI_PROVIDER_BASE_URL`,
  `AI_MODEL`, `AI_MONTHLY_BUDGET_CENTS`, `AI_PRICE_INPUT_PER_1M_CENTS`,
  `AI_PRICE_OUTPUT_PER_1M_CENTS`, `APP_ORIGINS`, `COOKIE_SECURE`, `TZ` e
  `BRAPI_TOKEN`. `HOST`, `PORT` e `DATABASE_URL` do Compose prevalecem.
- `apps/api/.env` (git-ignorado): usado ao executar a API diretamente no host,
  com `DATABASE_URL` em `127.0.0.1:5432` e `TEST_DATABASE_URL` para o banco de
  teste.
- `.env.example` (raiz) e `apps/api/.env.example` documentam as chaves sem
  valores secretos reais. Nunca commite `.env` nem chaves de API.
- `APP_ORIGINS` deve listar as origens do frontend autorizadas em chamadas de
  escrita do assistente de IA (por exemplo `http://localhost:8080` e
  `http://127.0.0.1:8080`; em dev do Vite, a porta configurada em `HTTP_PORT`).

## CI

`.github/workflows/ci.yml` roda em `push` na `main` e em `pull_request`, com
`permissions: contents: read` e `concurrency` por ref. Etapas: instalação com
lockfile congelado, build de contratos e API, lint de `api` e `web`, typecheck,
build e testes, usando um serviço PostgreSQL 17 com `orcamento_familiar_test`.
Warnings de lint existentes não bloqueiam o pipeline enquanto permanecerem
warnings.

## Documentação relacionada

- [`apps/api/README.md`](apps/api/README.md) — scripts, estrutura, migrações e banco.
- [`apps/web/README.md`](apps/web/README.md) — scripts, build e entrega via Nginx.
- [`docs/architecture/README.md`](docs/architecture/README.md) — camadas e regra de dependência.
- [`docs/adr/0001-architecture.md`](docs/adr/0001-architecture.md) — ADR inicial.
- [`AGENTS.md`](AGENTS.md) — convenções e fluxo de trabalho do repositório.
