> **DRAFT superado** — versão canônica: `specs/SPEC-TECH.md` (integração + correções). Arquivo de processo da sessão 0007; não seguir para construção.

# SPEC-TECH — Seção Backend/API (Stark) — Sessão 0007

**Seção autocontida para integração pelo Vision (dono da SPEC-TECH).** Fonte: `rodada1-stark.md`, `rodada2-stark.md`, `rodada3-stark.md` + vereditos da Sala de Confronto. Onde textos anteriores divergirem, **manda esta seção** (ela consolida os vereditos da rodada 3).

**Mapa de vereditos incorporados (ACEITOS do Spidey — Sala de Confronto, linhas 21-24):**

| Veredito ACEITO | Onde está nesta seção |
|---|---|
| `porStatus` no resumo (competência) + `atrasadosGlobais` (global, veredito A4/R1a) | §7 shape do resumo, §8 |
| extensão de ordenação/filtro em `/lancamentos` (`status`, `order`) | §5.4, §8 |
| `chave_dedup` proibida no corpo do cliente | §5.6 |
| `GET /auth/status` | §9, §8 |
| extensão `code` (RFC 9457) | §6 |
| `?m=` declarado nos endpoints de leitura | §5.5, §8 |

---

## 1. Donos e premisas

Divisão fixada na mesa (`rodada2-thor.md:14`, `rodada2-vision.md:61`):

- **Contrato HTTP (rotas, status, schemas Zod, `openapi.yaml`) = Stark** (esta seção);
- **Matriz de fronteiras entre camadas = Vision** (regras de conteúdo em §2, ele as encaixa na matriz);
- **DDL/índices = Strange** (`usuario_id NOT NULL` desde a migração 1; índice parcial único de `chave_dedup`; `proveniencia`, `fonte`, `importacao_id`, tabela `importacao` já no P0 — veredito OFX na Sala);
- **Infra/composição = Thor** (env, shutdown, healthz, proxies).

Ordem de escrita defendida e respeitada: regras (SPEC-PROD, Lex) → modelo (Strange) → contratos (esta seção). Meus endpoints finais só são gelados depois da SPEC-PROD congelada (`rodada1-stark.md:91`).

Escopos **cortados e não reabertos**: metas de poupança (nenhum endpoint `/metas` sobrevive — `rodada1-stark.md:99`); OFX (fase 2 — só a porta: schema/índice/tabela no P0, nenhum endpoint de lote).

## 2. Fronteira adapter × domínio — o domínio NÃO importa Nest

Hexagonal em **package único** com fronteira imposta por ferramenta (opção B de `rodada1-stark.md:19-28`, concordada com Vision T1-B):

```
src/
  main.ts                # composition root: pipe, filter, hooks, env
  app.module.ts           # fiação de DI — único lugar com @Module/@Injectable de wiring
  contracts/              # schemas Zod — FONTE única do contrato (§3)
  domain/                 # entidades, value objects, invariantes, portas (Clock, ids)
  application/            # casos de uso + interfaces das portas; recebe Actor
  adapters/
    http/                 # controllers Nest, ExceptionFilter, pipes  (módulos por feature)
    persistence/          # Sqlite*Repositorio implementando as portas
    auth/                 # guard de sessão, cookie, hash de senha
    infra/                # healthz, Clock de sistema
```

**Regras de import (proibido por lint, não por consciência):**

1. `domain/**` e `application/**` **não importam** `@nestjs/*`, `class-validator`, driver de BD, `adapters/**`, nem `Date.now()`/`new Date()` solto (tempo só pela porta `Clock` — `rodada1-stark.md:97`).
2. `adapters/http/**` **não importa persistência** — escrita e leitura passam só pelos casos de uso do `application` (seam de mutação centralizada; veredito Vision→Lex A1 na Sala: seam = regra NOMEADA no `arch:check`).
3. Controllers finos: parse do DTO (Zod) → caso de uso → retorno. **Nenhum `@Injectable()` fora de `app.module.ts`/adaptadores** — composition root única (resposta ao Vision, `rodada2-stark.md:40`).
4. **DTO de fronteira nunca é entidade**: mapeador na borda (restrição do Vision, `rodada2-vision.md:61`).
5. **`Actor`** (hoje sempre o mesmo usuário single-user) é injetado pelo guard na fronteira do `application` e vira parâmetro de porta — `usuario_id NOT NULL` desde a migração 1 paga a evolução multiusuário (`rodada1-stark.md:90`, `rodada2-stark.md:72`).

