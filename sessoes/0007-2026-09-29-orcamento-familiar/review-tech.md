# REVIEW-TECH — verificação da SPEC-TECH (sessão 0007)

**Revisor:** Spidey (assento Frontend) — ângulo pedido: **consumidor da API** (a SPEC-UI consome o contrato da SPEC-TECH) + revisor de integração.
**Alvo:** `/home/jose-avell/Projetos/OGrandeConselho/orcamento-familiar/specs/SPEC-TECH.md` (integração Vision, 1484 linhas).
**Método:** leitura integral do consolidado; greps cruzados com os drafts `$OUT/spec-tech-{vision,stark,strange,thor}.md`, `specs/SPEC-UI.md`, `specs/SPEC-PROD.md`, `briefing.md`, `pauta.md` e a ata da Sala de Confronto (via rodadas 1–3). Toda evidência é `arquivo:linha`.

---

## VEREDICTO: **APROVADO COM CORREÇÕES**

A espinha da spec está sólida e coerente com os vereditos: domínio desacoplado com enforcement mecânico (checklist 2 ✅), contrato de dados portável com migração one-shot e rollback (núcleo do checklist 3 ✅), Docker/localhost conforme Thor (checklist 4 ✅), e a maior parte do que a SPEC-UI consome bate certinho (checklist 1 ~✅). As correções são objetivas e localizadas — **nenhuma decisão de arquitetura é reaberta** —, mas três delas são materiais: (C1) o alerta global de atrasados não tem campo de valor global no contrato; (C2) o DTO da lista de lançamentos referido por UI e PROD nunca é publicado; (C3) o Seção III de backups está **desatualizada em relação aos próprios drafts** e se autocontradiz normativamente. Itens inter-spec (C1, C2, C8, C9, C12) são **bloqueio antes do relatório final** pelo critério da própria SPEC-PROD (`SPEC-PROD.md:289`).

---

## 1. Contratos × o que a SPEC-UI consome — **ATENDE COM 3 CORREÇÕES (C1, C2, C10) + 1 gap (C12)**

### 1.1 O que bate (verificado um a um)

| Consumo da SPEC-UI | Na SPEC-TECH | Evidência (TECH × UI) | Situação |
|---|---|---|---|
| `GET /auth/status` → `{configurado}` público | §8 P0 | `SPEC-TECH.md:602` × `SPEC-UI.md:116,263` | ✅ |
| `POST /auth/primeiro-acesso` one-shot, corrida → 409 `ja-configurado` | §8 P0 | `SPEC-TECH.md:601` × `SPEC-UI.md:116` | ✅ |
| `POST /auth/login` · `/auth/logout` · `GET /auth/sessao` (401 sem sessão) | §8 P0 | `SPEC-TECH.md:603-604` × `SPEC-UI.md:117,263` | ✅ |
| 401 com form aberto → banner, sem redirect | §9 | `SPEC-TECH.md:653` × `SPEC-UI.md:278,327` (INV-UI-1.4) | ✅ (TECH espelha a exceção da UI) |
| CRUD `/categorias`, `/contas` (+ `saldoDisponivelCents`/`saldoProjetadoCents`), `/lancamentos` | §8 P0 | `SPEC-TECH.md:605-607` × `SPEC-UI.md:135-140,136` | ✅ |
| `POST /lancamentos/:id/pagar` · `/:id/desfazer-pagamento` invalida lista+resumo+contas | §8 P0 | `SPEC-TECH.md:608-609` × `SPEC-UI.md:275` (INV-UI-1) | ✅ |
| `?m=` com regex `^(20\d{2})-(0[1-9]\|1[0-2])$`, `/contas` fora, P0 lista **sem** `m` | §5.5 | `SPEC-TECH.md:543,545,547` × `SPEC-UI.md:284-286` | ✅ (nota de integração do Stark reproduz o veredito Vision→Lex A3) |
| `GET /relatorios/resumo` com 4 números + `porStatus` + `atrasadoDesde` | §8 shape | `SPEC-TECH.md:614-624` × `SPEC-UI.md:120-121,128` | ✅ com C1 abaixo |
| RFC 9457 + extensão `code` enum fechado, opcional, default por `type`, vale p/ 422 | §7 | `SPEC-TECH.md:579-590` × `SPEC-UI.md:320-336` | ✅ (mesmos `type`/`code`: `lancamento-pago`, `registro-duplicado`, `ja-configurado`, `mes-fechado`) |
| Envelope de lista `{itens,total,page,pageSize}`, `pageSize=100`, `order=data_desc` default, `status=pago\|pendente` | §5.4 | `SPEC-TECH.md:536-540` × `SPEC-UI.md:292` | ✅ |
| `?status=pendente&order=data_asc&pageSize=3` (próximos vencimentos) + fallback G1 | §8 P0 | `SPEC-TECH.md:629` × `SPEC-UI.md:123,389` | ✅ |
| `chave_dedup` fora do input do cliente (400 strict) | §5.6 | `SPEC-TECH.md:550` × `SPEC-UI.md:293` | ✅ |
| `GET /limites?m=` = P1 | §8 P1 | `SPEC-TECH.md:635` × `SPEC-UI.md:71,142` | ✅ |
| Cortes G2 (3 cards + % saem sem aval de produto) | §8 nota | `SPEC-TECH.md:627` × `SPEC-UI.md:390` | ✅ |

