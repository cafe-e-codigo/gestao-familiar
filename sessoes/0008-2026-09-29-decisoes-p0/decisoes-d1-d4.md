# Sessão 0008 — Decisões do usuário (D1–D6)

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

### D5 — INC-15: composition root (Seção I × Seção II)

Divergência interna da SPEC-TECH não coberta por INC-1..14, escalada pelo Caldeira no T1 e
**decidida pelo usuário**: **composition root = `src/infrastructure/`** (Seção I vence por
ownership de fronteiras — §0.2-1, mesmo padrão das INC-5/INC-6); a árvore da Seção II com
`main.ts`/`app.module.ts` no topo de `src/` é reconciliada como árvore divergente (como a
INC-5 fez com `contracts/`). **R4 AJUSTADO:** `@Injectable()`/tokens de DI/`useFactory`
permitidos em `src/infrastructure/**` **e** `src/adapters/**` (guards/pipes do Nest);
proibidos em `domain/**` e `application/**` (binding via `useFactory` no composition root
permanece).
**Regravada em:** `specs/SPEC-TECH.md` — linha INC-15 na tabela §0.2, §6 R4, §3.1
(descrição de `infrastructure/`), §4.2 (Provider/DI) e Seção II (árvore linhas 481-482 +
regra 3 linha 496, marcadas sem apagar o texto original).

### D6 — Nova regra R7 no §6

**R7:** nenhum import de `src/infrastructure/**` vindo de `domain/`, `application/` ou
`adapters/**` (matriz §3.3). O `pnpm arch:check` passa a impor **R1–R7** — menções de
"R1-R6" atualizadas (sumário, ADR-01 e texto do C4 na §6.x).
**Regravada em:** `specs/SPEC-TECH.md` §6 (nova linha R7 na tabela de regras nomeadas) +
rodapé Revisão 2.
**Fonte (D5 e D6):** entrevista usuário × orquestrador, 29/09/2026 (divergência escalada
pelo Caldeira no T1).

## Arquivos de `specs/` alterados (rodapé de revisão aplicado)

| Arquivo | Rodapé |
|---|---|
| `specs/SPEC-PROD.md` | Revisão 3 (29/09/2026) — sessão 0008 — R6 decidida como B (opção só relatório). |
| `specs/SPEC-TECH.md` | Revisão 1 (29/09/2026) — sessão 0008 — R6 decidida como B (opção só relatório); **Revisão 2 (29/09/2026) — sessão 0008 — INC-15 (composition root × R4; R4 ajustado + R7)**. |
| `specs/SPEC-UI.md` | Revisão 1 (29/09/2026) — sessão 0008 — R6 decidida como B (opção só relatório); G1 fechada (card Próximos vencimentos no P0). |

D1–D4: nenhuma regra alterada em sentido — apenas marcadores de decisão (texto antigo
preservado com rastro) + rodapé. D5–D6: ajuste da R4 + nova regra R7 — decisão explícita do
usuário (29/09/2026), texto original preservado com risco. Nenhum código criado.
