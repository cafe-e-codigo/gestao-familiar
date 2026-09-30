# REVIEW-PROD-R2 — Conferência das correções (Sessão 0007)

**Revisor:** Vision · **Alvo:** `specs/SPEC-PROD.md` — Revisão 2 (29/09, 294 linhas).
**Lista conferida:** §6 da `review-prod.md` (8 itens objetivos), apenas esses.

---

## VEREDICTO: **CORRECOES APLICADAS (aprovado)**

| # | Item | Onde está na Revisão 2 | Conferência |
|---|---|---|---|
| 1 | C1 — 3 cards + `%` = P0 em §1.4 e §4 | `SPEC-PROD.md:52` (linha da tabela, P0 + "Ratificação §8"), `:166` (§4 `/lancamentos` "3 resumos de status + `%` (ratificados, §1.4)"), `:265` (§8 com "Efeito: 3 resumos + `%` = P0") | ✅ Alinhamento externo também fechado: `SPEC-UI.md:126,375,393` (G2 FECHADA/ACEITA, Spidey) e SPEC-TECH (ratificação registrada — ver nota abaixo) |
| 2 | C2 — Configurações decidida (corte mantido) | `SPEC-PROD.md:226` (§6.1: "corte decidido e mantido", com `SPEC-TECH.md:515,601-604` + `SPEC-UI.md:102` + remoção Spidey); interno `:243` antigo sem "configurações" (§7-5 = `:247`, lista só relatórios/fechamentos/categorias/login) | ✅ Não fica nos dois: rota/menu fora da UI (`SPEC-UI.md:147`, grep `Configuracoes` = só a nota de corte) e fora do menu §4 (`:177`) |
| 3 | C5 — R4 alinhada à definição de limite | `SPEC-PROD.md:95`: "Limite por categoria **vigente/permanente** (não instância por mês…) × realizado **da competência**" — bate com `:146` e `rodada2-lex.md:32` | ✅ |
| 4 | C6 — base de Entradas/Saídas/Margem declarada | `SPEC-PROD.md:86`: "**Entradas, Saídas e Margem livre = comprometido da competência** (…) **Margem livre = Σ entradas − Σ saídas** — conforme `SPEC-TECH.md:612`", sob a regra `:75` | ✅ Fórmula e base explícitas |
| 5 | C4 — auditoria corrigida | `SPEC-PROD.md:249`: "auditoria automatizada (axe/Lighthouse) **já é critério de aceite** (`SPEC-UI.md:302,409`); o que **não** existe é certificação/auditoria humana" | ✅ Citações da UI conferidas: `:302` = §6 Acessibilidade WCAG 2.2 AA, `:409` = critério 6 axe/Lighthouse |
| 6 | C3 — setup alinhado | `SPEC-PROD.md:135`: "**modo primeiro-acesso em `/login`** → **`/contas` com convite** (destino fixado — `SPEC-UI.md:108`)"; `:164`: "/login (com **modo** primeiro-acesso — sem rota `/primeiro-acesso` separada)" | ✅ Rota e destino únicos, iguais aos da UI |
| 7 | F1–F3 — citações | F1 `:176` → `rodada2-spidey.md:66` + `rodada1-spidey.md:98` (Sala:21 removido); F2 `:291` → cobertura = `briefing.md:47` ("cobrem todas as tarefas… consistentes", conferido), "sem data única" = `rodada2-lex.md` §1-6; F3 → lacuna **criada**: `:250` (§7-8 "Piso de verificação sem CI") sustenta "ver §7" de `:26` e `:227` | ✅ |
| 8 | INC-7 — guard registrado | `SPEC-PROD.md:135`: "**Guarda INC-7** (monitorar): o seed do modo 3 (`SPEC-TECH.md:55`) não pode pré-criar usuário ou a 1ª conta fora deste fluxo" | ✅ `SPEC-TECH.md:55` = INC-7 PENDENTE, com o efeito de UI (C11) anotado na mesma linha |

---

**Nota de integridade (não bloqueante — não é item da §6):** a Revisão 2 cita ponteiros de
linha da SPEC-TECH escritos na versão anterior à minha passada de correção do `review-tech`
(C1–C12, +29 linhas). O conteúdo está todo presente; os ponteiros mudaram:
`SPEC-PROD.md:52,265` → `SPEC-TECH.md:627` agora é a linha **652** (ratificação G2 +
`atrasadosGlobais`); `:86` → `:612` agora é **637**; `:91` → `:932,938,941` agora são
**957, 965** (query com SUM+MIN); `:226` → `:515` agora é **519** e `:601-604` agora são
**625-628**. Refresh mecânico: Lex atualiza os 4 ponteiros, ou eu atualizo a pedido (o
conteúdo referido não mudou).

**Revisão:** Vision — 29/09/2026. **CORRECOES APLICADAS (aprovado).**
