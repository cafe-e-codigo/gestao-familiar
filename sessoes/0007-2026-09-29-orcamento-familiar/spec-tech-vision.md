> **DRAFT superado** — versão canônica: `specs/SPEC-TECH.md` (integração + correções). Arquivo de processo da sessão 0007; não seguir para construção.

# SPEC-TECH — Seção Vision (Arquitetura) — Sessão 0007 · Orçamento Familiar MVP

**Dono desta seção:** Vision (assento de Arquitetura). **Escopo:** camadas e fronteiras hexagonais,
mapeamento DDD sobre NestJS, contratos entre camadas, `pnpm arch:check`, decisões (ADR-resumo),
C4 nível 1 em texto. **Fora desta seção:** endpoints/validação (Stark), schema/migrações (Strange),
Docker/compose/scripts (Thor) — integrados por mim em `specs/SPEC-TECH.md`.

**Fonte:** rodadas 1-3 deste assento (`rodada1-vision.md`, `rodada2-vision.md`, `rodada3-vision.md`)
+ vereditos da nota "Sala de Confronto". Base de código: **inexistente** (projeto nasce do zero —
diretriz fixa 5, `briefing.md:18`); nenhuma citação `arquivo:linha` de código próprio é possível
nesta fase. Toda decisão abaixo remete a diretriz fixa, a veredito de confronto ou está marcada
como decisão/recomendação (`briefing.md:48`).

---

## 1. Visão geral — o que é o sistema (e o que ele não é)

Monolito modular de **um único package** com **núcleo hexagonal puro**: `domain` e `application`
em TypeScript puro, sem **nenhum** import de `@nestjs/*`, `class-validator`, decorator, driver de
banco (`better-sqlite3`/Kysely) ou schema Zod. NestJS entra apenas como **adaptador de entrada**
(controllers/guards/mappers de fronteira) + **composition root** (fiação de DI existe só em
`infrastructure/`). A persistência é **adaptador de saída** implementando portas (interfaces)
declaradas na camada de aplicação.

As duas trocas prometidas pelo briefing — SQLite→PostgreSQL (`briefing.md:24`) e
single-user→multiusuário (`briefing.md:23`) — são, por desenho, **troca de adaptador**, não
refactor de domínio. Essa é a métrica que valida a estrutura: se a troca exigir mexer em
`domain/`, o desenho falhou.

**O que o sistema não é no MVP:** não é serviço cloud (localhost, diretriz fixa 3), não é
multi-thread/nem multi-writer (single-user, `rodada2-lex.md` §1), não tem sistema externo
integrado (sem IdP, sem gateway, sem API de terceiros — sem isso não há anti-corruption layer e
não inventamos uma), não tem OFX (fase 2, `briefing.md:30`), não tem metas de poupança
(`briefing.md:29`).

---

## 2. C4 nível 1 — contexto do sistema (descrito em texto; draw.io no pós-conselho)

> O diagrama C4 nível 1 e nível 3 em `.drawio` é dever pós-conselho deste assento; aqui fica a
> descrição normativa que o diagrama deve obedecer (fonte: Cockburn, *Hexagonal Architecture*;
> C4 de Simon Brown — nível 1 = sistema como caixa preta + atores/externos).

**Atores:**
- **Usuário local (ator primário, único no MVP)** — pessoa que usa o app no próprio computador,
  pt-BR, R$. Interage via **navegador** com a SPA Vue. Autentica-se com **usuário+senha local**
  (sem IdP externo — `briefing.md:28`). No MVP o `ownerId` existe no modelo mas há um único
  usuário real; a sessão é cookie HttpOnly server-side (curta — R8 de Lex).

**Sistema:**
- **Orçamento Familiar (MVP)** — caixa preta único do nível 1: monolito contendo API NestJS +
  SPA Vue, exposta em `localhost` (HTTP). Duas portas de interface: (a) interface HTTP para o
  navegador (`/api/*` + SPA servida), (b) porta de infraestrutura opcupada só por
  processos/comandos: `pnpm db:migrate`, `pnpm db:backup`, `pnpm arch:check`, `GET /healthz`.

**Externos (não-humano, fora do sistema):**
- **Arquivo SQLite** (`DATABASE_URL`) — persistência; dentro de volume/bind montado pelo Docker.
  É *recurso anexado* (12-factor IV): hoje arquivo SQLite, amanhã PostgreSQL — para o nível 1,
  a caixa "banco" **não muda de forma**, muda o recurso atrás da mesma porta.