### 1.2 O que NÃO bate (correções)

- **C1 — alerta global de atrasados sem valor global no contrato (material).** `porStatus.atrasadoCents` é calculado **por competência e só para `tipo='saida'`** (`SPEC-TECH.md:937-938`), enquanto `atrasadoDesde` é **global, sem filtro de competência e sem filtro de tipo** (`SPEC-TECH.md:939-941`). A SPEC-UI monta o alerta "R$ X atrasados desde YYYY-MM" com esses dois campos (`SPEC-UI.md:121`) e a SPEC-PROD define atrasado como "qualquer competência" (`SPEC-PROD.md:80`) com alerta **global, nunca por mês** (`SPEC-PROD.md:87`), ratificado como "serve o alerta R1a" (`SPEC-PROD.md:260`). Efeito prático: em 2026-09 com R$ 800 atrasados de julho, o card exibiria "R$ 0 (ou só setembro) atrasados desde 2026-07". **Correção:** adicionar campo global ao shape (ex.: `atrasadoGlobalCents`, escopo idêntico ao de `atrasadoDesde`) **ou** tornar `atrasadoCents` global — decisão Stark (contrato) + Lex (produto); depois, SPEC-UI consome o campo novo. Decidir também o escopo de `tipo` (o subquery global não filtra `saida`).
- **C2 — `LancamentoListaDTO` nunca publicada (material).** SPEC-UI referencia o DTO como contrato de composição (`SPEC-UI.md:231,373`) e SPEC-PROD repete o veredito (`SPEC-PROD.md:261`), mas a SPEC-TECH define **só o envelope** — o shape do item (`itens[]`) não existe em lugar nenhum da spec (`SPEC-TECH.md:537`; idem o draft `spec-tech-stark.md:102`). **Correção:** Seção II §5.4 publicar os campos do item da lista (id, tipo, valorCents, data, status/pago_em, conta, categoria, descricao…) com o nome `LancamentoListaDTO`, ou declarar o `z.infer` correspondente em `contracts/`.
- **C10 — enum de `code` do 422 não enumerado (menor).** TECH diz "enum fechado… vale também para 422" (`SPEC-TECH.md:581`) mas a tabela traz "enum (opcional)" sem membros (`SPEC-TECH.md:589`); a SPEC-UI dá o exemplo `saldo-insuficiente` (`SPEC-UI.md:334`), que não consta em nenhum enum da TECH. **Correção:** listar membros iniciais do 422 ou declarar "fechado, definido junto com as regras de domínio (dono Stark+Lex)".
- **C12 — `/configuracoes` "trocar senha" sem contrato, e a tela é cortada pela PROD (inter-spec).** SPEC-UI põe `/configuracoes` no P1 com "sessão, trocar senha" (`SPEC-UI.md:73,101,144`); SPEC-PROD **corta a tela de Configurações do MVP** (`SPEC-PROD.md:222`) e não a inclui na evolução do menu (`SPEC-PROD.md:173`); a SPEC-TECH **não tem endpoint de troca de senha** em nenhuma fase (§8 P0/P1/P2: `SPEC-TECH.md:594-646` — sem `PUT /auth/senha` ou afim; só primeiro-acesso/login/logout em `SPEC-TECH.md:601-604`). **Correção:** alinhar os três (dono: Lex decide a tela; Stark publica o endpoint se ela sobreviver; Spidey ajusta a árvore).

---

## 2. Domínio desacoplado do Nest + `arch:check` com regra nomeada — **ATENDE (com C4/C5 de texto)**

