# Sessão 0008 — Decisões do usuário (D1–D4)

**Data:** 29/09/2026
**Fonte:** entrevista usuário × orquestrador (Tirã), 29/09/2026 — registrada na nota
"Briefing- P0 Construção" (seção DECISÕES DO USUÁRIO), sessão 0008.
**Natureza:** processo/auditoria. Pasta `sessoes/` nunca é fonte — a verdade vigente está
em `specs/` (rodapé de revisão aplicado nos três arquivos, tabela abaixo).

## Decisões

### D1 — Repo/git
Código nasce na **RAIZ** de `orcamento-familiar/` (ao lado de `specs/` e `sessoes/` —
aprovação explícita de diretório novo de topo, README.md). **Git local desde o dia 1**,
trunk na `main` (sem feature branches); **remote depois** — GitHub será criado e adicionado
pelo usuário (necessário para T6/GitHub Actions; ainda não existe).

### D2 — R6 (fechamento mensal) = OPÇÃO B, só relatório
`/fechamentos` (P2) é **leitura derivada pura**: sem estado de competência, sem comandos
`/fechar` | `/reabrir`. O **seam** (escrita só via `application/`) segue garantido pelo
`pnpm arch:check` (ADR-07/ADR-08 mantidos).
**Regravada em:** `specs/SPEC-PROD.md` (§2 linha da R6 e §5) e `specs/SPEC-TECH.md`
(registro ADR-08, §0.2 coerções, ADR-08 na tabela, §8 "P2 / condicionados", III §2.4,
rodapé de integração). Histórico das duas opções preservado.

### D3 — Testes/CI = PISO COMPLETO desde o P0
`pnpm arch:check` + testes unitários de domínio/casos de uso + testes de integração dos
endpoints + GitHub Actions rodando tudo a cada push quando o remote existir
(até lá: piso local rodando no dev).
**Não entra nas specs** — `briefing.md:26` mantém testes/CI fora da spec (a spec só não
pode proibir o piso mínimo). Registrado **somente** nesta evidência.

### D4 — G1 FECHADA: card "Próximos vencimentos" fica no P0
Condição cumprida: SPEC-TECH §8 publicou
`GET /lancamentos?status=pendente&order=data_asc&pageSize=3`. O texto do fallback
("card sai do P0") foi mantido nas specs como histórico.
**Regravada em:** `specs/SPEC-UI.md` (§11 gatilho G1; menções de "condicional G1" em §2.5
e na árvore de rotas; gatilho G3 fechado junto, por ser o mesmo item R6).

## Arquivos de `specs/` alterados (rodapé de revisão aplicado)

| Arquivo | Rodapé |
|---|---|
| `specs/SPEC-PROD.md` | Revisão 3 (29/09/2026) — sessão 0008 — R6 decidida como B (opção só relatório). |
| `specs/SPEC-TECH.md` | Revisão 1 (29/09/2026) — sessão 0008 — R6 decidida como B (opção só relatório). |
| `specs/SPEC-UI.md` | Revisão 1 (29/09/2026) — sessão 0008 — R6 decidida como B (opção só relatório); G1 fechada (card Próximos vencimentos no P0). |

Nenhuma regra alterada em sentido — apenas marcadores de decisão (texto antigo preservado
com rastro) + rodapé. Nenhum código criado.