- **Sistema de arquivos / relógio da máquina** — `Clock` é porta do domínio ("hoje" vem do
  relógio injetado, não de `new Date()` espalhado), mas o *runtime* é externo ao sistema.
- **Docker/Compose (host)** — orquestra; não é ator humano.

**Fluxos de nível 1 (texto):**
1. Usuário → SPA (navega) → `fetch` só no módulo único de API → HTTP `/api/*` → sistema.
2. Sistema → SQLite (leitura/escrita via adaptador de saída).
3. Operador (= o próprio usuário) → `docker compose up --build --wait` → sobe api+web+db
   (one-shot de migração antes da api — ver seção Strange/Thor).
4. Sistema expõe `GET /healthz` (sem auth, fora de caso de uso) → Docker healthcheck consome.

**Trust boundary:** uma — localhost single-machine. Não há fronteira de rede pública no MVP;
a única superfície de autenticação é o cookie de sessão sobre HTTP local. Consequência: **não**
projetamos CSRF tokens, rate limiting ou CORS multi-origin no MVP (quando cloud vier, vira ADR
novo, não premissa escondida).

---

## 3. Camadas e fronteiras hexagonais

### 3.1 As três camadas (T5 — sem "core/" extra)

| Camada | Conteúdo | Regra de dependência |
|---|---|---|
| `domain/` | Entidades, value objects, invariantes, erros de domínio, linguagem ubíqua. **TS puro.** | Não importa **nada** das outras camadas nem de framework/DB/validador. |
| `application/` | Casos de uso (funções/serviços puros) + **portas** (interfaces de repositório, `AuthGateway`, `Clock`). | Importa `domain/` **e nada mais** (nem Nest, nem Zod, nem driver, nem `contracts/`). |
| `adapters/` | `http/` (controllers, guards, mappers, filters), `persistence/` (implementação das portas), `cli/`/`process/` (migração/seed quando forem código). | Importa `application/` (portas) e o framework/recurso; **nunca** um adapter importa outro de lado oposto sem passar pela aplicação (ver §6). |
| `infrastructure/` (composition root) | `main.ts`, módulos Nest, `providers` (tokens → implementações), config/env, boot checks. | **Único** lugar com `@Injectable()`, tokens de DI e imports de todos os lados. |

O hexágono de Cockburn é a **forma** dessas fronteiras (portas de entrada = `http/` + futuros
adaptadores de entrada; portas de saída = `persistence/` + saídas futuras), não uma quarta camada.
A regra de dependência para dentro (Clean) é o *enforcement*; o DDD tático é o *conteúdo* do
`domain/` — glossário fixado: **hexagonal = forma, regra de dependência = enforcement, DDD tático =
conteúdo** (resposta à D1 — `briefing.md:17` tratava os três como sinônimos).

### 3.2 Estrutura de diretórios (contrato espacial)

```
orcamento-familiar/
├── eslint.config.mjs          # fronteiras + proibições (§6)
├── contracts/                 # ÚNICO workspace do MVP — schemas Zod (fonte do contrato, §5.4)
├── src/
│   ├── domain/                # entidades/VOs/invariantes/erros — TS puro, zero imports externos
│   ├── application/           # casos de uso + portas (interfaces) — TS puro
│   ├── adapters/
│   │   ├── http/              # controllers, mappers, exception filters, pipes (Seção II §2)
│   │   ├── auth/              # guard de sessão, cookie, hash — implementa AuthGateway
│   │   ├── persistence/       # implementação das portas (better-sqlite3 encapsulado)
│   │   ├── infra/             # healthz, Clock de sistema
│   │   └── ofx/               # FASE 2 — não existe no P0 (ADR-06)
│   └── infrastructure/        # composition root: main, módulos, providers, config, boot checks
├── migrations/                # SQL versionado (dono: Strange)
├── docker/, scripts/          # Dockerfile, compose, atalhos (dono: Thor)
└── <spa vue>                  # estrutura do front é da SPEC-UI (dono: Spidey)
```