- **Nenhuma camada de domínio importa `@nestjs/*`:** matriz de fronteiras com `domain/` e `application/` ✗ para `@nestjs/*`, `class-validator`, driver e `contracts/` (`SPEC-TECH.md:210-219`); regra R1 (domain) e R2 (application) no comando (`SPEC-TECH.md:367-368`); espelhado na Seção II (`SPEC-TECH.md:486-487`) e no proibido `HttpException` fora da fronteira (`SPEC-TECH.md:339`).
- **`arch:check` com regra nomeada:** comando `pnpm arch:check` = `eslint --max-warnings 0`, exit 1 em violação (`SPEC-TECH.md:492-498`); regras nomeadas R1–R6 (`SPEC-TECH.md:365-372`), com **R3 = seam de mutação** exigida pelo veredito (`SPEC-TECH.md:369`) e cristalizada como **ADR-07** (`SPEC-TECH.md:393`) — exatamente o que SPEC-PROD exige em R6 (`SPEC-PROD.md:93`).
- **Ressalva de texto (C5):** as árvores da Seção II continuam com o conteúdo que a própria §0.2 marcou como corrigido: `src/contracts/` (`SPEC-TECH.md:474`) × resolução "contracts/ na raiz" (`SPEC-TECH.md:53`) e "portas (Clock, ids)" em `domain/` (`SPEC-TECH.md:475`) × resolução "portas são interfaces de application/" (`SPEC-TECH.md:54`) — além da contradição interna da própria árvore (`SPEC-TECH.md:475` × `SPEC-TECH.md:476`). A matriz §3.3 se declara "a autoridade deste documento" (`SPEC-TECH.md:210`), então a regra está clara; mas um implementador que copie a árvore erra. **Correção:** corrigir a árvore ou anotar inline `[corrigido por INC-5/INC-6]`.

---

## 3. SQLite portável (centavos, TEXT ISO, caminho absoluto, one-shot com rollback) × drafts — **NÚCLEO ATENDE; COERÊNCIA DE BACKUP FALHA (C3)**

**Núcleo ✅ (consolidado × drafts, idênticos):**

- `INTEGER` centavos + `CHECK (valor_centavos > 0)`, nunca REAL: `SPEC-TECH.md:697,802` (D1) × `spec-tech-strange.md` (D1).
- `TEXT` ISO `YYYY-MM-DD` sem fuso, comparação lexicográfica: `SPEC-TECH.md:698,803` (D2).
- `DATABASE_URL` **absoluto** + fail-fast no boot: `SPEC-TECH.md:710,1043` (D14, §6) + ADR-10 (`SPEC-TECH.md:396`) × draft Thor (§4.1) e draft Strange (§6).
- Migração **one-shot** (`service_completed_successfully`, nunca no `command:` da api) + rollback explícito: `SPEC-TECH.md:707,1024-1027` (D11, §5.3) × `spec-tech-thor.md:198,211`; ciclo do runner com `BEGIN → … → COMMIT` e `ROLLBACK + exit ≠ 0` (`SPEC-TECH.md:1003-1004`) idêntico ao draft (`spec-tech-strange.md:320-321`); prova P10 (`SPEC-TECH.md:1102`).

**Falha de coerência — C3 (material): o consolidado está DESATUALIZADO em relação ao draft `spec-tech-strange.md` e se autocontradiz.** O draft foi corrigido após a integração; o consolidado não absorveu:

| Onde | No consolidado SPEC-TECH | No draft `spec-tech-strange.md` / no resto da própria spec |
|---|---|---|
| §5.2 Backup frame | "`VACUUM INTO` roda **só em migração destrutiva**" + prod-like = "named volume `orcamento_backups` `external: true`" (`SPEC-TECH.md:1017-1018`) | "**antes de TODA migração**… named volume `orcamento_backups` **descartado**; bind `./backups` só no serviço `db`" (`spec-tech-strange.md:334-336`) — e o próprio consolidado resolve INC-1 como bind (`SPEC-TECH.md:49`) |
| §10 M1 | "**só em migração `-- @destructive`** + retenção **3** + named volume — moldura Thor aceita na Rodada 4" (`SPEC-TECH.md:1110`) | "**mantido: antes de TODA migração** + retenção **5** + bind; a 'moldura Thor' **não consta em Sala nem briefing/pauta** (grep negativo)" (`spec-tech-strange.md:427`) |
| §10 M3 | "retenção **3** (moldura Thor)" (`SPEC-TECH.md:1112`) | "**5** — convergido com `spec-tech-thor.md` §4.4" (`spec-tech-strange.md:429`) |
| §9 P4 | "rodada **4×** ⇒ só **3** sobrevivem" (`SPEC-TECH.md:1096`) | "6× … só **5** sobrevivem" (`spec-tech-strange.md:413`) |
| §5.1 × §5.2 (interno) | ciclo mantém snapshot **antes de toda** migração com retenção **5** (`SPEC-TECH.md:999-1000`), D12 idem (`SPEC-TECH.md:708`), Thor idem (`SPEC-TECH.md:1342,1345`) | contradiz §5.2/§10 acima **no mesmo documento** |

