# review-tech-r2 — reconfirmação da SPEC-TECH (sessão 0007)

**Revisor:** Spidey (assento Frontend) — segunda passada sobre a `review-tech.md`, verificando **apenas os itens C1–C12** na versão atual de `/home/jose-avell/Projetos/OGrandeConselho/orcamento-familiar/specs/SPEC-TECH.md` (1513 linhas; passada de correção de Vision, `SPEC-TECH.md:1513`).
**Foco pedido:** bloqueadores inter-spec C1, C2, C8, C9, C12 (critério `SPEC-PROD.md:289`).

## VEREDICTO: **RESTA: C8, C9**

10 dos 12 itens estão **aplicados e conferidos** na versão atual. Dos 5 bloqueadores, **3 fecharam (C1, C2, C12)**; **restam 2 (C8, C9)** — ambos já registrados na própria SPEC-TECH como `INC-12`/`INC-13` **PENDENTES com donos nomeados** (`SPEC-TECH.md:60,61`): a correção deles não é da passada do integrador, é de Lex (typo na SPEC-PROD) e de Lex+Strange (modelo do limite), e enquanto não caírem seguem valendo o bloqueio da PROD.

## 1. Bloqueadores (5)

| ID | Estado | Evidência na versão atual |
|---|---|---|
| **C1** — alerta global sem valor global | **FECHADO ✅** | INC-14 RESOLVIDA (`SPEC-TECH.md:62`); campo **`atrasadosGlobais {totalCents, desde}`** no shape P0 (`SPEC-TECH.md:647`), semântica global sem filtro de `tipo` (`SPEC-TECH.md:911`), query SUM+MIN (`SPEC-TECH.md:966-967`), `porStatus.atrasadoCents` mantido por competência+saída (`SPEC-TECH.md:652`); PROD define `desde: null` quando `totalCents = 0` (`SPEC-PROD.md:91`). **Lado da SPEC-UI alinhado nesta passada (meu):** `SPEC-UI.md:119` e `SPEC-UI.md:374` agora consomem `atrasadosGlobais` — grep final em `specs/`: nenhum consumo restante de `atrasadoDesde` (só menções históricas/normativas de absorção). |
| **C2** — `LancamentoListaDTO` nunca publicada | **FECHADO ✅** | Shape do item publicado em II §5.4 com nome `LancamentoListaDTO` (`SPEC-TECH.md:545-565`): `id, tipo, descricao, valorCents, data, status (derivado), pagoEm, conta, contaDestino, categoria` + regras (`SPEC-TECH.md:562-565`: `contaDestino` só em transferência, `z.infer`/`import type`, schema no `openapi.yaml`); consumida pelo endpoint (`SPEC-TECH.md:632`). |
| **C8** — `?mes=` × `?m=` | **RESTA ❌ (bloqueante)** | `SPEC-PROD.md:115` ainda escreve **`GET /relatorios/resumo?mes=`** (Revisão 2 da PROD não corrigiu; linha mudou de :111 para :115). INC-12 PENDENTE, **dono Lex** (`SPEC-TECH.md:60`); contrato `?m=` íntegro na TECH (`SPEC-TECH.md:567-569`). |
| **C9** — DDL `orcamento` por (ano, mês) × limite permanente | **RESTA ❌ (bloqueante)** | DDL P1 ainda com `ano`/`mes` (`SPEC-TECH.md:864-869`) × "limite **vigente/permanente**, não instância por mês" (`SPEC-PROD.md:95`, `SPEC-PROD.md:146`). INC-13 PENDENTE, **donos Lex+Strange**; proposta do integrador registrada — linha única `(usuario_id, categoria_id)`, sem `ano`/`mes`, tabela só na migração P1 (`SPEC-TECH.md:61`). |
| **C12** — Configurações/troca de senha | **FECHADO ✅** | INC-11 RESOLVIDA por produto (`SPEC-TECH.md:59`): corte mantido, **nenhum endpoint de troca de senha em nenhuma fase** (`SPEC-TECH.md:594-646` segue só primeiro-acesso/login/sessão/logout); PROD reafirma o corte e registra minha remoção (`SPEC-PROD.md:226`); SPEC-UI sem rota/menu/estrutura (`SPEC-UI.md:147`, nota de corte — conferido por Lex). |

## 2. Demais itens (7) — todos aplicados ✅

- **C3 (backups):** convergido em todo o corpo — **antes de TODA migração** + **retenção 5** + **bind `./backups`** (`SPEC-TECH.md:733,1027,1044-1045,1137,1139,1369`); frase fantasma "moldura Thor aceita nesta consolidação" removida (`SPEC-TECH.md:51`); INC-1/INC-2/INC-3 RESOLVIDAS; grep negativo para `retenção **3**` / `4×` no corpo.
- **C4 (`/healthz`):** INC-4 RESOLVIDA (`SPEC-TECH.md:52`); rota publicada só como `/healthz/live · /healthz/ready` (`SPEC-TECH.md:625`), fluxo (`SPEC-TECH.md:162`) e provas (`SPEC-TECH.md:685`); `/healthz` sem sufixo só como nome genérico do subsistema em ADR-09 (`SPEC-TECH.md:85`) — nenhuma declaração de rota.
- **C5 (árvore Seção II):** corrigida — `contracts/` na raiz (`SPEC-TECH.md:475`), portas em `application/` (`SPEC-TECH.md:479,508`); INC-5/INC-6 RESOLVIDAS.
- **C6 (ADR):** `ADR-11` no registro e no corpo (`SPEC-TECH.md:87,1384,1494`); `ADR-003` só como "ex-" histórico; INC-8 RESOLVIDA.
- **C7 (`TZ`):** linha na tabela de env do dono (`SPEC-TECH.md:1403`); INC-9 RESOLVIDA.
- **C10 (enum 422):** declarado **fechado, nenhum membro no P0**, `saldo-insuficiente` explicitado como ilustrativo (`SPEC-TECH.md:606,614`) — bate com o "estilo `saldo-insuficiente`" da SPEC-UI (`SPEC-UI.md:337`).
- **C11 (INC-7 × UI):** efeito de UI registrado na própria INC-7 (`SPEC-TECH.md:55` — em que momento `GET /categorias` devolve o seed); INC-7 segue **PENDENTE por design** (item aberto Strange/Thor/Lex, não incoerência). INC-10 também fechada (`SPEC-TECH.md:58,1429`).

## 3. Notas menores (não bloqueiam)

- `SPEC-PROD.md:265` (tabela histórica de vereditos) ainda escreve "resumo ampliado para `porStatus` + `atrasadoDesde`" — registro de veredito, mas o campo foi absorvido por `atrasadosGlobais` (`SPEC-PROD.md:91`, mesma spec); dono Lex, sugestão de atualizar na próxima revisão da PROD.
- SPEC-UI ajustada nesta passada para consumir o campo novo (`SPEC-UI.md:119,374`) e para esconder a linha quando `desde: null` (`SPEC-PROD.md:91`) — C1 fechado dos dois lados.

---

**Revisor:** Spidey — sessão 0007, 29/09/2026. **VEREDICTO: RESTA: C8 (`?mes=` em `SPEC-PROD.md:115`, dono Lex), C9 (DDL `orcamento` `ano`/`mes` em `SPEC-TECH.md:868-869` × limite permanente em `SPEC-PROD.md:95,146`, donos Lex+Strange).** Demais 10 itens do review-tech: CORREÇÕES APLICADAS.
