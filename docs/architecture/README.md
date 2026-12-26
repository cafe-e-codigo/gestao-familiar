# Arquitetura — orcamento-familiar

- Arquitetura escolhida: DDD
- Stack: NestJS
- Tipo: monorepo

## Camadas

- Esqueletos por app em `apps/api/docs/architecture/README.md` e `apps/web/docs/architecture/README.md`.

## Regra de dependência

Dependências apontam para dentro: apresentação/interface depende de aplicação; aplicação depende de domínio; infraestrutura implementa portas definidas pelo domínio/aplicação. Não importe detalhes de infraestrutura diretamente na apresentação.