**Correção:** aplicar a convergência já feita pelo dono (Strange) e aceita pelo Thor em todo o corpo — *antes de TODA migração, retenção 5, bind `./backups`* — e então fechar INC-1/INC-2/INC-3 (`SPEC-TECH.md:49-51`), hoje declaradas PENDENTE/DIVERGÊNCIA com base no estado antigo. A §5.2 também contradiz a própria INC-3, que registra "o registro invocado por M1 não foi encontrado" (`SPEC-TECH.md:51`) enquanto o texto da §5.2 afirma "moldura Thor aceita nesta consolidação" (`SPEC-TECH.md:1017`).

---

## 4. Docker/localhost conforme Thor — **ATENDE (com C7 menor)**

- **Compose dev + prod-like:** três modos (`SPEC-TECH.md:1159-1163`), `compose.yml` base = prod-like sem flag + `compose.dev.yml` override com mesmos nomes de serviço (`SPEC-TECH.md:1177-1179,1241-1278`).
- **Dev fora do container permitido:** modo 1 `pnpm dev` no host (`SPEC-TECH.md:1161`), citando a permissão literal (`pauta.md:18` "dev fora do container permitido"); trava `./data/.lock` para escritor único (`SPEC-TECH.md:1167`).
- **Origem única `http://localhost:<HTTP_PORT>`, zero CORS** (`SPEC-TECH.md:1157,1289-1320`), `/healthz/live` + `/healthz/ready` com implementação Stark e consumo do compose (`SPEC-TECH.md:1326-1332`, healthcheck `SPEC-TECH.md:1216`), scripts pnpm (`SPEC-TECH.md:1389-1406`) e critérios de aceite mecânicos (`SPEC-TECH.md:1440-1450`) coerentes com `briefing.md:46`.
- **C7 (menor):** INC-9 marcada RESOLVIDA — "`TZ=America/Sao_Paulo` entra no `.env.example` (dono: Thor)" (`SPEC-TECH.md:57`) — mas a tabela de env do dono não tem a chave (`SPEC-TECH.md:1369-1379`); só a Seção III a menciona (`SPEC-TECH.md:1043`). **Correção:** linha `TZ` na tabela §6.

---

## 5. Contradições internas e entre specs — inventário completo (evidência `arquivo:linha`)

| ID | Divergência | Evidência | Dono da correção |
|---|---|---|---|
| **C1** | Alerta de atrasados: valor por competência+saída × consumo global | `SPEC-TECH.md:937-941` × `SPEC-UI.md:121`, `SPEC-PROD.md:80,87,260` | Stark + Lex |
| **C2** | `LancamentoListaDTO` referida mas nunca publicada (shape do item ausente) | `SPEC-UI.md:231,373`, `SPEC-PROD.md:261` × `SPEC-TECH.md:537` | Stark |
| **C3** | Backups: corpo desatualizado × drafts corrigidos + autocontradição §5.1 × §5.2/§10 | `SPEC-TECH.md:1017-1018,1110,1112,1096` × `spec-tech-strange.md:334-336,413,427,429`, `SPEC-TECH.md:708,999-1000` | Vision (integração) + Strange |
| **C4** | INC-4 "RESOLVIDA" (`/healthz` sem sufixo **não existe**), mas o corpo ainda o declara e omite `/healthz/live` | `SPEC-TECH.md:52` × `SPEC-TECH.md:600,660,158` (idem draft `spec-tech-stark.md:165,225`) | Stark (alinhar §8/§10) ou rebaixar INC-4 a PENDENTE |
| **C5** | INC-5/INC-6 "RESOLVIDAS", árvore da Seção II não corrigida (e autodivergente) | `SPEC-TECH.md:53,54` × `SPEC-TECH.md:474-476` | Vision (integração) |
| **C6** | ADR numerado `ADR-003` no corpo × `ADR-11` no registro unificado | `SPEC-TECH.md:1357,1418,1465` × `SPEC-TECH.md:56,83` | Vision |
| **C7** | INC-9 "RESOLVIDA", `TZ` ausente da tabela de env do dono | `SPEC-TECH.md:57` × `SPEC-TECH.md:1369-1379` | Thor |
| **C8** | Parâmetro de competência: PROD escreve `?mes=` no P0 × contrato `?m=` | `SPEC-PROD.md:111` × `SPEC-TECH.md:543,545` (e `SPEC-UI.md:283`) | Lex (typo na SPEC-PROD) |
| **C9** | `/limites`: DDL `orcamento` **por (ano, mês)** × "limite é permanente/vigente, **não instância por mês**" | `SPEC-TECH.md:843-849` × `SPEC-PROD.md:142` (ver também R4 `SPEC-PROD.md:91` e "CRUD a definir na SPEC-PROD" `SPEC-TECH.md:635`) | Lex (modelo) + Strange (DDL futura) |
| **C10** | Enum de `code` do 422 não enumerado | `SPEC-TECH.md:581,589` × `SPEC-UI.md:334` | Stark + Lex |
| **C11** | INC-7 (seed × primeiro-acesso × boot) afeta o fluxo de setup da UI, efeito não registrado | `SPEC-TECH.md:55,870` × `SPEC-UI.md:108` ("seed de categorias já servido por `GET /categorias`" logo após o primeiro acesso) | Strange + Thor + Lex — na resolução, registrar em que momento `GET /categorias` passa a ter as padrão |
| **C12** | Configurações/troca de senha: PROD corta × UI coloca no P1 × TECH sem endpoint | `SPEC-PROD.md:222,173` × `SPEC-UI.md:73,101,144` × `SPEC-TECH.md:594-646` | Lex + Stark + Spidey |