**Mecanismo (item explícito desta SPEC-TECH, não infraestrutura):** `eslint.config.mjs` com `eslint-plugin-boundaries` (ou `import/no-restricted-paths`) codificando as regras 1-2, executado por:

```
pnpm arch:check   # = eslint --max-warnings 0 ; exit 1 em violação
```

Config nomeada + comando entram na spec; o time liga no CI quando quiser (`briefing.md:26` — CI fora da spec; retiro de `rodada1-stark.md:20` a frase "no CI desde o primeiro commit"). É a prova mecânica da fronteira: arquitetura que não é verificável degrada silenciosamente.

## 3. Fonte única de contrato — Zod fonte, OpenAPI projeção (síntese assinada)

Fechei a fricção T4-A × T4-B da rodada 2 (`rodada2-stark.md:62`, assinada por Vision em `rodada3-lex.md:43` e Spidey em `rodada2-spidey.md:56-59`):

1. **Fonte = schemas Zod em `src/contracts/`** — validação da fronteira, geração do OpenAPI e tipos do front (`z.infer`) saem todos daqui.
2. **`openapi.yaml` é artefato GERADO** na build do backend (`pnpm openapi:generate`, ligado em `predev`/`prebuild`), **versionado no repo e nunca escrito à mão**. Artefato gerado não pode ser fonte — é projeção (correção literal da frase "OpenAPI como fonte única", `rodada2-stark.md:62`).
3. **Front consome `import type` (zero runtime Zod no browser) do workspace `contracts/`** — única exceção documentada à separação de packages (opção C recusada por Vision `rodada2-vision.md:18` e Spidey `rodada2-spidey.md:101`; pré-autorizada em `rodada1-stark.md:28`).
4. **Proibido: tipos TS escritos à mão dos dois lados.** Porta de saída quando front/back se repositoriarem: gerar client do `openapi.yaml` (T4-B, ADR de Nygard).
5. Servidos: `GET /api.yaml` (yaml cru) e `GET /api/docs` (Swagger UI) — confirmado ao Spidey (`rodada2-spidey.md:58`).
6. Restrição do Vision incorporada: **todo schema que vira endpoint vira linha do `openapi.yaml`** — e o inverso também vale (parâmetro consumido pelo front tem que estar declarado, §5.5).

## 4. Módulos NestJS

| Módulo | Controller(s) | Casos de uso | Adaptadores |
|---|---|---|---|
| `AuthModule` | `AuthController` | primeiro-acesso, login, sessão, logout | cookie/sessão (SQLite), Argon2id |
| `CategoriasModule` | `CategoriasController` | CRUD categoria | repositório categorias |
| `ContasModule` | `ContasController` | CRUD conta + saldo inicial; saldos lidos | repositório contas |
| `LancamentosModule` | `LancamentosController` | CRUD, pagar, desfazer-pagamento | repositório lançamentos |
| `RelatoriosModule` | `RelatoriosController` | resumo (leitura pura) | leitura/aggregate SQL |
| `HealthModule` | `HealthController` | healthz (fora de caso de uso) | porta do repositório (`SELECT 1`, `PRAGMA foreign_keys`) |

Convenções: controller = parse Zod → caso de uso → retorno; **zero regra de negócio em controller/service Nest** (service Nest com dados+lógica = anemic domain model, Fowler); módulo Nest só amarra provider; nenhum caso de uso de domínio é `@Injectable`.

## 5. Formatos e convenções do contrato

### 5.1 Dinheiro
`amountCents: integer` (centavos, moeda BRL fixa — `Money` VO no domínio). **Float recusado** (`rodada1-stark.md:45-49`); decimal string recusado. Convenção de nome: **sufixo `Cents` em todo campo monetário** (`valorCents`, `entradasCents`…) — os shapes da rodada 2 escritos sem sufixo (`rodada2-stark.md:63`) significam a mesma coisa; esta seção normaliza. Front formata com `Intl.NumberFormat('pt-BR')` (`rodada2-spidey.md:66`).

### 5.2 Datas
`data: "YYYY-MM-DD"` **sem fuso** — dia de calendário pt-BR (aceite ao Strange, `rodada2-stark.md:24`); `criado_em/atualizado_em` = ISO-8601 UTC `...Z`, **nunca** usados para filtrar competência (`rodada2-spidey.md:86-89`). "Hoje" e atraso saem do **`Clock` do domínio**, nunca de `new Date()` de framework.