`domain/` e `application/` ficam num **package único** hoje (opção T1-B); a migração para
`packages/domain` é mover diretório + criar `package.json` — um comando, quando (e só quando)
existir segundo consumidor do domínio. **Exceção já existente:** `contracts/` é workspace desde o
P0 porque o segundo consumidor **hoje** existe na fronteira de contrato (api + web) — ver ADR-05.

### 3.3 Matriz de fronteiras (a autoridade deste documento)

| De \ Para | domain | application | contracts (Zod) | adapters/* | infrastructure | driver/DB | @nestjs/* | class-validator |
|---|---|---|---|---|---|---|---|---|
| `domain/` | — | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ |
| `application/` | ✓ | — | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ |
| `adapters/http/` | ✗ direto | ✓ (casos de uso) | ✓ | ✗ persistência (§6) | ✗ | ✗ | ✓ | ✗ |
| `adapters/persistence/` | ✗ direto | ✓ (portas) | ✗ | ✓ | ✗ | ✓ (só aqui) | ✓ | ✗ |
| `infrastructure/` | ✓ | ✓ | ✓ | ✓ | — | ✓ | ✓ | ✓ |
| `<spa vue>` | ✗ | ✗ | ✓ (**só `import type`** + runtime dos schemas) | ✗ | ✗ | ✗ | ✗ | ✗ |

- "✗ direto" = pode usar tipos publicados pela aplicação, mas a escrita/leitura de estado passa
  pelo caso de uso (§6 regra R3).
- `class-validator` é **proibido em todo o núcleo**; validação de fronteira é Zod em `contracts/`
  (dono do DTO de entrada: Stark — `rodada2-vision.md` §1-1).

---

## 4. Mapeamento DDD sobre NestJS (domínio sem import de framework)

### 4.1 Conceitos táticos → código (o que é o quê)

| DDD (Evans) | Neste projeto | Regra |
|---|---|---|
| **Modelo de domínio / linguagem ubíqua** | Nomes de casos de uso e entidades em pt-BR coerentes com SPEC-PROD: `Lancamento`, `Conta`, `Categoria`, `registrarLancamento`, `pagar`, `desfazerPagamento`, `competencia`. | Sem tradução no meio do código: o termo da SPEC-PROD é o nome da função. |
| **Agregado** | `Lancamento` (raiz), `Conta` (raiz), `Categoria` (raiz). | Identidade + invariantes dentro do agregado; cruzar agregado = referência por id, nunca por objeto. |
| **Entidade** | Classe TS com id (VO) e mutação controlada por métodos (`pagar()`, `desfazerPagamento()`, `estornar`…). | **Sem decorator** — `@Entity`, `@Column`, `@Injectable` proibidos em `domain/`. Persistência é assunto do adaptador. |
| **Value Object** | `Dinheiro` (int centavos + `moeda: 'BRL'`), `Competencia` (`AAAA-MM`), `Identidade`, `Proveniencia` (`'manual'` no P0). | Imutáveis; igualdade estrutural; criação com validação no próprio VO (não no controller). |
| **Repositório** | **Porta** no `application/` (`LancamentoRepositorio`, `ContaRepositorio`, `CategoriaRepositorio`), implementada em `adapters/persistence/`. | Fronteira do agregado (Evans): uma porta por agregado; nunca expor tabela/join para cima. |
| **Serviço de domínio** | Função pura em `domain/` quando a regra não cabe em uma entidade (ex.: cálculo de saldo projetado). | Sem estado, sem I/O — se precisa de repositório, é caso de uso (application). |
| **Casos de uso / application service** | Funções em `application/`: orquestram agregados pelas portas, transação, autorização de escopo (`ownerId`). | O **único** componente que escreve estado (regra R3, §6). |
| **Contexto delimitado** | **Um só**: Orçamento Familiar. | Sem sub-contextos e sem anti-corruption layer no MVP (não há sistema externo). |

### 4.2 Como o Nest encaixa (sem contaminar o núcleo)

- **Entity → classe pura.** O Nest/ORM nunca vê a entidade de domínio. O adaptador de persistência
  converte linha ↔ agregado (mappers próprios, não `class-transformer` espalhado no domínio).
- **Controller → adaptador de entrada.** Fino: valida fronteira (Zod via `contracts/`), mapeia
  DTO → comando de domínio, chama **um** caso de uso, mapeia resultado → DTO de saída. Sem regra
  de negócio, sem consulta direta a repositório (§6, R3).
- **Service do Nest → inexistente no núcleo.** Casos de uso são classes/funções TS normais; se o
  time quiser `@Injectable()` neles **só** é permitido via binding no composition root
  (estratégia `useFactory` mapeando a classe pura) — o decorator em si nunca é escrito dentro de
  `application/`.
- **Guard → adaptador de entrada** que depende da porta `AuthGateway` (sessão), não de
  `RequestService` do Nest no domínio. `@CurrentUser()`/decorator de request vive em `http/`.
- **Provider/DI → composition root única.** Tokens de DI e `@Injectable()` só em
  `infrastructure/` (verificado por lint, §6 R4). O `main.ts`/módulo monta: porta → implementação.
- **Pipe/ValidationPipe → Zod na fronteira** (`contracts/`), não `class-validator`. Erros de
  validação → 400/422 com contrato de erro (§5.5).
- **Módulo Nest → agrupamento de rotas**, não de domínio. Um módulo `LancamentosModule` contém o
  controller e aponta para o caso de uso; **não** significa que `domain/` tem "módulo".

### 4.3 Direção das dependências (a única diagrama que precisa existir)

```
 [SPA Vue] --HTTP--> [adapters/http] --comandos--> [application] --portas--> [adapters/persistence]
                          |                          |      ^                     |
                          |                          v      |                     v
                          |                       [domain]  |                 [SQLite/driver]
                          |                                 |
                     [contracts/Zod]              [infrastructure/composition root]
                     (tipos p/ front)                     (único ponto de wiring)
```

Setas de dependência de código: `http → application → domain`; `persistence → application(portas) → domain(tipos)`;
`infrastructure → tudo`. **Nenhuma seta volta.** O front só conversa com o sistema por HTTP e por
`import type` de `contracts/` (zero runtime compartilhado além dos schemas Zod, que o front usa
para validar antes de enviar — ADR-05).

---

## 5. Contratos entre camadas

### 5.1 Entrada: HTTP → caso de uso

1. **Fronteira:** request passa pelo schema Zod correspondente (em `contracts/`, dono Stark) —
   `ValidationPipe` do Nest com o schema da fronteira, `forbidNonWhitelisted`.
2. **Mapeamento:** `http/` converte DTO válido em **comando** (tipo TS puro, imutável) —
   ex.: `RegistrarLancamentoCmd { contaId, categoriaId, tipo, valorCentavos, data, descricao?, fonte?, chaveDedup? }`.
   A entidade **nunca vaza pela rota** nem o DTO chega no domínio.
3. **Caso de uso:** `application.registrarLancamento(cmd)` carrega agregados pelas portas,
   aplica invariantes, grava, retorna **resultado** tipado (`{ id }` ou agregado resumido).
4. **Saída:** `http/` mapeia resultado → DTO de saída do contrato OpenAPI. Ciclo fecha.

### 5.2 Portas (assinatura e P0)

- **Assín­cronas desde a migração 1** (ADR-02): `Promise<T>` em todas as portas — é o que torna
  SQLite→Postgres troca de adaptador sem refactor transversal.
- **P0 = 5 portas + 2 adaptadores** (fechado na mesa, `rodada2-vision.md` §2):
  1. `LancamentoRepositorio` (CRUD + paginar + pagar/desfazer + consultas de resumo/por status)
  2. `ContaRepositorio`
  3. `CategoriaRepositorio`
  4. `AuthGateway` (login/sessão/logout — implementação em `http`+`persistence` de sessão)
  5. `Clock` (`hoje()`, `agora()` — competência "atual" vem daqui, nunca `new Date()` direto)
- Adaptadores: `http/` (entrada) e `persistence/` (saída). Nenhuma porta vazia, nenhum stub
  (YAGNI — Fowler). Porta OFX: **não existe interface** no P0 (ADR-06).
- `ownerId` é **parâmetro de porta** (escopo por dono desde a migração 1 — ADR-04), não guard
  global — para não virar mecanismo órfão (lição 0006: `CompanyPolicy` 75 linhas / zero chamadas).

### 5.3 Escrita: quem pode mudar estado

Só casos de uso (`application/`) escrevem por portas. Controllers leem? **Não** — controllers
sempre passam por caso de uso (leitura incluída); a separação leitura/escrita vive *dentro* do
application layer (comandos vs queries), não em camadas paralelas. Isso mantém uma única porta de
entrada programática para futuros adaptadores (CLI, importador, testes) e torna o guard de
fechamento mensal um **ponto único de interceptação** quando R6 decidir (seam — ADR-07).

### 5.4 Contrato front↔back (fonte única — texto corrigido pela rodada 3)

- **Fonte:** schemas **Zod** no workspace `contracts/` (dono: Stark).
- **Front:** `import type` (`z.infer`) — **nenhum passo de geração no dev loop**, zero runtime
  duplicado (veredito A2 da rodada 3: recusado "OpenAPI como fonte única" e recusado tipos à mão
  dos dois lados — `rodada3-vision.md` §2-A2).
- **Saída/_documento:** `openapi.yaml` **gerado** na build do backend a partir dos Zod — artefato
  de documentação e porta de saída (se front/back se separarem algum dia: gerador de cliente vira
  ADR, não premissa). Artefato gerado não é fonte.
- **Dinheiro na fronteira:** centavos inteiros no contrato; formatação pt-BR (`Intl.NumberFormat`,
  `pt-BR`, `BRL`) **só no front** — nunca formatado pelo backend (fronteira de apresentação).

### 5.5 Erros entre camadas

- `domain/` lança **erros de domínio** (`SaldoInsuficienteError`, `LancamentoJaPagoError`,
  `CompetenciaFechadaError` — só quando R6 existir) como classes TS puras.
- `application/` envolve em resultado/erro de caso de uso (sem try/catch de framework).
- `adapters/http/` (exception filter) mapeia erro de domínio → status + corpo **RFC 9457**
  (`type`, `title`, `status`, `detail`, `code` opcional) — contrato de erro único, inclusive 422
  de regra de domínio e 409 de conflito (alinhado ao veredito do confronto Spidey×Stark sobre
  `code`→ação na SPEC-UI).
- `domain/` e `application/` **nunca** importam `HttpException` do Nest (matriz §3.3).

### 5.6 Dados entre camadas (invariante)

- Colunas são assunto de `persistence/` + migrações (dono Strange); o agregado não conhece nomes
  de coluna (não usar `@Column` — não há ORM no núcleo; conversão manual/ Kysely no adaptador).
- Dinheiro: **INTEGER centavos** + coluna `moeda`; proibido REAL/float em qualquer camada.
- `ownerId` preenchido na porta, derivado da sessão no caso de uso (nunca vindo do corpo do
  request — confiável só o que sai do `AuthGateway`).

---

## 6. `pnpm arch:check` — a prova mecânica de desacopla­mento

**Entregável explícito da SPEC-TECH** (D3 fechada; aceita pelo Stark como item de spec, não de
infra — veredito registrado em `rodada2-vision.md` §1-2): o desacopla­mento é **verificável**,
não prometido (fitness function — Ford/Ford/Kua). Testes/CI continuam fora do escopo
(`briefing.md:26`), mas o comando existe e roda local — é o enforcement que faltava para a
diretriz fixa 4 não virar claim.

**Artefatos:** `eslint.config.mjs` (plugin `eslint-plugin-boundaries` ou
`import/no-restricted-paths`) + script `pnpm arch:check` = `eslint --max-warnings 0` (exit 1 em
violação). Config: dono **Stark**; regras/matriz: dono **Vision** (§3.3).

**Regras nomeadas (as linhas que o comando impõe):**

| # | Regra | Origem |
|---|---|---|
| **R1** | `domain/` não importa: `application/`, `contracts/`, `adapters/**`, `infrastructure/**`, `@nestjs/*`, `class-validator`, `class-transformer`, Zod, driver (`better-sqlite3`, `kysely`). | Diretriz fixa 4; matriz da mesa. |
| **R2** | `application/` não importa: `contracts/`, `adapters/**`, `infrastructure/**`, `@nestjs/*`, `class-validator`, driver. (Importa `domain/` — único vizinho.) | Idem. |
| **R3** | **Nenhum adaptador importa outro adaptador:** `adapters/http/**` e `adapters/auth/**` não importam `adapters/persistence/**` nem repositório algum — controllers e guards falam **só** com casos de uso/portas do `application/`; escrita de estado exclusivamente via `application/`. | **Veredito do confronto A1 (Lex ACEITO, opção a)** — fecha o "seam de mutação centralizada": retrofit do guard de fechamento passa a ser enumerável, não estimativa cega. |
| **R4** | `@Injectable()`, tokens de DI e `useFactory` só em `infrastructure/**` (composition root única). | Posição §1; dúvidas fechadas com Stark. |
| **R5** | `class-validator` proibido em todo `src/` exceto `infrastructure/` (se o Nest exigir internamente); validação de fronteira = Zod em `contracts/`. | ADR-05 + §5.4. |
| **R6** | `fetch`/`axios` fora de `adapters/http` e do módulo de API do front proibido — fronteira HTTP com ponto único trocável. | Compromisso com Spidey (`rodada1-spidey.md`). |

**Limite honesto do enforcement (dito, não escondido):** lint impede imports, não impede
`eslint-disable` pontual — por isso R3 e R4 aparecem também nesta spec como regra de code review
("convenção escrita" + "comando que falha" = duas camadas; só a primeira é contornável em 1
linha, a segunda gera barulho imediato). Nenhuma R exige CI para valer no MVP.

---

## 7. Decisões de arquitetura (ADR-resumo)

Formato Nygard (*Documenting Architecture Decisions*, 2007): contexto → decisão → consequência.

| ADR | Contexto | Decisão | Consequência |
|---|---|---|---|
| **ADR-01 — Monolito modular com núcleo hexagonal puro (T1-B)** | Diretriz fixa 4 exige domínio desacoplado; tooling de workspaces no dia 1 é caro para MVP single-user. | `src/` único com fronteira imposta por lint; `packages/` só se houver segundo consumidor do domínio (mover dir = 1 comando). Exceção: `contracts/` é workspace desde o P0 (ADR-05). | Troca de framework = trocar adaptador. Risco: convenção contornável por `eslint-disable` — mitigado por R1-R6 + revisão. |
| **ADR-02 — Portas assíncronas desde a migração 1 (T3-A)** | SQLite (`better-sqlite3`) é síncrono; Postgres é assíncrono. | Todas as portas devolvem `Promise<T>`; driver é detalhe do adaptador. | `await` propagado (custo irrisório em ~8 casos de uso); troca de banco sem refactor transversal. |
| **ADR-03 — Dinheiro em centavos + coluna `moeda`** | pt-BR/R$ (`briefing.md:25`); float é erro clássico em financeiro. | INTEGER centavos em todas as camadas; formatação `Intl.NumberFormat('pt-BR')` só no front. | Zero arredondamento no núcleo; conversão futura multi-moeda não mexe em esquema (moeda já existe). |
| **ADR-04 — `ownerId` + escopo por dono desde a migração 1 (T6-A)** | `briefing.md:23` manda "prever multiusuário sem criar dívida" (D4). | 1 coluna + parâmetro de porta desde a migração 1; escopo mora no application, não em guard global. | Migração futura = backfill; sem mecanismo órfão (lição 0006). |
| **ADR-05 — Zod em `contracts/` = fonte do contrato; front só `import type`; `openapi.yaml` gerado** | T4 colisão (meu decreto "OpenAPI fonte única" × Spidey "sem geração" × síntese Stark). Veredito da rodada 3 (Lex A2 ACEITO). | Workspace `contracts/`: schemas Zod são a fonte; front importa tipos sem gerador; `openapi.yaml` = artefato gerado na build (documentação + porta de saída). Proibido tipos à mão nos dois lados. | Zero passo de geração no dev loop; se repositórios se separarem, ADR novo ativa gerador de cliente sobre o yaml. |
| **ADR-06 — Porta de OFX: schema + proveniência exercitados, lote na fase 2 (texto único)** | `briefing.md:30` manda "manter a porta aberta"; YAGNI proíbe stub. Veredito rodada 3 (Lex A1 ACEITO). | No P0: (1) lançamento aceita `fonte` opcional (default `'manual'`) + `proveniencia`/`chave_dedup`/índice parcial único + tabela `importacao`; (2) criação é caso de uso real (consumido pelo POST manual). **`registrarLancamentosEmLote` + `adapters/ofx/` nascem juntos na fase 2.** Sem UI/endpoint vazio. T2-A da rodada 1 está carimbada SUPERADA. | Porta "aberta" = schema e regra de criação prontos; nenhum código morto no P0. |
| **ADR-07 — Seam de mutação = regra R3 do `arch:check`** | Confronto A1: premissa em prosa não protegia nada; lint acordado era unidirecional. Lex ACEITOU (opção a). | Escrita de estado só via `application/` — regra nomeada no comando. Claim de "retrofit S" do guard de fechamento rebaixada para **condicional ao enforcement**. | Ponto único de interceptação quando (se) R6 aprovar congelamento; sem a regra, retrofit era caça a caminhos. |
| **ADR-08 — R6 (fechamento mensal) fora do núcleo no P0** | Lex recomenda congelamento opcional remetendo ao usuário; presidente decidiu: **R6 = item aberto de produto** (rodada3, defesa A3). | P0 = relatório derivado (leitura pura, sem estado de competência). Se o usuário escolher congelamento: estado aberto/fechado entra como **expand aditivo** (migração aditiva + caso de uso), fatura ≠ fechamento mensal. | Nenhum agregado com estado morto no P0; mudança futura é aditiva, não refactor. |
| **ADR-09 — `/healthz` é adaptador de infra, fora do hexagonal** | Thor define contrato, Stark implementa (rodada 2). | Rota sem auth, fora do prefixo `/api`, fora de caso de uso/domínio; `SELECT 1` pela porta do repositório; 200/503. | Healthcheck não pode partir se o domínio mudar; não contamina núcleo. |
| **ADR-10 — Config por env, caminho absoluto, fail-fast** | 12-factor III; vereditos Thor/Strange (caminho absoluto, `DATABASE_URL` genérico desde o dia 1). | `DATABASE_URL` genérico (não `SQLITE_*`), caminho absoluto nos dois ambientes, boot aborta se relativo/inacessível; `PORT`/`HOST` de env. | Mesmo código sem `if` de ambiente; detecção de erro no boot, não no primeiro request. |

**Itens que a SPEC-TECH NÃO decide aqui (donos corretos):** schema/DDL e migrações (Strange),
endpoints/validação de payload (Stark), compose/volumes/UID/backup (Thor), árvore de rotas e
estados de UI (Spidey), escopo/regras de produto e atrasados/alerta global (Lex, SPEC-PROD).

---

## 8. Riscos e evolução prevista (sem inventar agora)

| Evolução prometida | Gatilho | O que já está pago hoje |
|---|---|---|
| SQLite → PostgreSQL | quando o arquivo não bastar | ADR-02 (portas async), ADR-10 (`DATABASE_URL`), driver isolado em `persistence/` |
| Single → multiusuário | quando houver 2º usuário | ADR-04 (`ownerId` na migração 1, escopo na porta) |
| OFX / importador | fase 2, usuário+engenharia | ADR-06 (schema/proveniência/dedup + caso de uso de criação) |
| Front/back em repos separados | se o time crescer | ADR-05 (`openapi.yaml` gerado já existe como artefato) |
| Framework ≠ Nest | se Nest morrer | ADR-01 + R1/R4 (núcleo sem import de framework; adapters são a única parte a reescrever) |
| R6 congelamento | decisão do usuário | ADR-08 (relatório derivado no P0; estado aditivo depois) + ADR-07 (ponto único de escrita) |
| Domínio como package separado | 2º consumidor do domínio | ADR-01 (mover dir + `package.json` = 1 comando) |

**Riscos assumidos (dito ao usuário):** (1) lint é convenção + comando local — contornável por 1
linha de disable; mitigação = revisão + R-rules no review; (2) sem CI/na spec, nada re-executa o
`arch:check` sozinho — o comando falha quando alguém roda, não quando esquece; (3) monolito
single-user não exercita contenção de concorrência (ok para o escopo).

---

## 9. Pendências desta seção

- **Integração** desta seção com as de Stark/Strange/Thor em `specs/SPEC-TECH.md` — feita pelo
  Vision após os 3 arquivos existirem (dono: Vision, D6).
- **C4 níveis 1 e 3 em `.drawio`** — pós-conselho (esta seção traz o nível 1 em texto como
  contrato do diagrama).
- Nenhuma dúvida de arquitetura ABERTA restante: as 8 da rodada 1/2 estão fechadas e os 4 ataques
  recebidos na rodada 3 foram ACEITOS (`rodada3-vision.md` §2; Sala linhas 18-20).