**Bloqueio declarado pela própria PROD:** "qualquer divergência entre as três specs é bloqueio antes do relatório final" (`SPEC-PROD.md:289`) — **C1, C2, C8, C9, C12** entram nesse critério; C3–C7, C10, C11 podem ser resolvidas na mesma passada de correção.

---

## 6. Pendências já registradas na própria spec (não são achado novo — são exigência de fechamento)

- **INC-2** (retenção 5 × 3, `SPEC-TECH.md:50`) e **INC-3** (frequência do `VACUUM INTO`, `SPEC-TECH.md:51`): hoje PENDENTE/DIVERGÊNCIA, mas **os drafts já convergiram** para 5 + antes de toda migração (C3) — fechar com o estado real e remover a menção fantasma "moldura Thor aceita na Rodada 4" (`SPEC-TECH.md:1017,1110`), que o próprio Strange provou inexistente (`spec-tech-strange.md:427`).
- **INC-7** (seed × primeiro-acesso × boot): mantém-se PENDENTE; acrescentar o efeito de UI (C11).
- **INC-10** (`pnpm db:check` fora da tabela de scripts, `SPEC-TECH.md:58`): menor, canonizar o nome.

---

## 7. Checklist de verificação (resumo executivo)

| # | Item pedido | Situação |
|---|---|---|
| 1 | Contratos batem com a SPEC-UI (endpoints, `?m`, RFC 9457+`code`, `/auth/status`, resumo `porStatus`) | **ATENDE COM CORREÇÕES** — C1, C2, C10, C12 (§1) |
| 2 | Domínio desacoplado do Nest + `arch:check` com regra nomeada | **ATENDE** — R1–R6 + R3 seam/ADR-07 (§2); texto C5 |
| 3 | SQLite portável coerente com os drafts | **NÚCLEO ATENVE / COERÊNCIA PARCIAL** — centavos, TEXT ISO, path absoluto, one-shot+rollback ✅; backups C3 (§3) |
| 4 | Docker/localhost conforme Thor (compose dev+prod-like, dev fora do container) | **ATENDE** — modos 1–3, dois compose files, pauta.md:18 (§4); C7 menor |
| 5 | Contradições internas / com SPEC-PROD / SPEC-UI | **12 listadas** (C1–C12, §5), 5 inter-spec bloqueantes por `SPEC-PROD.md:289` |

---

## Fontes desta revisão

- `specs/SPEC-TECH.md` (alvo, leitura integral), `specs/SPEC-UI.md`, `specs/SPEC-PROD.md`.
- Drafts da integração em `$OUT`: `spec-tech-vision.md`, `spec-tech-stark.md`, `spec-tech-strange.md`, `spec-tech-thor.md`.
- `sessoes/0007-2026-09-29-orcamento-familiar/briefing.md`, `pauta.md` (permissão de dev fora do container, `pauta.md:18`), rodadas 1–3 de Spidey e pares + vereditos da Sala de Confronto (citados via `SPEC-TECH.md` §0.2 e `SPEC-PROD.md` §8).
- RFC 9457 (§3, membros adicionais), Docker Docs (compose files/conditions), sqlite.org (`VACUUM INTO`, WAL, foreign keys), 12-factor (III/V) — conforme invocados pela própria spec.

**Revisor:** Spidey — sessão 0007, 29/09/2026. **VEREDICTO: APROVADO COM CORREÇÕES (C1–C12).**