### 5.3 Sucesso e falha
Sucesso = JSON de recurso puro (nunca envelope `{data: ...}`). Falha = RFC 9457 (§6).

### 5.4 Paginação e ordenação (`GET` de listas)
- `?page` (default 1) · `?pageSize` (default 100, **máximo 100**) — teto é contrato (OWASP API4; Google SRE *Handling Overload*).
- Resposta: `{ itens, total, page, pageSize }`.
- Ordenação canônica: `data DESC, id DESC`. Parâmetro **`order=data_asc|data_desc`** (default `data_desc`) — canônico é `order` (o `sort` do ataque A2 do Spidey foi renomeado no veredito).
- Filtro **`status=pago|pendente`** (`pendente = pago_em IS NULL`) — vocabulário do domínio; **`atrasado` nunca é valor de filtro** (derivado: `pago_em IS NULL AND data < hoje`, `rodada1-strange.md:27`); para agregado, existe `porStatus.atrasadoCents` (§7).
- "Carregar mais" offset na UI (`rodada2-spidey.md:68-69`); cursor = ADR para o dia que virar cloud (`rodada1-stark.md:61`).

### 5.5 Parâmetro de competência `?m=`
Declarado (opcional) em `GET /relatorios/resumo`, `GET /lancamentos`, `GET /limites` (+ `GET /fechamentos` quando R6 existir). **`/contas` fica de fora** (saldo é sempre-agora) e `/login` é imune (`rodada3-spidey.md:124`).

- Formato: **`^(20\d{2})-(0[1-9]|1[0-2])$`** (regex do Spidey — o `^\d{4}-\d{2}$` inicial aceitava `2026-13`, corrigido no veredito). Front valida antes de enviar (mês inválido nunca sai do cliente, honrando "fallback, nunca erro de tela" do Lex, `rodada2-lex.md:32`); servidor valida estritamente → fora do formato = `400 /problems/validation-error`.
- Default quando ausente: resumo e limites → **mês atual pelo `Clock` do domínio** (nunca `new Date()` no servidor); `/lancamentos` → **sem filtro de mês**.
- **Nota de integração para SPEC-UI/Spidey:** no P0 a **lista de lançamentos não filtra por competência** (veredito do Lex, `rodada3-lex.md:53` — item datado 05/08 tem que aparecer); portanto a store **não envia `m` em `GET /lancamentos` até o P1** (seletor + filtro + salto nascem juntos). A regra "front sempre envia `m`" (`rodada3-spidey.md:126`) vale para os recursos filtráveis por tela: resumo desde o P0, lista/limites a partir do P1. `?m=` na URL rota continua como degrau de deep link, não como base de navegação.

### 5.6 `chave_dedup` — servidor só
`chave_dedup` **não é campo de entrada do cliente**: ausente do schema de entrada e do `openapi.yaml` como input; tentar enviá-lo → `400` (schema Zod `.strict()` / rejeição de chave não declarada). Gerada **somente pelo servidor**, nos adaptadores: seed, OFX (fase 2), fatura (P1, dentro de `POST /contas/:id/faturas/:competencia/pagar`). Índice: `ux_lanc_dedup (usuario_id, chave_dedup) WHERE chave_dedup IS NOT NULL` (Strange). Veredito Spidey A3: aceito (a)+(b); recusados `Idempotency-Key` no P0 (YAGNI) e "aceitar e ignorar" (contrato mentiroso). P0 **não tem fluxo de fatura** — só transferência genérica sem chave (cartão é P1).

### 5.7 Transferência
`tipo ∈ {entrada, saida, transferencia}` (valores ASCII) **no enum desde o P0** (`rodada2-stark.md:36`); schema já modelado por Strange (`rodada1-strange.md:31-33`); UI em P1.

### 5.8 Recorrência
O protótipo tem `recurring` (`rodada1-stark.md:97`), mas **não entra no schema P0** até decisão de Lex (pergunta aberta da rodada 1; recorrência automática = P2, `rodada1-lex.md:6`).

## 6. Validação — dois níveis, nunca misturados

