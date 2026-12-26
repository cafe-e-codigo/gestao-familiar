# Arquitetura — api

- Arquitetura escolhida: DDD (camadas leves)
- Stack: NestJS 12 (ESM) + TypeScript + PostgreSQL 17
- Tipo: api

## Camadas reais

- `src/domain/` — entidades, value objects, erros e regras puras de domínio.
- `src/application/` — casos de uso, portas (interfaces), comandos e tipos publicados.
- `src/adapters/` — implementações das portas e bordas:
  - `adapters/auth/` — sessão, cookie e guard;
  - `adapters/http/` — controllers, mappers, validação, segurança, exception filter;
  - `adapters/infra/` — clock, extrato/fatura, health, OpenAPI;
  - `adapters/persistence/` — conexão PostgreSQL, repositórios e mapeamento de erros.
- `src/infrastructure/` — composition root NestJS (módulos), configuração da app e runner de migração.
- `src/main.ts` — boot (dotenv, migrações, Nest, `HOST`/`PORT`).
- `migrations/postgres/` — SQL versionado; resolução pelo módulo/pacote ou `MIGRATIONS_DIR`.
- `tests/` — testes Vitest unitários e de integração (schemas `test_*` isolados).
- `scripts/` — utilitários de banco, geração de OpenAPI e verificação de build.

## Regra de dependência

Dependências apontam para dentro: adaptadores dependem de aplicação; aplicação
depende de domínio; domínio não conhece NestJS, `pg` nem HTTP. Infraestrutura
conecta portas e adaptadores na composition root. Casos de uso não acessam
detalhes de infraestrutura diretamente.