1. **Shape na fronteira → 400.** `StandardSchemaValidationPipe` global (NestJS Docs — Validation: *"schemas already live outside of class-based DTOs"*) executando o schema Zod de cada DTO de entrada (body, query, params). Chave não declarada rejeitada por `.strict()` (equivalente Zod do `forbidNonWhitelisted` que defendi em `rodada1-stark.md:9`; mecanismo por decorator não existe aqui). Exceção lançada em pipe = handler nunca executa (NestJS Docs — Pipes).
2. **Regra de domínio → 409/422.** Invariantes vivem em código puro (`domain/`), lançadas pelo caso de uso: conflito de estado/precondição = `409` + `code` (ex.: lançamento pago → `lancamento-pago`); violação de regra de negócio = `422 /problems/domain-rule`. Validação de entrada **nunca** substitui validação de regra (OWASP Input Validation Cheat Sheet).

## 7. Erros — RFC 9457 `application/problem+json`

`ExceptionFilter` global; **todo** não-2xx responde `application/problem+json`:

```json
{
  "type": "/problems/conflict",
  "title": "Conflito",
  "status": 409,
  "detail": "Lançamento pago não pode ser editado — desfaça o pagamento primeiro",
  "instance": "/api/lancamentos/42",
  "code": "lancamento-pago",
  "errors": [{ "field": "valorCents", "message": "obrigatório" }]
}
```

- `title` fixa por `type` (pt-BR); `detail` pt-BR para humanos — **nunca lógica no front** (branch por `status + type + code`).
- `errors[]` só no 400, campo-a-campo (render da validação).
- **`code`: extensão (RFC 9457 §3) ACEITA pelo Spidey no veredito A2** — **enum fechado** no Zod compartilhado (vira *discriminated union* no front), **opcional** com default por `type` (compat de cliente antigo). Membros iniciais: `lancamento-pago`, `registro-duplicado`, `ja-configurado`; `mes-fechado` nasce junto com R6. **Vale também para `422`** (condição 4 do veredito).

| status | `type` | `code` | Uso |
|---|---|---|---|
| 400 | `/problems/validation-error` | — | shape Zod; `errors[]` |
| 401 | `/problems/unauthenticated` | — | sem sessão / credenciais |
| 404 | `/problems/not-found` | — | recurso inexistente |
| 409 | `/problems/conflict` | `lancamento-pago` \| `registro-duplicado` \| `mes-fechado` \| `ja-configurado` | précondição; **`lancamento-pago` → botão "Desfazer pagamento", não toast** (condição do Lex, `rodada2-lex.md:27`; tabela `code → ação` fica na SPEC-UI) |
| 422 | `/problems/domain-rule` | enum (opcional) | regra de negócio |
| 5xx | `/problems/internal-error` | — | `detail` genérico, **nunca stacktrace** (OWASP) |

Recusado: corpo default do Nest (`message: string|string[]`, formato interno, acopla o front ao framework — `rodada2-stark.md:46`).

## 8. Endpoints

### P0 (walking skeleton — login → categoria → conta → lançamento → saldo)

| Método | Rota | Observação |
|---|---|---|
| GET | `/healthz` · `/healthz/ready` | público, fora do prefixo `/api`; ready = `SELECT 1` + `PRAGMA foreign_keys` **pela porta do repositório**; 200/503; no yaml com `security: []`, tag `infra` |
| POST | `/auth/primeiro-acesso` | público; **one-shot** só com `configurado=false`; corrida → 409 `ja-configurado` (complemento meu, Defesa 4) |
| GET | `/auth/status` | **público** → `{ configurado: boolean }` (veredito A4 do Spidey) |
| POST | `/auth/login` · `/auth/logout` | público / guard |
| GET | `/auth/sessao` | guard → 200 com sessão válida, **401 sem sessão** (semântica mantida — (b) do Spidey recusado) |
| GET/POST | `/categorias` · PUT/DELETE `/categorias/:id` | CRUD |
| GET/POST | `/contas` · PUT/DELETE `/contas/:id` | POST aceita saldo inicial; `GET /contas` devolve por conta `saldoDisponivelCents` (R1, só pago) + `saldoProjetadoCents` (pago+pendente) |
| GET/POST | `/lancamentos` · PUT/DELETE `/lancamentos/:id` | query: `page, pageSize, status, order, m` (§5.4-5.5); **PUT/DELETE de pago = 409 `lancamento-pago`** (R2-amend do Lex, `rodada2-lex.md:27`) |
| POST | `/lancamentos/:id/pagar` | transição (comando, `rodada1-stark.md:43`); invalida lista+resumo+contas (invariante de SPEC-UI) |
| POST | `/lancamentos/:id/desfazer-pagamento` | pré-requisito de editar pago; R1 exige pagar |
| GET | `/relatorios/resumo?m=` | ver shape abaixo |

**`GET /relatorios/resumo?m=` — shape P0** (bases: saldo = R1 pago; entradas/saídas/margem = comprometido pago+pendente, R4 do Lex/Strange, `rodada2-strange.md:48`; subtotal pago via `FILTER (WHERE pago_em IS NOT NULL)`):

```json
{
  "saldo": { "disponivelCents": 0, "projetadoCents": 0 },
  "entradasCents": 0, "saidasCents": 0, "margemCents": 0,
  "porStatus": {
    "pagoCents": 0, "pendenteCents": 0, "atrasadoCents": 0,
    "qtdPago": 0, "qtdPendente": 0, "qtdAtrasado": 0
  },
  "atrasadosGlobais": { "totalCents": 0, "desde": null }
}
```

- Os 4 números de cima = ressalva do Lex ("só os 4 números", `rodada2-lex.md:11`).
- **`porStatus` = escopo da competência** (query com `data >= :inicio_mes AND data <= :fim_mes`): serve os **3 cards de status + `%` da tela de Lançamentos — P0 RATIFICADO por produto** (`SPEC-PROD.md:260`, ratificação confirmada em `review-prod.md:76-77`).
- **`atrasadosGlobais` = escopo GLOBAL** (sem filtro de competência — veredito A4/R1a da Sala:17: *"o ALERTA de atrasados é global, nunca por mês"*) — `totalCents` = `SUM(pago_em IS NULL AND data < :hoje)` **sem** restrição de mês; `desde` = `MIN(data)` da **mesma** query. **Os dois campos saem do mesmo escopo, atômicos** — foi exatamente a falha apontada: `porStatus.atrasadoCents` do mês (SPEC-TECH:932/938) cruzado com `atrasadoDesde` global (SPEC-TECH:941) imprimia "R$ 0 atrasados desde 2026-07" com julho devendo. `desde: null` quando `totalCents = 0` (sem atrasados → alerta oculto, nunca data fantasma). `usuario_id` do `Actor`, `:hoje` pelo `Clock` do domínio. **`atrasadoDesde` top-level absorvido por `atrasadosGlobais.desde`** — um fato, um campo, uma fonte.
- Entrega pronta do servidor: o front **não soma itens** (`rodada1-stark.md:100`); razões derivadas de counts prontos permitidas (`qtdPendente − qtdAtrasado` etc.).
- **RECUSADO** (concordo com quem propôs): mover `atrasadoCents/qtdAtrasado` para o escopo global — mataria "Em dia (N atrasadas)" do mês. Os dois números coexistem, um por escopo.

**Consumos da Visão geral P0:** resumo (4 cards) · `GET /lancamentos?page=1&pageSize=5` (últimos) · `GET /lancamentos?status=pendente&order=data_asc&pageSize=3` (próximos vencimentos — **extensão ACEITA nos vereditos A1 meu e A2 dele**; se não publicada a tempo, o card sai do P0).

### P1

| Rota | Observação |
|---|---|
| `GET /limites?m=` | rota **P1** (veredito Vision→Lex A2: `/limites` sai do menu no P0); leitura limites × realizado (índice `(categoria_id, data)`, leitura pura). **CRUD de limites: a definir na SPEC-PROD** (regra de orçamento não dimensionada) |
| `POST /contas/:id/faturas/:competencia/pagar` | fatura; **servidor** computa `chave_dedup = fatura:{conta_id}:{competencia}`; leitura do ciclo de fatura a especificar junto com a UI |
| `GET /relatorios/*` (resto) | gráficos/relatórios completos; nomes fixados quando a SPEC-PROD congelar |
| — | filtro de competência da lista + seletor de mês + salto de navegação (P1, `rodada3-lex.md:53`); UI de transferência (enum já no P0) |

### P2 / condicionados

| Rota | Observação |
|---|---|
| `GET /fechamentos?m=` | P2 (`rodada1-lex.md:23`); `m` declarado junto com R6 |
| `POST /meses/:ano-mes/fechar` (+ reabertura) | **FORA de P0 e P1** — R6 é ITEM ABERTO do usuário (duas opções em custo/benefício no relatório final, `rodada2-lex.md:44`); nenhum estado de fechamento desenhado antes da escolha; se R6 = "só relatório", não nasce comando nenhum |
| — | recorrência automática (P2, `rodada1-lex.md:6`) — contrato a desenhar; importação OFX em lote = fase 2, fora desta sessão |

## 9. Auth e sessão

- **Cookie de sessão `HttpOnly` + `SameSite=Lax`, sessão server-side** (tabela `session` no SQLite) — XSS não lê; revogação = apagar linha; R8 (sessão curta, `rodada1-lex.md:50`). Front: `credentials: 'include'`, `baseURL` relativo. **Recusado JWT em localStorage** (OWASP Session Management Cheat Sheet).
- **Zero CORS por construção:** dev = Vite 5173 com `server.proxy['/api']` → Nest; prod-like = nginx serve o build e faz proxy de `/api` → `api:3000` (Thor, C2 — `rodada2-thor.md:43-51`). Mesma origem ⇒ cookie seguro sem configuração extra.
- Senha: **Argon2id** (OWASP Password Storage Cheat Sheet); nunca em log/erro.
- Guard autentica e **injeta `Actor`** no `application` (§2.5). `401` → `/login`; exceção da SPEC-UI: `401` com form aberto = banner "sessão expirada", sem redirect (invariante do Spidey).
- **Primeiro acesso:** `GET /auth/status` → `false` ⇒ tela "criar senha inicial" → `POST /auth/primeiro-acesso` (§8). O boot do container **não** cria usuário (fallback recusado, Defesa 4).

## 10. Verificabilidade (artefato + comando)

1. **`openapi.yaml` gerado** (§3) versionado — sem ele, spec de API em prosa = front integrando por chute (`rodada1-stark.md:92`); endossado por Lex (`rodada2-lex.md:45`), Vision (2 restrições), Spidey (`rodada2-spidey.md:58`), Thor (healthz dentro do yaml).
2. **`pnpm arch:check`** — fronteiras §2 (§2.4 acima).
3. **`GET /healthz` + `/healthz/ready`** documentados no yaml (§8).
4. Lifecycle: `PORT`/`HOST` só de env com defaults no `.env.example` (12-factor III/VII); `enableShutdownHooks()` + `app.close()` no SIGTERM, `exit 0` no grace period (12-factor IX) — resposta ao Thor (`rodada2-stark.md:54-56`).

Testes/CI continuam **fora** desta spec (`briefing.md:26`); os itens acima são contrato, não infraestrutura.

## 11. Fontes

- **NestJS Docs — Validation** (docs.nestjs.com/techniques/validation): `whitelist`/`forbidNonWhitelisted`/`transform`; `StandardSchemaValidationPipe` (*"schemas already live outside of class-based DTOs"*; *"The same schemas can drive your OpenAPI document"*).
- **NestJS Docs — Pipes** (docs.nestjs.com/main/pipes): exceção em pipe impede o handler — validação na fronteira.
- **NestJS Docs — HTTP adapter / Performance**: Nest abstrai Express/Fastify — framework é adapter (Express escolhido, `rodada1-stark.md:33`).
- **RFC 9457** (*Problem Details for HTTP APIs*), §3 (*"additional members … allow services to return extra information"*) — corpo de erro e a extensão `code`.
- **RFC 9110** §9 (semântica de status) — mapeamento 400/401/404/409/422/5xx.
- **OWASP Input Validation Cheat Sheet** — allowlist na fronteira, base do 400-vs-409.
- **OWASP API Security Top 10 (2023)** — API4 (teto de paginação), API3 (guard de objeto quando multiusuário).
- **OWASP Session Management + Password Storage Cheat Sheets** — cookie de sessão e Argon2id.
- **12-factor III/VII/IX** — env, backing services, shutdown.
- **Google SRE Book — *Handling Overload*** — limite de trabalho por requisição (pageSize).
- **Eric Evans, DDD (2003)** — aplicação orquestra, domínio não conhece o meio; **Alistair Cockburn, Ports & Adapters (2005)** — fala com o mundo só por portas; **Martin Fowler, *AnemicDomainModel*** — regra não mora em service Nest.
- **Nygard/Cunningham, *Documenting Architecture Decisions* (2011)** — ADRs registrados (offset pagination, Express, cookie, porta de geração de client).
