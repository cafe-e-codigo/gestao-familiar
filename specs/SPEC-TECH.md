# SPEC-TECH — Orçamento Familiar MVP — Sessão 0007 (documento consolidado)

**Integração: Vision** (dono da SPEC-TECH — `briefing.md:39`, divisão de donos D6 da rodada 2).
**Data:** 29/09/2026. **Natureza:** especificação de engenharia **sem código** — o projeto nasce do
zero (diretriz fixa 5, `briefing.md:18`); claims de código citam protótipo de referência (somente
leitura) ou as rodadas. **Testes/CI fora desta spec** (`briefing.md:26`); os itens de
verificabilidade listados são **contrato**, não infraestrutura.

## 0. Composição e regra de precedência

| Seção | Título | Dono | Arquivo-fonte (`$OUT` da sessão 0007) |
|---|---|---|---|
| **I** | Arquitetura: camadas e fronteiras hexagonais, DDD sobre Nest, contratos entre camadas, `pnpm arch:check`, ADRs, C4 nível 1 | Vision | `spec-tech-vision.md` |
| **II** | Backend/API: módulos Nest, contrato HTTP, validação, erros RFC 9457, endpoints, auth | Stark | `spec-tech-stark.md` |
| **III** | Dados: modelo, DDL, consultas canônicas, migrações/rollback, integridade, caminho Postgres | Strange | `spec-tech-strange.md` |
| **IV** | Infra/Ops: modos de execução, compose, `/healthz`, persistência operacional, config, scripts, cloud | Thor | `spec-tech-thor.md` |

**Regras de precedência desta integração:**

1. Cada seção é **autoridade no escopo do seu dono** (divisão fixada na rodada 2: contrato HTTP =
   Stark; DDL/migrações = Strange; compose/env/healthz = Thor; fronteiras/ADRs/C4 = Vision;
   escopo/regras de produto = Lex na SPEC-PROD).
2. Onde duas seções **divergem**, vale a **Resolução** da tabela §0.2 (incoerências apontadas pelo
   integrador). Estados: RESOLVIDA (por ownership ou por veredito da Sala) · PENDENTE (dono
   confirmar — não bloqueia a leitura do resto) · DIVERGÊNCIA (escalar ao relatório final).
3. Escopos cortados pelo produto **não são reabertos** nesta spec: OFX (fase 2 — só schema/
   proveniência/dedup no P0, ADR-06), metas de poupança, recorrência automática (P2), TLS no MVP
   (risco aceito e registrado por Lex).

## Índice

- **§0** — Composição, incoerências da integração (§0.2), registro unificado de ADRs (§0.3)
- **Seção I (Vision)** — arquitetura, C4 nível 1 em texto, matriz de fronteiras, DDD→Nest,
  contratos entre camadas, `arch:check` (R1-R7), ADR-01..10, riscos/evolução
- **Seção II (Stark)** — fronteira adapter×domínio, fonte única de contrato (Zod→OpenAPI),
  módulos, formatos e convenções, validação, erros, endpoints P0/P1/P2, auth, verificabilidade
- **Seção III (Strange)** — decisões canônicas D1-D16, modelo (DDL P0), consultas e asserções,
  migração/rollback, integridade em runtime, Postgres futuro, ban list, provas P1-P10
- **Seção IV (Thor)** — modos 1-3, compose, `/healthz`, persistência/backups, runner/migrações,
  env, scripts pnpm, cloud, segurança/limitações, critérios de aceite

## 0.2 Incoerências apontadas na integração (quatro olhos do integrador)

Leitura cruzada das 4 seções + vereditos da Sala de Confronto. Nenhuma altera o núcleo da
arquitetura; as materiais são de **backup**.

| ID | Divergência (afirmação × afirmação) | Onde | Resolução / Estado |
|---|---|---|---|
| **INC-1** | Destino do backup no modo prod-like: **bind `./backups` no host** (Thor) × **named volume `orcamento_backups` `external: true`** (Strange) | Seção IV §2.2/§4.4 × Seção III §5.2/D12 | **RESOLVIDA por ownership** — o mount é decisão de compose, dono Thor: bind `./backups:/backups` somente no serviço `db` (`.gitignore`+`.dockerignore` excluem). O runner (Strange) não muda: lê `BACKUP_DIR`. Ambas sobrevivem a `down -v`; só o bind é inspecionável sem Docker. **Corpo corrigido na passada do `review-tech` C3** — §5.2 e §10-M2 agora trazem o bind; a "named volume" saiu. |
| **INC-2** | Retenção de snapshots: **5** (Thor §4.4) × **3** (Strange §5.1/D12/M3) | IV §4.4 × III §5.1, D12, M3 | **RESOLVIDA — retenção 5.** Os drafts convergiram (`spec-tech-strange.md:429` "5 — convergido com `spec-tech-thor.md` §4.4") e o corpo já usava 5 (§5.1 passo 3, D12, IV §4.4); as linhas obsoletas "3" (III §10-M3, §9-P4) foram corrigidas na passada do `review-tech` C3. |
| **INC-3** | Frequência do `VACUUM INTO`: **antes de TODA migração** (Thor, com nota "meu corte 'só destrutiva' foi recusado com razão") × **só em migração `-- @destructive`** (Strange, alegando "moldura Thor aceita na Rodada 4 + diretriz do presidente") | IV §4.4 × III D12/§5.1/M1 | **RESOLVIDA — antes de TODA migração.** A Sala registra o veredito do alvo Strange: *RECUSADO* o "só destrutiva" → "mantém snapshot pré-toda migração" (linhas 29/37 da nota); os drafts convergiram (`spec-tech-strange.md:427` — a "moldura Thor aceita na Rodada 4" **não consta em Sala nem em briefing/pauta**, grep negativo) e o Thor mantém o mesmo enunciado (IV §4.4). A frase fantasma "moldura Thor aceita nesta consolidação" foi removida de III §5.2 e III §10-M1 na passada do `review-tech` C3. |
| **INC-4** | Rotas de health: `/healthz` + `/healthz/ready` (Stark) × `/healthz/live` + `/healthz/ready` (Thor) | II §8 × IV §3 | **RESOLVIDA por ownership** — o contrato do health é do Thor (rodada 2): canônico **`/healthz/live` + `/healthz/ready`**; `/healthz` sem sufixo **não existe** (não há alias a inventar). Stark alinha a linha da tabela §8 (implementa os dois); `compose` e `pnpm health` já consomem `/healthz/ready`. |
| **INC-5** | Local de `contracts/`: `src/contracts/` (árvore da seção II) × `contracts/` na raiz (Seção I e a própria §3.3 da seção II, que o chama de "workspace `contracts/`") | II §2/§3.1 × I §3.2/ADR-05 | **RESOLVIDA** — **`contracts/` na raiz** (workspace pnpm consumido por `api` e `web`; o globo do workspace e o `import type` do front exigem pacote de primeira classe). A árvore da seção II é erro de digitação reconciliado aqui. |
| **INC-6** | Onde vivem as interfaces de porta: comentário da árvore sugere `domain/` ("portas (Clock, ids)") × `application/` (linha seguinte da mesma árvore e Seção I §3.1/§5.2) | II §2 × I §3.1, §5.2 | **RESOLVIDA por ownership** (fronteiras = Vision): portas são **interfaces de `application/`** — Cockburn: a aplicação define as portas; `domain/` exporta só os tipos que trafegam (ids, comandos de entidade), nunca a interface do repositório. |
| **INC-7** | Estado inicial do modo 3: "seed de categorias/1ª conta" via `pnpm db:seed` (Thor; Strange §7.3-5) × "1ª conta e categorias são dados criados no fluxo" de primeiro-acesso/onboarding (Strange §2.4) × "boot **não** cria usuário; `configurado=false` → fluxo UI" (Stark §9) | IV §1/§7 × III §2.4 × II §9 | **RESOLVIDA por produto (Lex, pós-conselho 29/09 — gravado em `SPEC-PROD.md:135`; base do integrador RATIFICADA; Spidey concorda, sem DIVERGENCIA):** `pnpm db:seed` **reusa o MESMO caso de uso de primeiro-acesso** — transação única (usuário + categorias padrão); **é nessa transação que `GET /categorias` devolve a lista** e `GET /auth/status` passa a `configurado=true` (fecha review-tech **C11**: SPEC-UI §2.4.1/§5.1 — catálogos só pós-sessão, lista vazia ⇒ fallback "Outros"). **1ª conta NÃO nasce no seed** (saldo inicial = ato do usuário em `POST /contas`; `db:seed:bulk` = só volume de lançamentos p/ `db:explain`, nunca cria usuário — FK `usuario_id NOT NULL`; conta existente resolvida pela FK). **Condições:** (a) senha do seed de argumento/env, **recusada se vazia, proibido default hardcoded**; (b) `db:seed` = passo documentado **só do modo 3 (dev)**, produção continua boot → onboarding R8. Donos: Strange (runner — `spec-tech-strange.md` §2.4 + M12) + Thor (script) + Lex (onboarding). |
| **INC-8** | Numeração de ADR: Thor usa "ADR-003" fora da sequência do registro | IV §5.4 × I §7 | **RESOLVIDA** — registro unificado em §0.3: o ADR do Thor vira **ADR-11**; o conteúdo permanece na Seção IV §5.4. |
| **INC-9** | `TZ=America/Sao_Paulo` exigido para derivar "hoje" (Strange) mas ausente da tabela de env (Thor §6) | III D3/§6 × IV §6 | **RESOLVIDA (menor)** — entra no `.env.example` (dono do env: Thor); a informação é de domínio do adaptador/Clock (Strange). |
| **INC-10** | Script `pnpm db:check` citado no inventário de provas (Strange P5) não existe na tabela de scripts (Thor §7) | III §9-P5 × IV §7 | **RESOLVIDA — nome canonizado `pnpm db:check`** (verifica `integrity_check` do arquivo restaurado, P5); linha incluída na tabela de scripts da Seção IV §7 na passada do `review-tech`. |
| **INC-11** | Configurações/troca de senha: PROD corta a tela do MVP (`SPEC-PROD.md:222`) × UI a põe no P1 (`SPEC-UI.md:38,73,101,144`) × TECH sem endpoint (§8) | SPEC-PROD × SPEC-UI × II §8 | **RESOLVIDA por produto (Lex, 29/09 — revisão `review-prod.md` C2): MANTIDO O CORTE.** `/configuracoes` fora do MVP (fora de `briefing.md:22`); **nenhum endpoint de troca de senha em nenhuma fase** (§8 permanece sem `PUT /auth/senha` ou afim — só primeiro-acesso/login/sessão/logout); "Sair" vive no rodapé da UI (`SPEC-UI.md:104`). Régua: Lex remove "configurações" de SPEC-PROD §7-5; Spidey remove `SPEC-UI.md:38,73,101,144`. |
| **INC-12** | Parâmetro de competência no P0: PROD escrevia `?mes=` (`SPEC-PROD.md:111` antigo) × contrato `?m=` (II §5.5, regex) | SPEC-PROD §2.4 × II §5.5 | **RESOLVIDA (29/09) — Lex corrigiu na SPEC-PROD.** A linha do P0 em §2.4 agora escreve `GET /relatorios/resumo?m=` (`SPEC-PROD.md:115`), idêntico a II §5.5 e a `SPEC-UI.md:283`. review-tech C8 fechado; não há mais ponteiro inter-spec pendente. |
| **INC-13** | `/limites`: DDL `orcamento` por (ano, mês) (III §2.2) × "limite é permanente/vigente, não instância por mês" (`SPEC-PROD.md:142`, R4 `:95`) | III §2.2 × SPEC-PROD R4 | **RESOLVIDA por produto (Lex, 29/09 — review-tech C9): ACEITO o modelo do integrador** — linha única por `(usuario_id, categoria_id)` com `limite_centavos` + timestamps, **sem** colunas `ano`/`mes`; tabela `orcamento` nasce só na migração P1. Gravado em `SPEC-PROD.md` R4 (§2.2) com a consequência explícita: **histórico não versiona o limite** (julho é avaliado com o limite vigente; versionamento = fase 2). Strange avisada para ajustar a moldura DDL desta §2.2 (`SPEC-TECH.md` bloco P1) e `spec-tech-strange.md:156-166` — bloco **marcado com a decisão** nesta passada. |
| **INC-14** | Alerta global sem campo de valor global: `porStatus.atrasadoCents` por competência + `saida` (III §3.2-c) × `atrasadoDesde` global sem tipo (idem) × consumo da UI "R$ X atrasados desde" (`SPEC-UI.md:121,374`) | III §3.2-c × II §8 × SPEC-PROD:80,87 | **RESOLVIDA nesta passada (review-tech C1 + decisão de Lex 29/09):** campo **`atrasadosGlobais {totalCents, desde}`** no shape do resumo (II §8), escopo idêntico ao antigo `atrasadoDesde` (global, **sem filtro de `tipo`** — SPEC-PROD §2.1 literal; absorve o campo `atrasadoDesde` top-level, fonte única). `porStatus.atrasadoCents` permanece por competência + `saida` (base dos cards, G2 ratificada). Query SUM+MIN em III §3.2-c; Stark publica no Zod/openapi. |
| **INC-15** | Composition root: Seção I põe `main.ts`/`app.module.ts` em `src/infrastructure/` com `@Injectable()` só em `infrastructure/**` (I §3.2, árvore linha 205 · I §6 R4, linha 376) × Seção II põe `main.ts`/`app.module.ts` no topo de `src/` com `@Injectable()` em `app.module.ts`/adaptadores (II §2, árvore linhas 481-482 · regra 3, linha 496) | I §3.2/§6 × II §2 | **RESOLVIDA por ownership de fronteiras (§0.2-1) + decisão do usuário (29/09/2026, sessão 0008 — mesmo padrão das INC-5/INC-6):** composition root = **`src/infrastructure/`** (Seção I vence; a árvore da Seção II com `main.ts`/`app.module.ts` no topo de `src/` é reconciliada como **árvore divergente**, como a INC-5 fez com `contracts/`). **R4 AJUSTADO (§6):** `@Injectable()`/tokens de DI/`useFactory` permitidos em `src/infrastructure/**` **E** `src/adapters/**` (guards/pipes do Nest); **proibidos em `domain/**` e `application/**`** (binding via `useFactory` no composition root permanece). **NOVA REGRA R7 (§6):** nenhum import de `src/infrastructure/**` vindo de `domain/`, `application/` ou `adapters/**` (matriz §3.3). A linha II:496 passa a ser compatível com o R4 ajustado (`app.module` vive em `infrastructure/`). |

**Coerções verificadas e confirmadas (sem conflito):** dinheiro em centavos (I ADR-03 · II §5.1 ·
III D1) · portas `Promise` (I ADR-02 · III §6) · `usuario_id NOT NULL` + `Actor` na porta (I ADR-04 ·
II §2.5 · III D5) · `chave_dedup` server-only (II §5.6 · III D9) · R6 = ~~item aberto~~ **decidida (B, só relatório — 29/09/2026)**, sem endpoint
(I ADR-08 · II §8-P2 · III §2.4) · OFX só schema no P0 (I ADR-06 · II §1 · III D8) · `?m=` na lista
não usado no P0 (II §5.5 · veredito Vision→Lex A3) · alerta global de atrasados (I §7 · II §8 (`atrasadosGlobais`) ·
III §3.1 · veredito Vision→Lex A4) · migração one-shot `db` + `service_completed_successfully`
(III §5.3 · IV §2.4/§5.2) · `DATABASE_URL` absoluto + fail-fast (I ADR-10 · III D14 · IV §4.1) ·
`arch:check` como item de spec (I §6 · II §2).

## 0.3 Registro unificado de ADRs (formato Nygard — dono do registro: Vision, conteúdo nas seções)

| ADR | Título | Conteúdo em |
|---|---|---|
| ADR-01 | Monolito modular com núcleo hexagonal puro (package único; `contracts/` = exceção já existente) | Seção I §7 |
| ADR-02 | Portas assíncronas desde a migração 1 | Seção I §7 |
| ADR-03 | Dinheiro em inteiros de centavos + coluna `moeda` | Seção I §7 |
| ADR-04 | `ownerId` + escopo por dono nas portas desde a migração 1 | Seção I §7 |
| ADR-05 | Zod em `contracts/` = fonte do contrato; front só `import type`; `openapi.yaml` gerado | Seção I §7 |
| ADR-06 | Porta de OFX = schema + criação com proveniência exercitada; lote + adaptador na fase 2 | Seção I §7 |
| ADR-07 | Seam de mutação = regra R3 nomeada no `pnpm arch:check` | Seção I §7 |
| ADR-08 | Fechamento mensal (R6) fora do núcleo no P0 — relatório derivado; estado só com decisão do usuário **(DECIDIDA 29/09/2026: opção B — só relatório)** | Seção I §7 |
| ADR-09 | `/healthz` é adaptador de infra, fora do hexagonal e do prefixo `/api` | Seção I §7 |
| ADR-10 | Config por env, `DATABASE_URL` genérico e absoluto, fail-fast no boot | Seção I §7 |
| ADR-11 | Troca de SGBD = adaptador + driver + **DDL das migrações** (costura por dialeto no runner; `migrations/postgres/` só com Postgres real) — ex-"ADR-003" do Thor | Seção IV §5.4 |
| ADR-12 | Decisões de API registradas pelo Stark: offset pagination, Express como HTTP adapter, cookie HttpOnly server-side, porta de geração de client | Seção II §5.4, §9, §11 |

---


# SEÇÃO I — ARQUITETURA (Vision)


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

> O diagrama C4 nível 1 e nível 3 em `.drawio` foi dever pós-conselho deste assento e está
> **entregue**: `specs/diagrams/c4-nivel1-contexto.drawio` (nível 1) e
> `specs/diagrams/c4-nivel3-componentes.drawio` (nível 3) — o texto abaixo é a descrição
> normativa que os diagramas obedecem (fonte: Cockburn, *Hexagonal Architecture*;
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
  processos/comandos: `pnpm db:migrate`, `pnpm db:backup`, `pnpm arch:check`, `GET /healthz/live|ready`.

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
4. Sistema expõe `GET /healthz/live` + `GET /healthz/ready` (sem auth, fora de caso de uso) → Docker healthcheck consome `/healthz/ready` (INC-4: `/healthz` sem sufixo não existe).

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
| `infrastructure/` (composition root) | `main.ts`, módulos Nest, `providers` (tokens → implementações), config/env, boot checks. | **Único** lugar com imports de todos os lados; ~~`@Injectable()`, tokens de DI só aqui~~ **`@Injectable()`/tokens de DI/`useFactory` permitidos também em `adapters/**` (R4 ajustado — INC-15, 29/09/2026), proibidos em `domain/**`/`application/**`**. |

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
- **Provider/DI → composition root única.** Tokens de DI e `@Injectable()` ~~só em
  `infrastructure/`~~ **permitidos em `infrastructure/**` e `adapters/**`, proibidos em
  `domain/**`/`application/**` (INC-15, 29/09/2026)** (verificado por lint, §6 R4). O `main.ts`/módulo monta: porta → implementação.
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
| **R4** | ~~`@Injectable()`, tokens de DI e `useFactory` só em `infrastructure/**` (composition root única).~~ **AJUSTADO (INC-15, decisão do usuário 29/09/2026): `@Injectable()`, tokens de DI e `useFactory` permitidos em `infrastructure/**` (composition root) E `adapters/**` (guards/pipes do Nest); proibidos em `domain/**` e `application/**`** — binding via `useFactory` no composition root permanece. | Posição §1; dúvidas fechadas com Stark; **ajuste INC-15 (29/09/2026)**. |
| **R5** | `class-validator` proibido em todo `src/` exceto `infrastructure/` (se o Nest exigir internamente); validação de fronteira = Zod em `contracts/`. | ADR-05 + §5.4. |
| **R6** | `fetch`/`axios` fora de `adapters/http` e do módulo de API do front proibido — fronteira HTTP com ponto único trocável. | Compromisso com Spidey (`rodada1-spidey.md`). |
| **R7** | **NOVA (INC-15, decisão do usuário 29/09/2026):** nenhum import de `src/infrastructure/**` vindo de `domain/`, `application/` ou `adapters/**` — a matriz §3.3 já marca ✗ nessas células; coerente com a Seção II regra 3 (linha 496): com o R4 ajustado, `app.module.ts` vive em `src/infrastructure/`. | INC-15; matriz §3.3. |

**Limite honesto do enforcement (dito, não escondido):** lint impede imports, não impede
`eslint-disable` pontual — por isso R3 e R4 aparecem também nesta spec como regra de code review
("convenção escrita" + "comando que falha" = duas camadas; só a primeira é contornável em 1
linha, a segunda gera barulho imediato). Nenhuma R exige CI para valer no MVP.

---

## 7. Decisões de arquitetura (ADR-resumo)

Formato Nygard (*Documenting Architecture Decisions*, 2007): contexto → decisão → consequência.

| ADR | Contexto | Decisão | Consequência |
|---|---|---|---|
| **ADR-01 — Monolito modular com núcleo hexagonal puro (T1-B)** | Diretriz fixa 4 exige domínio desacoplado; tooling de workspaces no dia 1 é caro para MVP single-user. | `src/` único com fronteira imposta por lint; `packages/` só se houver segundo consumidor do domínio (mover dir = 1 comando). Exceção: `contracts/` é workspace desde o P0 (ADR-05). | Troca de framework = trocar adaptador. Risco: convenção contornável por `eslint-disable` — mitigado por R1-R7 + revisão. |
| **ADR-02 — Portas assíncronas desde a migração 1 (T3-A)** | SQLite (`better-sqlite3`) é síncrono; Postgres é assíncrono. | Todas as portas devolvem `Promise<T>`; driver é detalhe do adaptador. | `await` propagado (custo irrisório em ~8 casos de uso); troca de banco sem refactor transversal. |
| **ADR-03 — Dinheiro em centavos + coluna `moeda`** | pt-BR/R$ (`briefing.md:25`); float é erro clássico em financeiro. | INTEGER centavos em todas as camadas; formatação `Intl.NumberFormat('pt-BR')` só no front. | Zero arredondamento no núcleo; conversão futura multi-moeda não mexe em esquema (moeda já existe). |
| **ADR-04 — `ownerId` + escopo por dono desde a migração 1 (T6-A)** | `briefing.md:23` manda "prever multiusuário sem criar dívida" (D4). | 1 coluna + parâmetro de porta desde a migração 1; escopo mora no application, não em guard global. | Migração futura = backfill; sem mecanismo órfão (lição 0006). |
| **ADR-05 — Zod em `contracts/` = fonte do contrato; front só `import type`; `openapi.yaml` gerado** | T4 colisão (meu decreto "OpenAPI fonte única" × Spidey "sem geração" × síntese Stark). Veredito da rodada 3 (Lex A2 ACEITO). | Workspace `contracts/`: schemas Zod são a fonte; front importa tipos sem gerador; `openapi.yaml` = artefato gerado na build (documentação + porta de saída). Proibido tipos à mão nos dois lados. | Zero passo de geração no dev loop; se repositórios se separarem, ADR novo ativa gerador de cliente sobre o yaml. |
| **ADR-06 — Porta de OFX: schema + proveniência exercitados, lote na fase 2 (texto único)** | `briefing.md:30` manda "manter a porta aberta"; YAGNI proíbe stub. Veredito rodada 3 (Lex A1 ACEITO). | No P0: (1) lançamento aceita `fonte` opcional (default `'manual'`) + `proveniencia`/`chave_dedup`/índice parcial único + tabela `importacao`; (2) criação é caso de uso real (consumido pelo POST manual). **`registrarLancamentosEmLote` + `adapters/ofx/` nascem juntos na fase 2.** Sem UI/endpoint vazio. T2-A da rodada 1 está carimbada SUPERADA. | Porta "aberta" = schema e regra de criação prontos; nenhum código morto no P0. |
| **ADR-07 — Seam de mutação = regra R3 do `arch:check`** | Confronto A1: premissa em prosa não protegia nada; lint acordado era unidirecional. Lex ACEITOU (opção a). | Escrita de estado só via `application/` — regra nomeada no comando. Claim de "retrofit S" do guard de fechamento rebaixada para **condicional ao enforcement**. | Ponto único de interceptação quando (se) R6 aprovar congelamento; sem a regra, retrofit era caça a caminhos. |
| **ADR-08 — R6 (fechamento mensal) fora do núcleo no P0** | Lex recomenda congelamento opcional remetendo ao usuário; presidente decidiu: **R6 = item aberto de produto** (rodada3, defesa A3). | **R6 DECIDIDA em 29/09/2026 (sessão 0008) = opção B — só relatório.** P0 = relatório derivado (leitura pura, sem estado de competência). Se o usuário escolher congelamento: estado aberto/fechado entra como **expand aditivo** (migração aditiva + caso de uso), fatura ≠ fechamento mensal. | Nenhum agregado com estado morto no P0; mudança futura é aditiva, não refactor. |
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
- **C4 níveis 1 e 3 em `.drawio`** — **ENTREGUE (pós-conselho, 29/09):**
  `specs/diagrams/c4-nivel1-contexto.drawio` (atores/externos/trust boundary, fiel ao texto
  desta §2) e `specs/diagrams/c4-nivel3-componentes.drawio` (fronteiras hexagonais + matriz
  §3.3 + `arch:check` R1–R7 + boot INC-7). XML validado e aberto no draw.io (export PNG).
- Nenhuma dúvida de arquitetura ABERTA restante: as 8 da rodada 1/2 estão fechadas e os 4 ataques
  recebidos na rodada 3 foram ACEITOS (`rodada3-vision.md` §2; Sala linhas 18-20).


---

# SEÇÃO II — BACKEND/API (Stark)


**Seção autocontida para integração pelo Vision (dono da SPEC-TECH).** Fonte: `rodada1-stark.md`, `rodada2-stark.md`, `rodada3-stark.md` + vereditos da Sala de Confronto. Onde textos anteriores divergirem, **manda esta seção** (ela consolida os vereditos da rodada 3).

**Mapa de vereditos incorporados (ACEITOS do Spidey — Sala de Confronto, linhas 21-24):**

| Veredito ACEITO | Onde está nesta seção |
|---|---|
| `porStatus` no resumo (+ `atrasadosGlobais`) | §8 (shape do resumo) |
| extensão de ordenação/filtro em `/lancamentos` (`status`, `order`) | §5.4, §8 |
| `chave_dedup` proibida no corpo do cliente | §5.6 |
| `GET /auth/status` | §9, §8 |
| extensão `code` (RFC 9457) | §7 |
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
contracts/                # workspace pnpm na RAIZ (INC-5) — schemas Zod, FONTE única do contrato (§3)
src/
  main.ts                # composition root: pipe, filter, hooks, env  [INC-15: vive em src/infrastructure/]
  app.module.ts           # fiação de DI — único lugar com @Module/@Injectable de wiring  [INC-15: vive em src/infrastructure/]
  domain/                 # entidades, value objects, invariantes; exporta só tipos trafegantes (ids, comandos) — portas NÃO moram aqui (INC-6)
  application/            # casos de uso + interfaces das portas (Clock, ids); recebe Actor
  adapters/
    http/                 # controllers Nest, ExceptionFilter, pipes  (módulos por feature)
    persistence/          # Sqlite*Repositorio implementando as portas
    auth/                 # guard de sessão, cookie, hash de senha
    infra/                # healthz, Clock de sistema
```

**INC-15 (29/09/2026, decisão do usuário):** composition root = `src/infrastructure/` (Seção I §3.2/§6 vence por ownership de fronteiras, §0.2-1) — `main.ts`/`app.module.ts` no topo de `src/` acima são **reconciliados para `src/infrastructure/`** (árvore divergente, padrão da INC-5); com o **R4 ajustado** o wiring continua só nesses dois arquivos, agora em `infrastructure/` (§6 R4/R7 · §0.2 INC-15).

**Regras de import (proibido por lint, não por consciência):**

1. `domain/**` e `application/**` **não importam** `@nestjs/*`, `class-validator`, driver de BD, `adapters/**`, nem `Date.now()`/`new Date()` solto (tempo só pela porta `Clock` — `rodada1-stark.md:97`).
2. `adapters/http/**` **não importa persistência** — escrita e leitura passam só pelos casos de uso do `application` (seam de mutação centralizada; veredito Vision→Lex A1 na Sala: seam = regra NOMEADA no `arch:check`).
3. Controllers finos: parse do DTO (Zod) → caso de uso → retorno. **Nenhum `@Injectable()` fora de ~~`app.module.ts`/adaptadores~~ `src/infrastructure/**` (INC-15: `app.module.ts` vive em `src/infrastructure/`) e `adapters/**`** — composition root única (resposta ao Vision, `rodada2-stark.md:40`; R4 ajustado, INC-15 29/09/2026).
4. **DTO de fronteira nunca é entidade**: mapeador na borda (restrição do Vision, `rodada2-vision.md:61`).
5. **`Actor`** (hoje sempre o mesmo usuário single-user) é injetado pelo guard na fronteira do `application` e vira parâmetro de porta — `usuario_id NOT NULL` desde a migração 1 paga a evolução multiusuário (`rodada1-stark.md:90`, `rodada2-stark.md:72`).

**Mecanismo (item explícito desta SPEC-TECH, não infraestrutura):** `eslint.config.mjs` com `eslint-plugin-boundaries` (ou `import/no-restricted-paths`) codificando as regras 1-2, executado por:

```
pnpm arch:check   # = eslint --max-warnings 0 ; exit 1 em violação
```

Config nomeada + comando entram na spec; o time liga no CI quando quiser (`briefing.md:26` — CI fora da spec; retiro de `rodada1-stark.md:20` a frase "no CI desde o primeiro commit"). É a prova mecânica da fronteira: arquitetura que não é verificável degrada silenciosamente.

## 3. Fonte única de contrato — Zod fonte, OpenAPI projeção (síntese assinada)

Fechei a fricção T4-A × T4-B da rodada 2 (`rodada2-stark.md:62`, assinada por Vision em `rodada3-lex.md:43` e Spidey em `rodada2-spidey.md:56-59`):

1. **Fonte = schemas Zod em `contracts/` (workspace na raiz — INC-5)** — validação da fronteira, geração do OpenAPI e tipos do front (`z.infer`) saem todos daqui.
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
- Filtro **`status=pago|pendente`** (`pendente = pago_em IS NULL`) — vocabulário do domínio; **`atrasado` nunca é valor de filtro** (derivado: `pago_em IS NULL AND data < hoje`, `rodada1-strange.md:27`); para agregado, existe `porStatus.atrasadoCents` (§8).
- "Carregar mais" offset na UI (`rodada2-spidey.md:68-69`); cursor = ADR para o dia que virar cloud (`rodada1-stark.md:61`).
- **Shape do item da lista — `LancamentoListaDTO`** (publicado aqui — review-tech C2; consumidor: SPEC-UI §4.2/§10):

```json
{
  "id": 42,
  "tipo": "saida",
  "descricao": "Aluguel do apartamento",
  "valorCents": 280000,
  "data": "2026-08-06",
  "status": "pendente",
  "pagoEm": null,
  "conta": { "id": 3, "nome": "Nubank" },
  "contaDestino": null,
  "categoria": { "id": 7, "nome": "Moradia" }
}
```

  - `status` ∈ `pago | pendente` — **derivado no servidor** (`pago_em IS NULL`), o mesmo vocabulário do filtro acima; `pagoEm` = ISO-8601 UTC `...Z` ou `null` (§5.2).
  - `contaDestino` ≠ `null` só quando `tipo = transferencia` (§5.7); demais campos sempre presentes.
  - Mapeado na borda (DTO nunca é entidade, §2 regra 4); o front tira o tipo via `z.infer` + `import type` (§3) — a SPEC-UI nunca monta shape na tela (INV §4.2-1).
  - `openapi.yaml` ganha o schema junto do endpoint (§3, restrição 6).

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
- **`code`: extensão (RFC 9457 §3) ACEITA pelo Spidey no veredito A2** — **enum fechado** no Zod compartilhado (vira *discriminated union* no front), **opcional** com default por `type` (compat de cliente antigo). Membros iniciais: `lancamento-pago`, `registro-duplicado`, `ja-configurado`; `mes-fechado` nasce junto com R6. **Vale também para `422`** (condição 4 do veredito): o enum é **fechado e cresce só quando a regra de domínio que exige o código for decidida** (donos Stark+Lex — **nenhum membro 422 no P0**, pois não há regra 422 decidida ainda; o `saldo-insuficiente` de `SPEC-UI.md:334` é exemplo ilustrativo, não membro — se a regra de saldo insuficiente nascer, o código entra junto com ela).

| status | `type` | `code` | Uso |
|---|---|---|---|
| 400 | `/problems/validation-error` | — | shape Zod; `errors[]` |
| 401 | `/problems/unauthenticated` | — | sem sessão / credenciais |
| 404 | `/problems/not-found` | — | recurso inexistente |
| 409 | `/problems/conflict` | `lancamento-pago` \| `registro-duplicado` \| `mes-fechado` \| `ja-configurado` | précondição; **`lancamento-pago` → botão "Desfazer pagamento", não toast** (condição do Lex, `rodada2-lex.md:27`; tabela `code → ação` fica na SPEC-UI) |
| 422 | `/problems/domain-rule` | enum (opcional) — **fechado; membros nomeados com a regra de domínio que os cria (Stark+Lex); nenhum no P0** | regra de negócio |
| 5xx | `/problems/internal-error` | — | `detail` genérico, **nunca stacktrace** (OWASP) |

Recusado: corpo default do Nest (`message: string|string[]`, formato interno, acopla o front ao framework — `rodada2-stark.md:46`).

## 8. Endpoints

### P0 (walking skeleton — login → categoria → conta → lançamento → saldo)

| Método | Rota | Observação |
|---|---|---|
| GET | `/healthz/live` · `/healthz/ready` | público, fora do prefixo `/api`; **live** = sem I/O (processo vivo), **ready** = `SELECT 1` + `PRAGMA foreign_keys` **pela porta do repositório**; 200/503; no yaml com `security: []`, tag `infra` (`/healthz` sem sufixo não existe — INC-4) |
| POST | `/auth/primeiro-acesso` | público; **one-shot** só com `configurado=false`; corrida → 409 `ja-configurado` (complemento meu, Defesa 4) |
| GET | `/auth/status` | **público** → `{ configurado: boolean }` (veredito A4 do Spidey) |
| POST | `/auth/login` · `/auth/logout` | público / guard |
| GET | `/auth/sessao` | guard → 200 com sessão válida, **401 sem sessão** (semântica mantida — (b) do Spidey recusado) |
| GET/POST | `/categorias` · PUT/DELETE `/categorias/:id` | CRUD |
| GET/POST | `/contas` · PUT/DELETE `/contas/:id` | POST aceita saldo inicial; `GET /contas` devolve por conta `saldoDisponivelCents` (R1, só pago) + `saldoProjetadoCents` (pago+pendente) |
| GET/POST | `/lancamentos` · PUT/DELETE `/lancamentos/:id` | query: `page, pageSize, status, order, m` (§5.4-5.5); `itens[]` = `LancamentoListaDTO` (§5.4); **PUT/DELETE de pago = 409 `lancamento-pago`** (R2-amend do Lex, `rodada2-lex.md:27`) |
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
  "atrasadosGlobais": { "totalCents": 0, "desde": "2026-07" }
}
```

- Os 4 números de cima = ressalva do Lex ("só os 4 números", `rodada2-lex.md:11`).
- `porStatus` + `atrasadosGlobais` = **veredito A1 do Spidey (ACEITO)** — cards da tela de Lançamentos e alerta de atrasados do Lex (`rodada3-lex.md` veredito A4); entrega pronta, o front **não soma itens** (`rodada1-stark.md:100`); razões derivadas de counts prontos permitidas (`qtdPendente − qtdAtrasado` etc.). **RATIFICAÇÃO DE PRODUTO (G2, revisão `review-ui.md` C2): os 3 cards de status + `%` de saúde FICAM na tela de Lançamentos no P0** — o corte anterior ("sem aval de produto") foi removido; `SPEC-PROD.md:260` registra o aval: o resumo ampliado *"ratificado pelo assento de produto: serve os cards de status E o alerta R1a"*. **Campo `atrasadosGlobais {totalCents, desde}` — proposta/ratificação de produto (Lex, 29/09; review-tech C1, INC-14):** absorve o antigo `atrasadoDesde` top-level (fonte única do alerta R1a "R$ X atrasados desde YYYY-MM"), escopo global sem filtro de competência nem de `tipo` (SPEC-PROD §2.1 literal, query em III §3.2-c); `porStatus.atrasadoCents` permanece **por competência + `saida`** (base dos cards). Stark publica o campo no Zod/openapi; a SPEC-UI consome o objeto no lugar de `atrasadoDesde`.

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
| `POST /meses/:ano-mes/fechar` (+ reabertura) | **FORA de P0 e P1** — ~~R6 é ITEM ABERTO do usuário~~ **R6 DECIDIDA (29/09/2026, sessão 0008) = opção B, só relatório** (duas opções em custo/benefício no relatório final, `rodada2-lex.md:44` — histórico preservado); nenhum estado de fechamento desenhado antes da escolha; se R6 = "só relatório", não nasce comando nenhum |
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
3. **`GET /healthz/live` + `/healthz/ready`** documentados no yaml (§8; INC-4).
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


---

# SEÇÃO III — DADOS E PERSISTÊNCIA (Strange)


> **Seção autocontida**, pronta para integração na SPEC-TECH pelo dono do documento (**Vision**).
> **Fontes desta seção:** `rodada1-strange.md`, `rodada2-strange.md`, `rodada3-strange.md` + vereditos da Sala de Confronto (Sessão 0007). Onde a arena corrigiu uma posição minha, a §10 registra a mudança com o veredito — nada foi silenciosamente abandonado.
> **Dona das entidades/consultas/DDL/migrações:** este assento. **Dona do contrato HTTP:** Stark. **Dona das semânticas de produto** (o que "a vencer"/"atrasado" significam na tela): Lex (SPEC-PROD). **Inventário de provas** (artefato → comando → saída esperada): Vision (`rodada2-strange.md:49`). **Infra/orquestração:** Thor.
> O protótipo (`client/src/pages/Home.tsx`) é referência de UI, **não fonte de verdade de schema** — ele soma errado e mente sobre saldo (`rodada1-strange.md:99`).

---

## 1. Tabela de decisões canônicas

| # | Decisão | Escolha | Fonte |
|---|---|---|---|
| D1 | Dinheiro | `INTEGER` **centavos**, `CHECK (valor_centavos > 0)`; nunca `REAL` (IEEE 754) | `rodada1-strange.md:5,13`; sqlite.org/datatype3.html |
| D2 | Data de negócio | `TEXT` ISO `YYYY-MM-DD` (sem fuso); comparada lexicograficamente | `rodada1-strange.md:5`; sqlite.org/datatype3.html#date_time |
| D3 | Timestamps | `TEXT` ISO-8601 UTC `...Z`, **gerados só pelo relógio do servidor** (TZ=`America/Sao_Paulo` via env para derivar "hoje"; 12-factor III) | `rodada1-strange.md:5`; 12factor.net/config |
| D4 | Chave primária | `INTEGER PRIMARY KEY` (alias de rowid, sem `AUTOINCREMENT`); Postgres = `GENERATED ALWAYS AS IDENTITY` | `rodada1-strange.md:16`; sqlite.org/lang_autoinc.html; postgresql.org/datatype-numeric.html |
| D5 | Dono dos dados | `usuario_id NOT NULL` em toda tabela de negócio desde a migração 1 (T6 = parâmetro de porta, não coluna opcional) | `rodada1-strange.md:5`; `rodada2-strange.md:49` (D2) |
| D6 | Saldo | **Consulta derivada**, nunca coluna espelhada; `saldo_inicial_centavos` + entradas pagas − saídas pagas ± transferências | `rodada1-strange.md:21`; Lex R3 |
| D7 | Estado de pagamento | Coluna única `pago_em TEXT NULL`; "atrasado" derivado na leitura (`pago_em IS NULL AND data < hoje`) — enum de 3 estados recusado | `rodada1-strange.md:27,28` |
| D8 | Proveniência (OFX adiado, modelo não) | Colunas `fonte` / `importacao_id` / `chave_dedup` + tabela `importacao` + índice parcial único de dedup **no P0** | `rodada1-strange.md:5,63,64`; `briefing.md:22,30` |
| D9 | Dedup / idempotência | `CREATE UNIQUE INDEX ... WHERE chave_dedup IS NOT NULL` + upsert `ON CONFLICT`; chave gerada **só pelo servidor** | `rodada1-strange.md:64`; veredito Spidey→Stark A3 (Sala) |
| D10 | Migração | Runner próprio (~60 linhas TS) + `migrations/<dialeto>/NNNN_*.sql` numerados + `schema_migrations(version, checksum)`; rollback explícito sempre | `rodada1-strange.md:45,50,51` |
| D11 | Orquestração da migração | Serviço `db` **one-shot** no compose (`service_completed_successfully`); dev chama o mesmo runner no `pnpm dev`; nunca DDL dentro do processo da app | veredito Thor A2 (Sala); `rodada1-strange.md:60` (corrigido, ver §10) |
| D12 | Backup | `PRAGMA integrity_check` → `VACUUM INTO` → DDL; `VACUUM INTO` **antes de TODA migração**, retenção **5** (prune com log), destino `BACKUP_DIR` = bind `./backups` no host (fora de versionamento e build context) | veredito A1 na Sala (recusa do corte "só destrutiva" aceita pelo Thor) + `spec-tech-thor.md` §4.4; `rodada1-strange.md:50`; sqlite.org/lang_vacuum.html, pragma.html |
| D13 | Índice = asserção executável | Spec guarda **query canônica + índice esperado**; prova roda em `pnpm db:explain` (seed ~10k, container prod-like, exit≠0) | veredito Thor A3 (Sala); `rodada1-strange.md:41` |
| D14 | `DATABASE_URL` | **Caminho absoluto obrigatório** nos dois lados + fail-fast no composition root se relativo/inexistente/não-gravável | veredito Thor A4 (Sala); 12factor.net/backing-services |
| D15 | SQL portável | Subconjunto + ban list (§8): sem `strftime()/date()`, `AUTOINCREMENT`, `INSERT OR REPLACE`, `rowid` explícito, `COLLATE NOCASE`/`lower()` para busca pt-BR | `rodada1-strange.md:92`; `rodada2-strange.md:59` |
| D16 | CHECK mínimo | No banco só invariantes (FK, sinal, acoplamento transferência/destino); regras voláteis (tipo de conta, faixas) vivem no domínio (Zod) — CHECK novo = rebuild de 12 passos | `rodada1-strange.md:52,102` |

---

## 2. Modelo de dados

### 2.1 Entidades e relacionamentos (ER textual)

```
usuario 1 ──── N sessão          (token_hash; ON DELETE CASCADE — revogação = apagar linha)
usuario 1 ──── N conta           (FK NO ACTION — não exclui dono)
usuario 1 ──── N categoria       (FK NO ACTION)
usuario 1 ──── N importação      (FK NO ACTION)
usuario 1 ──── N lançamento      (usuario_id NOT NULL — escopo/tenancy, mesmo com FKs de apoio)
usuario 1 ──── N orçamento       (P1)

conta      1 ──── N lançamento   (conta_id — origem; FK NO ACTION: conta em uso não se exclui)
conta      1 ──── N lançamento   (conta_destino_id — destino, só tipo='transferencia', parcial)
categoria  1 ──── N lançamento   (FK NO ACTION: categoria em uso não se exclui)
categoria  1 ──── N orçamento    (P1)
importação 1 ──── N lançamento   (importacao_id — preenchido pelo adaptador de import, fase 2)
```

Regras de exclusão: **nenhuma FK de negócio usa `CASCADE`** (exceto `sessão`) — apagar conta/categoria com lançamentos é negado pelo próprio banco (erro de domínio mapeado na API). Soft-delete não existe no P0 (fora de escopo; se entrar, é migração aditiva).

### 2.2 DDL P0 — SQLite no subconjunto portável (rodada 0001)

Ordem importa: tabelas referenciadas antes das referenciadas (exigência do Postgres; o SQLite toleraria o inverso, mas o subconjunto portável nasce certo).

```sql
-- migrations/sqlite/0001_init.sql
-- Tipos e padrões: INTEGER centavos | TEXT ISO | PK rowid | nada de AUTOINCREMENT.
-- Timestampos = ISO-8601 UTC ...Z gerados pela aplicacao.

CREATE TABLE usuario (
  id            INTEGER PRIMARY KEY,
  nome          TEXT NOT NULL,
  senha_hash    TEXT NOT NULL,                -- Argon2id (OWASP Password Storage; contrato Stark)
  criado_em     TEXT NOT NULL,
  atualizado_em TEXT NOT NULL
);

CREATE TABLE sessao (                        -- contrato de auth: Stark (rodada1-stark.md:53)
  token_hash TEXT PRIMARY KEY,                -- SHA-256 do token; o cookie guarda o token bruto
  usuario_id INTEGER NOT NULL REFERENCES usuario(id) ON DELETE CASCADE,
  criado_em  TEXT NOT NULL,
  expira_em  TEXT NOT NULL                    -- limpeza lazy no login (tabela = 1 usuario; sem indice extra)
);

CREATE TABLE conta (
  id                     INTEGER PRIMARY KEY,
  usuario_id             INTEGER NOT NULL REFERENCES usuario(id),
  nome                   TEXT NOT NULL,
  tipo                   TEXT NOT NULL,       -- dominio Zod: corrente|poupanca|cartao|dinheiro (sem CHECK, ver 2.3-8)
  saldo_inicial_centavos INTEGER NOT NULL DEFAULT 0,
  criado_em              TEXT NOT NULL,
  atualizado_em          TEXT NOT NULL
);
CREATE UNIQUE INDEX ux_conta_usuario_nome ON conta(usuario_id, nome);

CREATE TABLE categoria (
  id            INTEGER PRIMARY KEY,
  usuario_id    INTEGER NOT NULL REFERENCES usuario(id),
  nome          TEXT NOT NULL,
  padrao        INTEGER NOT NULL DEFAULT 0 CHECK (padrao IN (0,1)),
  criado_em     TEXT NOT NULL,
  atualizado_em TEXT NOT NULL
);
CREATE UNIQUE INDEX ux_categoria_usuario_nome ON categoria(usuario_id, nome);

CREATE TABLE importacao (                     -- existe no P0 e nasce VAZIA (briefing.md:30; OFX = fase 2)
  id            INTEGER PRIMARY KEY,
  usuario_id    INTEGER NOT NULL REFERENCES usuario(id),
  fonte         TEXT NOT NULL,                -- 'ofx' na fase 2
  arquivo_hash  TEXT NOT NULL,                -- SHA-256 do arquivo
  arquivo_nome  TEXT,
  linhas_total  INTEGER,
  linhas_novas  INTEGER,
  criado_em     TEXT NOT NULL,
  processado_em TEXT
);

CREATE TABLE lancamento (
  id                INTEGER PRIMARY KEY,
  usuario_id        INTEGER NOT NULL REFERENCES usuario(id),
  conta_id          INTEGER NOT NULL REFERENCES conta(id),
  categoria_id      INTEGER NOT NULL REFERENCES categoria(id),
  conta_destino_id  INTEGER REFERENCES conta(id),
  tipo              TEXT NOT NULL CHECK (tipo IN ('entrada','saida','transferencia')),
  descricao         TEXT NOT NULL CHECK (length(trim(descricao)) > 0),
  valor_centavos    INTEGER NOT NULL CHECK (valor_centavos > 0),
  data              TEXT NOT NULL CHECK (data LIKE '____-__-__'),  -- forma YYYY-MM-DD; calendario = dominio
  pago_em           TEXT NULL,                -- ISO-8601 UTC ou NULL (D7) — 'status' nunca e coluna
  recorrente        INTEGER NOT NULL DEFAULT 0 CHECK (recorrente IN (0,1)),   -- marker R7, geração P2+
  fonte             TEXT NOT NULL DEFAULT 'manual',
  importacao_id     INTEGER NULL REFERENCES importacao(id),
  chave_dedup       TEXT NULL,
  criado_em         TEXT NOT NULL,
  atualizado_em     TEXT NOT NULL,
  -- transferencia e linha unica; "meia transferencia" impossivel (rodada1-strange.md:32)
  CHECK ((tipo = 'transferencia') = (conta_destino_id IS NOT NULL)),
  CHECK (conta_destino_id IS NULL OR conta_destino_id <> conta_id)
);

-- Indices (cada um cobre uma query canonica da §3/§4)
CREATE INDEX idx_lanc_usuario_data   ON lancamento(usuario_id, data);
CREATE INDEX idx_lanc_conta_data     ON lancamento(conta_id, data);
CREATE INDEX idx_lanc_categoria_data ON lancamento(categoria_id, data);
CREATE INDEX idx_lanc_aberto         ON lancamento(conta_id, data) WHERE pago_em IS NULL;        -- "a vencer" por conta
CREATE INDEX idx_lanc_destino        ON lancamento(conta_destino_id) WHERE conta_destino_id IS NOT NULL; -- FK child key (sqlite.org/foreignkeys.html#childkeys)
CREATE UNIQUE INDEX ux_lanc_dedup    ON lancamento(usuario_id, chave_dedup) WHERE chave_dedup IS NOT NULL;
```

`schema_migrations` é criada pelo **runner** (idempotente, antes de qualquer NNNN), não pelo DDL de negócio:

```sql
CREATE TABLE IF NOT EXISTS schema_migrations (
  version     TEXT PRIMARY KEY,               -- '0001'
  nome        TEXT NOT NULL,
  checksum    TEXT NOT NULL,                  -- sha256 do arquivo; divergiu do disco = aborta
  aplicado_em TEXT NOT NULL
);
```

**P1 (migração futura, não na 0001)** — `orcamento`, aberta quando o P1 de orçamento abrir (Lex:19):

> **DECIDIDO (Lex, 29/09 — INC-13/C9, review-tech) e APLICADO por Strange (29/09):** a moldura SQL
> abaixo agora é o **modelo decidido** — **linha única por `(usuario_id, categoria_id)`**,
> `limite_centavos` + timestamps, **sem** colunas `ano`/`mes`, índice
> `ux_orcamento(usuario_id, categoria_id)`; nasce **só na migração P1**. Consequência registrada em
> `SPEC-PROD.md` R4 (§2.2): o histórico **não versiona** o limite — julho é avaliado pelo limite
> vigente hoje; versionamento = fase 2; **coluna de competência proibida** (seria a instância por
> mês recusada). Espelho em `spec-tech-strange.md` §2.2/§2.5 (registro M11).

```sql
-- migrations/sqlite/000N_orcamento_p1.sql   (nasce SO na migracao P1)
-- Limite VIGENTE/PERMANENTE por categoria — Lex 29/09 (C9/INC-13), SPEC-PROD.md:95,146.
-- Sem linha = categoria fora do orcamento (limite opcional, nao erro).

CREATE TABLE orcamento (
  id              INTEGER PRIMARY KEY,
  usuario_id      INTEGER NOT NULL REFERENCES usuario(id),
  categoria_id    INTEGER NOT NULL REFERENCES categoria(id),
  limite_centavos INTEGER NOT NULL CHECK (limite_centavos > 0),
  criado_em       TEXT NOT NULL,
  atualizado_em   TEXT NOT NULL
);
CREATE UNIQUE INDEX ux_orcamento ON orcamento(usuario_id, categoria_id);
```

### 2.3 Invariantes — o que o banco garante (e o que fica no domínio)

1. **Dado com dono:** `usuario_id NOT NULL` em toda tabela de negócio desde a migração 1 (`rodada1-strange.md:5`).
2. **Dinheiro:** `INTEGER` centavos, `> 0`; o sinal é `tipo` na leitura (`rodada1-strange.md:13`).
3. **Transferência atômica:** CHECK de acoplamento `tipo ↔ conta_destino_id` + auto-exclusão (`rodada1-strange.md:32`). Pagamento de fatura (P1) é transferência — não há tabela `fatura` (§2.4).
4. **Saldo derivado:** nunca coluna, nunca dual-write (`rodada1-strange.md:21`; Lex R3; veredito Vision T6-A).
5. **Status = `pago_em` NULL/data:** "atrasado" é derivado; enum de 3 estados recusado (`rodada1-strange.md:27,28`).
6. **Chave de dedup é propriedade do servidor:** `chave_dedup` (e `importacao_id`) **fora do schema de entrada** de `POST /lancamentos` — Zod strict, tentativa = 400; gerada só por seed/importação/fatura (`rodada1-strange.md:63` refinado pelo veredito Spidey→Stark A3: "gerada só pelo servidor; 'aceitar e ignorar' recusado"). `fonte` continua aceita no input, default `'manual'`.
7. **FKs:** `ON DELETE NO ACTION` em todo dado de negócio (exclusão em uso = erro do banco, não cascade silencioso); único `CASCADE` é `sessão` (revogação natural). FK ativa **por conexão** — ver §6.
8. **Vai para o domínio (sem CHECK, de propósito):** `conta.tipo` (Zod enum; produto pode criar tipo novo sem rebuild — `rodada1-strange.md:102`), validade de calendário de `data` (CHECK garante só a forma; dia 30/02 = domínio), normalização de busca (NFKC + lower no app antes de gravar — `lower()`/`NOCASE` são ASCII-only no SQLite, `rodada1-strange.md:92`).
9. **Unicidade de nome:** `UNIQUE (usuario_id, nome)` em conta e categoria; o app grava o nome normalizado — evita "Casa"/"casa" sem depender de collation não portável.

### 2.4 Fora do P0 (registro explícito — ninguém "adivinha" depois)

- **Tabela `fatura`: não existe.** P0 não tem fluxo de cartão (cartão+fatura = P1, `rodada1-lex.md:22`; veredito Spidey→Stark A3: "P0 não tem fluxo de fatura, só transferência genérica sem chave"). Fatura = derivada (`Σ` despesas da conta-cartão no período, `rodada1-strange.md:37`); pagamento P1 = `POST /lancamentos` tipo transferência com `chave_dedup` gerada no servidor no formato `fatura:{conta_id}:{competencia}` (Stark, `rodada2-stark.md:50` + veredito).
- **Parcela/parcelamento:** não existe no schema (fora do MVP, `rodada1-strange.md:34`).
- **Fechamento mensal (R6):** sem tabela — R6 ~~é item aberto de produto~~ **DECIDIDA (29/09/2026, sessão 0008) = opção B, só relatório** (era item aberto de produto, decisão do presidente via Rodada 2); estado só nasce se o usuário escolher congelamento.
- **Metas/Goals (tela do protótipo):** não decidido em nenhuma rodada; fora do schema.
- **Seed de categorias e 1ª conta — INC-7 FECHADA (Lex, pós-conselho 29/09, `SPEC-PROD.md:135`; Spidey sem divergência):** `pnpm db:seed` **reusa o MESMO caso de uso de `POST /auth/primeiro-acesso`** — transação única que cria **usuário + categorias padrão**; **é nessa transação que `GET /categorias` passa a devolver a lista** e `GET /auth/status` vira `configurado=true` (fecha review-tech **C11** — Spidey: SPEC-UI §2.4.1/§5.1, catálogos só pós-sessão; lista vazia ⇒ fallback "Outros"). **1ª conta NÃO nasce no seed** (saldo inicial = ato do usuário via `POST /contas`); `db:seed:bulk` = **só volume de lançamentos** p/ `db:explain`, nunca cria usuário (FK `usuario_id NOT NULL` — conta existente resolvida pela FK). **Aval com condições:** (a) senha de arg/env, recusada se vazia, proibido default hardcoded; (b) `db:seed` = passo documentado só do modo 3 (dev), produção = boot → onboarding R8. `ux_categoria_usuario_nome` torna o seed idempotente. A lista de categorias é da SPEC-PROD (Lex; candidatos em `Home.tsx:170`), não deste documento.

---

## 3. Consultas canônicas e bases de cálculo

### 3.1 Definições fixas (proibido misturar bases)

| Termo | Definição | Fonte |
|---|---|---|
| **pago** | `pago_em IS NOT NULL` | `rodada1-strange.md:27` |
| **pendente** | `pago_em IS NULL` | idem |
| **atrasado** | pendente **E** `data < :hoje` (relógio do servidor) — **conta como pendente** | Lex (ask Rodada 2, `rodada2-strange.md:48`) |
| **disponível (R1)** | base **pago** por conta (+ `saldo_inicial_centavos`) — reconcilia com o app do banco; atrasados **não** descontam daqui | Lex R1 + veredito Vision→Lex A4 ("alternativa b; alternativa a RECUSADA") |
| **projetado** | disponível + pendentes (dois números, Lex R1) | `rodada1-lex.md:43` |
| **comprometido (R4)** | base **pago + pendente** da competência; alerta de estouro é sobre comprometido | Lex (ask Rodada 2); `rodada2-strange.md:19,20` |
| **alerta de atrasados** | **global** (nunca por mês): `atrasadosGlobais = {totalCents: SUM(valor_centavos), desde: MIN(data)}` dos pendentes vencidos (escopo do antigo `atrasadoDesde`, sem filtro de `tipo` — PROD §2.1); atrasado de julho fica fora do realizado de setembro | veredito Vision→Lex A4 (Sala) + campo proposto por Lex 29/09 (review-tech C1) |

### 3.2 Queries canônicas

**(a) Saldo disponível de uma conta** — base pago; transferência entra como `CASE` nos dois lados (índices `idx_lanc_conta_data` + `idx_lanc_destino`, MULTI-INDEX OR):

```sql
SELECT c.saldo_inicial_centavos + COALESCE(SUM(
         CASE
           WHEN l.tipo = 'entrada'                            THEN  l.valor_centavos
           WHEN l.tipo = 'saida'                              THEN -l.valor_centavos
           WHEN l.tipo = 'transferencia' AND l.conta_destino_id = c.id THEN  l.valor_centavos
           WHEN l.tipo = 'transferencia' AND l.conta_id         = c.id THEN -l.valor_centavos
         END), 0) AS disponivel_centavos
  FROM conta c
  LEFT JOIN lancamento l
    ON (l.conta_id = c.id OR l.conta_destino_id = c.id)
   AND l.usuario_id = :usuario_id
   AND l.pago_em IS NOT NULL
 WHERE c.id = :conta_id AND c.usuario_id = :usuario_id
 GROUP BY c.id, c.saldo_inicial_centavos;
```

*Projetado* = mesma query sem o filtro `pago_em IS NOT NULL`.

**(b) Realizado × orçamento (R4 — base comprometido, subtotal pago):**

```sql
SELECT categoria_id,
       SUM(valor_centavos)                                        AS comprometido_centavos,
       SUM(valor_centavos) FILTER (WHERE pago_em IS NOT NULL)     AS pago_centavos
  FROM lancamento
 WHERE usuario_id = :usuario_id
   AND tipo = 'saida'
   AND data >= :inicio_mes AND data <= :fim_mes                  -- 'YYYY-MM-01'..fim, comparacao de texto
 GROUP BY categoria_id;
```

(`FILTER` é portável: SQLite ≥ 3.30 e PostgreSQL ≥ 9.4 — `rodada2-strange.md:20`. Índice `(categoria_id, data)` cobre as duas bases; sem `strftime()` — `rodada1-strange.md:39`.)

**(c) Resumo `porStatus` da competência** (contrato: `GET /relatorios/resumo`, veredito Spidey→Stark A1; cards em `Home.tsx:151-161`):

```sql
SELECT
  SUM(valor_centavos) FILTER (WHERE pago_em IS NOT NULL)                          AS pago_centavos,
  SUM(valor_centavos) FILTER (WHERE pago_em IS NULL)                              AS pendente_centavos,  -- inclui atrasados
  SUM(valor_centavos) FILTER (WHERE pago_em IS NULL AND data < :hoje)             AS atrasado_centavos,  -- subconjunto
  COUNT(*) FILTER (WHERE pago_em IS NOT NULL)                                     AS qtd_pago,
  COUNT(*) FILTER (WHERE pago_em IS NULL)                                         AS qtd_pendente,
  COUNT(*) FILTER (WHERE pago_em IS NULL AND data < :hoje)                        AS qtd_atrasado
  FROM lancamento
 WHERE usuario_id = :usuario_id AND tipo = 'saida'
   AND data >= :inicio_mes AND data <= :fim_mes;
-- +, no MESMO endpoint (escopo GLOBAL, sem filtro de competencia — veredito Lex A4):
SELECT MIN(data) AS desde, SUM(valor_centavos) AS total_centavos FROM lancamento
 WHERE usuario_id = :usuario_id AND pago_em IS NULL AND data < :hoje;   -- atrasadosGlobais {totalCents,desde}
 -- sem filtro de tipo (espelha SPEC-PROD §2.1 e o atrasadoDesde ja ratificado — INC-14);
 -- o porStatus acima permanece por competencia + tipo='saida' (base dos cards, G2)
```

Invariantes: `pago + pendente = comprometido`; `atrasado ⊆ pendente`; alerta global de atrasados = SPEC-PROD (Lex) — **duas bases declaradas**: global (`atrasadosGlobais`, qualquer tipo, alerta R1a) × por competência + `saida` (`porStatus.atrasadoCents`, cards).

**(d) Lista de lançamentos** (contrato: `GET /lancamentos`, veredito Spidey→Stark A2 — vocabulário fixo):

```sql
SELECT ... FROM lancamento
 WHERE usuario_id = :usuario_id
   AND (:status IS NULL OR (:status = 'pendente' AND pago_em IS NULL))   -- enum Zod, 'pendente' nunca 'aberto'
 ORDER BY data DESC, id DESC          -- default data_desc; variantes data_asc|data_desc via :order
 LIMIT :pageSize OFFSET :offset;
```

Variação `?status=pendente&order=data_asc&pageSize=3` = card "Próximos vencimentos" (veredito Stark→Spidey A1, alternativa b). A ordem `(data, id)` é satisfeita por varredura reversa do índice `(usuario_id, data)` no SQLite (o rowid é o desempate implícito da folha do índice).

**(e) Dedup idempotente** (importação fase 2 / fatura P1 — `rodada1-strange.md:64`):

```sql
INSERT INTO lancamento (..., usuario_id, ..., chave_dedup, ...)
VALUES (...)
ON CONFLICT (usuario_id, chave_dedup) WHERE chave_dedup IS NOT NULL
DO NOTHING;   -- alvo parcial: declarar o predicado igual ao indice (SQLite e PostgreSQL aceitam)
```

---

## 4. Índices × asserções EXPLAIN (`pnpm db:explain`)

A spec guarda a **asserção** (query canônica + índice esperado); a **prova executável** é o script. Veredito Thor A3: "EXPLAIN colado envelhece" — aceito; recusa registrada: a asserção **não sai da spec**, sem ela o script não tem expected value (`rodada3-strange.md` §2, Defesa A3).

| # | Query canônica | Índice esperado | Asserção (SQLite `EXPLAIN QUERY PLAN`) |
|---|---|---|---|
| E1 | Saldo por conta (§3.2-a) | `idx_lanc_conta_data` + `idx_lanc_destino` | plano contém `MULTI-INDEX OR` com os dois índices; **nunca** `SCAN lancamento` |
| E2 | Realizado por categoria (§3.2-b) | `idx_lanc_categoria_data` | `USING INDEX idx_lanc_categoria_data` |
| E3 | `porStatus` da competência (§3.2-c) | `idx_lanc_usuario_data` | `USING INDEX idx_lanc_usuario_data` (faixa `data`, `pago_em` residual) |
| E4 | `atrasadosGlobais` global (§3.2-c) | `idx_lanc_usuario_data` | `USING INDEX idx_lanc_usuario_data` (range `data < :hoje`) |
| E5 | Lista do mês / próximos vencimentos (§3.2-d) | `idx_lanc_usuario_data` | `USING INDEX idx_lanc_usuario_data`; ordenação por varredura reversa do índice |
| E6 | "A vencer" por conta | `idx_lanc_aberto` | `USING INDEX idx_lanc_aberto` (índice parcial `pago_em IS NULL`) |
| E7 | Upsert de dedup (§3.2-e) | `ux_lanc_dedup` | plano de escrita cita `ux_lanc_dedup` (probe no índice parcial) |

**Script `pnpm db:explain`** (autoria: este assento; inventário: Vision — D2, `rodada2-strange.md:49`): seed sintético ~10k lançamentos (~3 anos de família), roda **dentro do container do perfil prod-like** (versão do SQLite = a de produção), compara cada plano contra a §4; desvio → **exit ≠ 0**. Nunca roda no host como prova da spec (versão/plano divergem — é o mesmo defeito que recusei no EXPLAIN estático).

---

## 5. Migração e rollback

### 5.1 Runner

- Arquivos `migrations/sqlite/NNNN_descricao.sql`, numerados, ordem lexical; **dono: este assento** (`rodada1-strange.md:45`).
- `pnpm db:migrate` = script TS próprio (~60 linhas; sem Knex/Prisma — `rodada1-strange.md:46`), mora no adaptador de infra (nunca vaza para domínio/uso; `rodada1-strange.md:45`).
- Para cada pendente: confere `checksum` sha256 do arquivo gravado — **divergiu do disco = aborta** (arquivo editado pós-aplicação nunca é "absorvido" em silêncio).
- Ordem de cada execução (ciclo consolidado):

```
1. SELECT dos pendentes + conferência de checksum dos já aplicados
2. PRAGMA integrity_check          → ≠ "ok"  ⇒ ABORTA (nada de DDL sobre banco suspeito)
3. VACUUM INTO $BACKUP_DIR/<db>-NNNN-<timestamp>.db  → erro ⇒ ABORTA (DDL não roda)
     retenção: mantém os 5 snapshots mais recentes (prune com log)
     -- a flag -- @destructive NÃO gateia o snapshot: ela marca a classe de plano de
     -- volta obrigatório (down + expand–migrate–contract), ver §5.2
4. BEGIN → executa o SQL → INSERT schema_migrations → COMMIT
   erro em qualquer passo ⇒ ROLLBACK + exit ≠ 0 (o one-shot derruba o up — §5.3)
```

- Fontes: `sqlite.org/pragma.html` (integrity_check), `sqlite.org/lang_vacuum.html` (`VACUUM INTO` — o alvo **não pode existir**, por isso timestamp no nome), `sqlite.org/lang_transaction.html`.

### 5.2 Classificação e planos de volta (nenhuma migração sem dois caminhos escritos)

| Classe | Exemplos | Plano de volta |
|---|---|---|
| **Aditiva** | `CREATE TABLE/INDEX`, `ADD COLUMN` | `NNNN_down.sql` obrigatório no mesmo PR (`rodada1-strange.md:51`); restore do down = comandos documentados |
| **`-- @destructive`** | `DROP`, troca de tipo, mudança de constraint | Snapshot `VACUUM INTO` obrigatório (§5.1) **e** viaje só no padrão **expand–migrate–contract** (Fowler, martinfowler.com/bliki/ParallelChange.html): expand em paralelo → backfill/duplo-write → contract remove a antiga só depois de provada (`rodada1-strange.md:51`) |
| **Rebuild de constraint/tipo** | SQLite só faz RENAME/ADD/DROP COLUMN direto | rebuild de 12 passos (`sqlite.org/lang_altertable.html`); por isso CHECKs mínimos desde a 1 (`rodada1-strange.md:52`); `ADD COLUMN ... REFERENCES` exige `DEFAULT NULL` |

**Backup frame (convergido — `spec-tech-strange.md:334-336` × Seção IV §4.4; revisão review-tech C3):** `VACUUM INTO` roda **antes de TODA migração** (§5.1; a flag `-- @destructive` marca só a classe de plano de volta — INC-3); aditivas também têm `down.sql` obrigatório, e `pnpm db:backup` (runbook do Thor, `rodada1-thor.md:27`) cobre snapshot sob demanda. `BACKUP_DIR`:
- **prod-like:** **bind `./backups:/backups` somente no serviço `db`** (`.gitignore` + `.dockerignore` excluem o diretório) — fora do repo, **sobrevive ao `down -v`** e é inspecionável sem Docker (a regra "destroy nunca vira apagamento de histórico" do Thor — `rodada1-thor.md:82` + minha condição na defesa A1, `rodada3-strange.md` §2; mount é decisão de compose, dono Thor — INC-1);
- **dev (host):** `<repo>/backups/` com `.gitignore` + `.dockerignore` (mesma condição).
- Restore = parar app → trocar arquivo → subir → `integrity_check` (**restore drill** é item de aceite, §9).

### 5.3 Orquestração (vereditos Thor A2/A3)

- **Prod-like = default do compose:** `docker compose up --build --wait` sobe `api+web+db` (diretriz literal da regra da casa).
  - serviço `db` = **one-shot** (`command: pnpm db:migrate`) → `api: depends_on: db: condition: service_completed_successfully` → `web: depends_on: api: condition: service_healthy` (Docker Docs, compose conditions). Migração falhou ⇒ `up` sai com exit ≠ 0 — erro de release barulhento, nunca crash-loop calado (é o corte do ataque A2 do Thor, aceito).
- **Dev P0 = inteiro no host** (`pnpm dev` roda API+Vite+arquivo SQLite no host — corte A3 aceito com as condições do Thor): o `pnpm dev` chama o **mesmo** `pnpm db:migrate` antes do watch — **uma fonte, dois gatilhos** (`rodada1-strange.md:60`). Sem container no dev: writer único fecha por física, caveat de bind/WAL cai junto.
- Nenhuma migração roda dentro do processo da aplicação (12-factor V, `12factor.net/build-release-run` — minha fonte em `rodada1-strange.md:88`).

---

## 6. Integridade em runtime (connection factory)

Tudo no **primeiro bloco de cada conexão**, dentro do adaptador SQLite (`rodada1-strange.md:55`):

```sql
PRAGMA foreign_keys = ON;      -- SQLite nasce com FK DESLIGADA, por conexão (sqlite.org/foreignkeys.html)
PRAGMA journal_mode = WAL;     -- leitura concorrente + durabilidade (sqlite.org/wal.html)
PRAGMA busy_timeout = 5000;
PRAGMA synchronous = NORMAL;   -- recomendado em WAL (mesma fonte)
```

- **Assert de boot (fail-fast):** logo após, `PRAGMA foreign_keys` deve voltar `1`; ≠ 1 ⇒ **aborta o start** (composition root, nunca por request). É **check privado do adaptador de dados** — critério de aceite de boot desta SPEC-TECH; autoria da prova = este assento, inventário = Vision (D2 fechada, `rodada2-strange.md:49`); **Stark aplica o mesmo assert em `/healthz/ready`** (idem). ADR da SPEC-TECH, fonte sqlite.org/foreignkeys.html.
- **`DATABASE_URL` absoluto (D14):** dev host = `file:<repo>/data/app.db`; prod-like = `file:/data/app.db` (named volume `orcamento_data`). O adaptador **recusa path relativo** no boot (mesma mecânica do assert acima — veredito Thor A4). `.env.example` documenta o formato; `.env` (git-ignorado) traz o path absoluto da máquina; `TZ=America/Sao_Paulo` documentado para o relógio de "hoje".
- **Escritor único:** assegurado pela topologia (§5.3), não por disciplina. Driver síncrono (`better-sqlite3`) embrulhado no adaptador — portas 100% `Promise` (`rodada2-strange.md:12`).

---

## 7. Caminho Postgres futuro

### 7.1 Hook de dialeto (síntese do confronto A4)

- O runner lê o scheme do `DATABASE_URL` (`file:`/`sqlite` × `postgres:`/`pg`) e escolhe `migrations/<dialeto>/NNNN_*.sql` — **~5 linhas** de custo hoje.
- P0: existe só `migrations/sqlite/`. **`migrations/postgres/` nasce quando `postgres:17` entrar de fato no compose** (com one-shot de migração e healthcheck) — recusa do Thor ao meu "espelho desde a migração 1" foi aceita por mim: DDL que nunca roda é a mesma prova morta do EXPLAIN estático (`rodada3-strange.md` §3, A4).
- **ADR obrigatório no dia do swap**, autoria Thor (compromisso do veredito dele): a promessa corrigida é "o **código da aplicação** não muda; driver + adaptador + **DDL das migrações** trocam junto" (12-factor IV garante a troca do *recurso* por config, não DDL idêntico — `12factor.net/backing-services`).

### 7.2 O que muda de verdade (mapa)

| Elemento | SQLite (P0) | PostgreSQL | Nota |
|---|---|---|---|
| PK | `INTEGER PRIMARY KEY` | `INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY` | `rodada1-strange.md:16`; postgresql.org/datatype-numeric.html |
| Centavos | `INTEGER` | `INTEGER` (teto 2^31−1 centavos ≈ R$ 21,4 mi por conta — ampla; `BIGINT` se um dia precisar, é aditiva no PG, 12-step no SQLite) | `rodada1-strange.md:5` |
| Datas | `TEXT` ISO | `TEXT` ISO — permanece (comparação lexicográfica idêntica); evolução para `date`/`timestamptz` = ADR à parte, não bloqueia o swap | `rodada1-strange.md:5` |
| `CHECK` / índice parcial / `FILTER` / `ON CONFLICT` | ✓ | ✓ (PG ≥ 9.4 FILTER, ≥ 9.5 ON CONFLICT) | sintaxe idêntica no subset |
| PRAGMAs | connection factory + assert | **não existem** — FK é sempre ativa; assert de boot condiciona ao dialeto | `rodada1-strange.md:56` |
| Ordenação `(data, id)` | varredura reversa do índice (rowid implícito) | se a paginação exigir plano perfeito: índice composto `(usuario_id, data, id)` — registrado como ajuste do checklist, não surpresa | divergência documentada agora |

### 7.3 Checklist de swap (execução única, ordem fixa)

1. `postgres:17` + volume + `healthcheck` no compose (Thor); 2. `DATABASE_URL` absoluto `postgres://...` (D14 mantida); 3. `pnpm db:migrate` aplica `migrations/postgres/`; 4. adaptador de repositório troca de driver — **portas idênticas, domínio intocado** (fronteiras Vision); 5. seed de usuário/categorias; 6. `pnpm db:explain` na variante PG (saída `using <idx>`); 7. smoke das queries (a)-(e) + checagem de violações de FK. Tudo é troca por config + adaptador: 12-factor IV.

---

## 8. Ban list portável (vai na SPEC-TECH como regra de escrita de código e de migração)

| Proibido | Por quê | Alternativa | Fonte |
|---|---|---|---|
| `strftime()/date()/julianday()` em query | funções do SQLite; migração dobra código | comparação de string ISO (`>=`/`<=`) — indexável e idêntica nos dois SGBDs | `rodada1-strange.md:39,92` |
| `INTEGER PRIMARY KEY AUTOINCREMENT` | monstros de semântica + sequence extra | `INTEGER PRIMARY KEY` comum | sqlite.org/lang_autoinc.html |
| `INSERT OR REPLACE` | apaga e reinsere (dispara FK/cascade, perde audit) | `INSERT ... ON CONFLICT DO UPDATE/DO NOTHING` | sqlite.org/lang_upsert.html |
| `rowid`/`oid` explícito | dependência física | PK declarada | sqlite.org/datatype3.html |
| `lower()`, `LIKE`, `COLLATE NOCASE` para busca pt-BR | ASCII-only: "Café" ≠ "café" em fold | normalização NFKC+lower **no domínio** ao gravar/buscar | `rodada1-strange.md:92` |
| `GLOB`, `RANDOM()`, `CURRENT_TIMESTAMP` | exclusivos ou relógio errado | domínio/`crypto` + relógio do servidor | 12factor.net/config |
| `PRAGMA` fora do adaptador | config de conexão, não SQL de domínio | connection factory (§6) | `rodada2-strange.md:59` |
| `DDL` fora do runner | sem checksum, sem registro, sem plano de volta | `pnpm db:migrate` | §5 |
| Tabela `fatura` / enum `status` de 3 estados / saldo coluna | duplicam fonte (ver §2.3-5, §2.4) | derivar na leitura | `rodada1-strange.md:27,21` |

---

## 9. Provas mecânicas (formato do inventário: artefato → comando → saída esperada — dono Vision)

| # | Artefato | Comando | Saída esperada |
|---|---|---|---|
| P1 | runner | `pnpm db:migrate` (2×) | 1ª: aplica 0001, exit 0, `schema_migrations` = 1 linha; 2ª: "nenhuma pendente", exit 0 |
| P2 | checksum | editar um NNNN já aplicado e rodar de novo | **aborta** com erro de checksum (exit ≠ 0) |
| P3 | integridade | rodar contra arquivo corrompido/truncado | `integrity_check` ≠ ok ⇒ aborta **antes** do DDL, zero snapshots gravados |
| P4 | rollback destrutiva | `pnpm db:migrate` em migração `-- @destructive` | snapshot `<db>-NNNN-<ts>.db` criado em `BACKUP_DIR`; rodada 6× ⇒ só 5 sobrevivem (prune logado) |
| P5 | restore drill | restaurar snapshot em arquivo temporário + `pnpm db:check` | `integrity_check` = ok; dados do momento do snapshot presentes |
| P6 | asserções de índice | `pnpm db:explain` (container prod-like, seed 10k) | exit 0; E1–E7 conforme §4; qualquer `SCAN lancamento` ⇒ exit ≠ 0 |
| P7 | assert de boot | subir app com `PRAGMA foreign_keys=0` forçado | processo **aborta** antes de aceitar request; `/healthz/ready` idem (Stark) |
| P8 | caminho absoluto | `DATABASE_URL=file:./data/app.db` | boot **aborta** (fail-fast do adaptador) |
| P9 | dedup | 2 inserts com o mesmo `chave_dedup` (2ª via upsert) | 1 linha; índice parcial único prova o comportamento |
| P10 | migração one-shot | `docker compose up --wait` com NNNN inválida | exit ≠ 0 do `up`; `api` **nunca** sobe (`service_completed_successfully`) |

---

## 10. Mudanças sobre as rodadas (registro honesto para a integração)

| # | Nas rodadas 1-2 | Consolidado aqui | Fonte do veredito |
|---|---|---|---|
| M1 | `VACUUM INTO` antes de **cada** migração (`rodada1-strange.md:50`, `rodada2-strange.md:29`) | **mantido: antes de TODA migração** + retenção **5** + destino `BACKUP_DIR` (bind `./backups` no serviço `db`); aditivas mantêm `down.sql` e `pnpm db:backup` cobre sob demanda | ataque Thor A1 (Sala: "só destrutiva" **RECUSADO** → snapshot pré-toda migração; a "moldura Thor aceita na Rodada 4" não consta em Sala/briefing/pauta — `spec-tech-strange.md:427`, review-tech C3) |
| M2 | destino `migrations/backups/` dentro do repo (`rodada1-strange.md:50`) | fora do repo: bind `./backups` no serviço `db` (prod-like) / `<repo>/backups/` no dev — INC-1 | Thor A1; minha condição na defesa A1 (`rodada3-strange.md` §2) |
| M3 | retenção "últimos 5" (minha defesa A1) | **5** (mantida — convergido com `spec-tech-thor.md` §4.4; review-tech C3) | mesma |
| M4 | `DATABASE_URL` relativa `file:./data/app.db` (`rodada1-strange.md:59`) | **absoluta** + fail-fast no boot | veredito Thor A4 |
| M5 | migração no `command:` do serviço `api` (`rodada1-strange.md:60`) | serviço **one-shot** `db` + `service_completed_successfully` | veredito Thor A2 (ACEITO integral) |
| M6 | EXPLAIN anexado à spec como output (`rodada1-strange.md:41`) | spec anexa **asserção**; prova = `pnpm db:explain` executável | veredito Thor A3 (aceito com a ressalva da asserção) |
| M7 | proveniência aceita no input da API (`rodada1-strange.md:63`, `rodada2-strange.md:30`) | `fonte` sim (default `'manual'`); **`chave_dedup`/`importacao_id` server-only** (400 strict; "aceitar e ignorar" recusado) | veredito Spidey→Stark A3 |
| M8 | meu voto: `migrations/postgres/` espelho desde a 1 (A4-a) | recusado por Thor e **concedido**: hook de dialeto + diretório PG só com PG real + ADR | veredito Thor A4 |
| M9 | D3' (rodada 2): pagamento de fatura = transferência + `chave_dedup` no P0 | confirmado, com corte: **P0 sem fluxo de fatura** (cartão = P1); chave gerada no servidor quando o fluxo nascer | veredito Spidey→Stark A3 |
| M10 | não coberto pelas minhas rodadas 1-2 | `porStatus {pago,pendente,atrasado} + atrasadosGlobais {totalCents,desde}` (substitui `atrasadoDesde` — review-tech C1/INC-14) entram no inventário de queries (§3.2-c); vocabulário `status=pendente`/`order` fixado (§3.2-d); alerta **global** de atrasados = SPEC-PROD | vereditos Spidey→Stark A1/A2 e Vision→Lex A4 |

**Divergências minhas que permanecem (nenhuma bloqueante):** nenhuma. Os 4 ataques que recebi foram aceitos com nuance (defesa em `rodada3-strange.md` §2) e meus 4 ataques ao Thor fecharam como síntese (§3 do mesmo arquivo). Zero itens em aberto para o usuário neste par (Sala de Confronto, fechamentos).

---

## 11. Fontes

**Documentação técnica**
- SQLite — Data Types (datatype3.html) · URI Filenames (uri.html) · Foreign Keys (foreignkeys.html) · WAL (wal.html) · VACUUM / `VACUUM INTO` (lang_vacuum.html) · ALTER TABLE 12 passos (lang_altertable.html) · PRAGMA (pragma.html) · EXPLAIN (lang_explain.html) · UPSERT (lang_upsert.html) · AUTOINCREMENT (lang_autoinc.html) · Transactions (lang_transaction.html) — sqlite.org
- PostgreSQL — Numeric Types / IDENTITY (postgresql.org/datatype-numeric.html)
- Twelve-Factor App — III Config (12factor.net/config) · IV Backing services (12factor.net/backing-services) · V Build, release, run (12factor.net/build-release-run) · X Dev/prod parity (12factor.net/dev-prod-parity)
- Docker Docs — Compose `depends_on` conditions (docs.docker.com/reference/compose-file/services) · Volumes (docs.docker.com/engine/storage/volumes) · Dockerfile best practices (docs.docker.com/build/building/best-practices)
- OWASP Cheat Sheet Series — Password Storage (cheatsheetseries.owasp.org/project-password-storage/) e Session Management (cheatsheetseries.owasp.org/cheatsheets/session_management/) — contrato de hash/cookie do Stark (`rodada1-stark.md:78`)

**Engenharia de projeto**
- Martin Fowler — *Parallel Change* / Expand and Migrate (martinfowler.com/bliki/ParallelChange.html) · *YAGNI* (martinfowler.com/bliki/Yagni.html)
- Nygard & Cunningham — *Documenting Architecture Decisions* (2011) — ADR do swap de dialeto (§7.1)

**Sessão 0007** — `briefing.md` (:22 OFX adiado, :26 sem CI, :30 proveniência não adiada) · `rodada{1,2,3}-strange.md` · vereditos da nota canvas "Sala de Confronto" · respostas de pares citadas inline (`rodada2-lex.md`, `rodada2-stark.md`, `rodada2-thor.md`, `rodada2-vision.md`).


---

# SEÇÃO IV — INFRAESTRUTURA E OPERAÇÃO (Thor)


Sessão 0007 — Orçamento Familiar MVP. Seção **autocontida** para o Vision integrar à SPEC-TECH consolidada.

- **Dono desta seção:** Thor (SRE/Infra/Ops) — `Dockerfile`, `compose.yml`/`compose.dev.yml`, `.dockerignore`/`.gitignore`, scripts pnpm, contrato de healthcheck (divisão de donos fixada pelo Vision, `rodada2-vision.md:63` e resposta T1 da `rodada2-thor.md` §1).
- **Fronteiras respeitadas:** endpoints/DTO/`openapi.yaml` = Stark; DDL/migrações/runner de schema = Strange; domínio e portas = Lex; UI/`vite.config.ts` (exceto o bloco de proxy exigido aqui) = Spidey; ADRs no registro = Vision (o conteúdo dos ADRs infra está nesta seção).
- **Fontes:** `rodada1-thor.md`, `rodada2-thor.md`, `rodada3-thor.md` (ataques/defesa) e os vereditos da Sala de Confronto (`rodada3-strange.md` §2 + entradas `[Thor → Strange]` / `[Strange → Thor]` na nota Sala).
- **Estado do projeto:** spec-only — nenhum código existe ainda; tudo abaixo é decisão a ser materializada na SPEC-TECH. Os YAMLs são **esqueletos ilustrativos**, não arquivos finais.

---

## 1. Modos de execução

Três modos, um só contrato (mesma `.env`, mesmo `/healthz`, mesma origem `http://localhost:<HTTP_PORT>`):

| # | Modo | Comando | Onde roda | Arquivo SQLite | Uso |
|---|---|---|---|---|---|
| 1 | **Host dev** | `pnpm dev` | api (`nest start --watch`) e web (`vite`) no **host** | `DATABASE_URL=file:<repo>/data/app.db` (absoluto, bind) | **Default do loop de edição** — HMR nativo, sem overhead de container (permissão "dev fora do container", briefing/pauta) |
| 2 | **Dev em container** | `pnpm up:dev` | api+web em containers com **bind mounts de código e hot-reload** (`nest --watch`, `vite` com HMR); `db` one-shot | mesmo arquivo `./data/app.db` via bind `./data:/data` | Máquina nova, reprodução, "sobe tudo igual" |
| 3 | **Prod-like** (aceite) | `pnpm up:prod` | imagens multi-stage, não-root, nginx como origem única | named volume `orcamento_data` → `file:/data/app.db` | **Critério de aceite** de toda entrega de infra (etapa 7, `briefing.md:46`) |

**Invariante de escrita (física, não disciplina):**

- Modos 1 e 2 compartilham o **mesmo arquivo** → exclusão mútua imposta por **trava** `./data/.lock` (JSON `{pid, modo, iniciado_em}`): `pnpm dev` e `pnpm up:dev` abortam se a trava estiver com PID vivo, e a liberam na saída. Escrita concorrente em dois processos sobre o mesmo WAL corrompe o banco (`sqlite.org/wal.html`) — mensagem de erro da trava cita essa fonte.
- Modo 3 usa storage **fisicamente distinta** (named volume) → não há conflito possível com 1/2; dado de ambiente é separado por decisão (ver §11, condição 2 do veredito D3): `prod-like` nasce populado pelo seed (`pnpm db:seed` — **passo documentado apenas do modo 3**; INC-7: reusa o **MESMO caso de uso de primeiro-acesso** em transação única e deixa `configurado=true` coerente com `GET /auth/status`; o caminho de produção/primeiro uso segue boot → `configurado=false` → onboarding, **sem rodar seed**), nunca "herda" o dado de dev por acidente.
- No confronto, o corte "dev P0 só no host" foi aceito (Strange, `rodada3-strange.md` §A3; minhas condições em `rodada3-thor.md` §2-D3). O âmbito desta rodada 4 (presidente) manda constar o compose dev com hot-reload: o **Modo 2 é reaberto exatamente com o mecanismo que registrei como alternativa válida no confronto** — a trava PID+inode (`rodada3-thor.md` §2-D3, condição 3). Modo 1 permanece o default do dia a dia; Modo 3 permanece o de aceite.

---

## 2. Serviços e arquivos compose

### 2.1 Dois arquivos, um contrato — por que não `profiles`

- `compose.yml` — **base = prod-like**. `docker compose up --build --wait` sem flag nenhuma sobe `api + web + db` (atende literalmente a diretriz "compose: api+web+db"; desdobramento da condição 3 do veredito D3, `rodada3-thor.md` §2-D3).
- `compose.dev.yml` — **override do modo 2**: troca comandos, adiciona bind mounts de fonte e troca o volume de `/data` por bind. Mesmos **nomes de serviço** (`db`, `api`, `web`) em dois modos.
- `profiles` foi descartado porque `profile` é por serviço: dois modos do mesmo serviço exigiriam `api` + `api-dev` duplicando healthcheck/depends_on/versionagem (Docker Docs, *Compose profiles*). O padrão "arquivos múltiplos" (Docker Docs, *Use multiple Compose files*) troca comportamento **por override**, sem duplicação, e mantém o default prod-like sem flag.

### 2.2 `compose.yml` (esqueleto ilustrativo — base/prod-like)

```yaml
name: orcamento-familiar
services:
  # one-shot: ciclo de vida do dado (SQLite não é servidor TCP — não há processo 24/7)
  db:
    build: { context: ., dockerfile: Dockerfile, target: prod,
             args: { USER_ID: "${USER_ID:-1000}", GROUP_ID: "${GROUP_ID:-1000}" } }
    command: ["pnpm", "db:migrate"]
    env_file: [.env]
    environment:
      HOST: 0.0.0.0
      DATABASE_URL: file:/data/app.db    # absoluto DENTRO do container (veredito A4)
      BACKUP_DIR: /backups
    volumes:
      - orcamento_data:/data
      - ./backups:/backups               # bind de escrita SOMENTE no serviço de migração (veredito D1)
    restart: "no"                        # exit code é o sinal — nunca crash-loop (veredito A2)
    logging: { driver: local, options: { max-size: "10m", max-file: "3" } }

  api:
    build: { context: ., dockerfile: Dockerfile, target: prod,
             args: { USER_ID: "${USER_ID:-1000}", GROUP_ID: "${GROUP_ID:-1000}" } }
    env_file: [.env]
    environment:
      HOST: 0.0.0.0                      # proxy e healthcheck precisam alcançar (Stark, T2)
      DATABASE_URL: file:/data/app.db
    init: true
    stop_grace_period: 30s               # graceful shutdown: SIGTERM -> enableShutdownHooks -> app.close -> exit 0 (Stark, T2)
    restart: unless-stopped
    depends_on:
      db: { condition: service_completed_successfully }   # release distinta do run (12-factor V; veredito A2)
    healthcheck:                          # sem curl na imagem: usa node (garantido)
      test: ["CMD", "node", "-e",
             "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/healthz/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
      interval: 5s
      timeout: 3s
      retries: 12
      start_period: 15s
    volumes: [orcamento_data:/data]
    logging: { driver: local, options: { max-size: "10m", max-file: "3" } }
    # porta NÃO publicada: origem única via web (12-factor VII)

  web:                                    # origem única: serve estático + proxy /api e /healthz
    build: { context: ., dockerfile: Dockerfile, target: web }   # nginx-unprivileged + dist/ já built
    ports: ["${HTTP_PORT:-8080}:8080"]    # única porta publicada do ambiente
    depends_on:
      api: { condition: service_healthy }
    healthcheck:
      test: ["CMD-SHELL", "wget -qO- http://127.0.0.1:8080/ >/dev/null 2>&1 || exit 1"]  # busybox wget (base alpine)
      interval: 10s
      timeout: 3s
      retries: 6
    logging: { driver: local, options: { max-size: "10m", max-file: "3" } }

volumes:
  orcamento_data:   # destruível só por destroy --yes; NUNCA montado junto de ./backups (veredito A1)
```

### 2.3 `compose.dev.yml` (esqueleto ilustrativo — override do modo 2)

```yaml
services:
  db:                                     # bootstrap serializado: instala deps e migra ANTES da API subir
    command: ["sh", "-c", "pnpm install --frozen-lockfile && pnpm db:migrate"]
    environment:
      DATABASE_URL: file:/data/app.db     # MESMO valor da base — o que muda é só a origem do mount
      BACKUP_DIR: /backups
    volumes:
      - ./data:/data                      # merge por target: substitui orcamento_data:/data
      - ./backups:/backups
      - ./:/app                           # fonte viva: migrações atuais, sem rebuild
      - pnpm_store:/app/node_modules      # node_modules NUNCA via bind (armadilha de sync)

  api:
    command: ["pnpm", "exec", "nest", "start", "--watch"]
    environment:
      HOST: 0.0.0.0
      API_PROXY_TARGET: http://api:3000   # consumido só pelo vite.config.ts (dev-only)
    volumes:
      - ./data:/data
      - ./:/app
      - pnpm_store:/app/node_modules

  web:
    build: { context: ., dockerfile: Dockerfile, target: dev }
    command: ["pnpm", "exec", "vite", "--host", "0.0.0.0", "--port", "8080"]  # porta interna fixa; CLI vence o config
    environment:
      API_PROXY_TARGET: http://api:3000
    volumes:
      - ./:/app
      - pnpm_store:/app/node_modules
    # ports: NÃO declarar aqui — a base já publica ${HTTP_PORT}:8080 (ports concatenam entre arquivos)

volumes:
  pnpm_store:
```

Regras de merge relevantes (Docker Docs, *Multiple Compose files*): `volumes` são mesclados **por target** (o bind `/data` da dev substitui o named volume); `ports` são **concatenados** — por isso a porta vive só na base.

### 2.4 Ordem de subida determinística (modo 2 e 3)

`db` (one-shot, exit 0) → `api` (depende de `service_completed_successfully`, só então `healthy` via `/healthz/ready`) → `web` (depende de `service_healthy`).

- Falha de migração = `docker compose up` **exit ≠ 0** apontando o serviço culpado — nunca `api` em crash-loop silencioso (é a alternativa que Strange aceitou integralmente, veredito A2 em `rodada3-strange.md` §2).
- `pnpm up:*` envolve `up --build --wait --wait-timeout 180` e, em falha, imprime `docker compose ps` + `logs --tail=50` dos serviços antes de sair com exit ≠ 0 (a falha é barulhenta e aponta dono — minha pergunta-assinatura: *a falha vira alerta em vez de silêncio*).

### 2.5 `web` em dev e em prod — proxy único, zero CORS

- **Prod-like:** `nginxinc/nginx-unprivileged:alpine` (Docker Hub), escuta 8080 sem raiz. `deploy/nginx.conf` mínimo:

  ```nginx
  server {
    listen 8080;
    root /usr/share/nginx/html;
    location /            { try_files $uri $uri/ /index.html; }        # SPA
    location /api/        { proxy_pass http://api:3000;
                            proxy_set_header Host $host;
                            proxy_set_header X-Forwarded-Proto $scheme;
                            proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for; }
    location /healthz      { proxy_pass http://api; }                  # contrato em §3
  }
  ```

  Nest **não** serve estático; front e API falam na mesma origem ⇒ `credentials: 'include'` sem CORS (decisão C2, `rodada1-thor.md:32`, confirmada ao Stark na `rodada2-thor.md` §2).
- **Dev (modos 1 e 2):** o proxy do Vite faz o mesmo papel. **Requisito ao `vite.config.ts` (dono Spidey)** — bloco obrigatório desta seção:

  ```ts
  server: {
    host: '0.0.0.0',                                   // modo 2: alcançável na rede do compose
    port: Number(process.env.HTTP_PORT ?? 8080),       // modo 1: origem http://localhost:8080
    proxy: {
      '/api':      process.env.API_PROXY_TARGET ?? 'http://127.0.0.1:3000',
      '/healthz':  process.env.API_PROXY_TARGET ?? 'http://127.0.0.1:3000',
    },
  }
  ```

  Modo 1: `API_PROXY_TARGET` ausente → proxy para o Nest no host. Modo 2: compose seta `http://api:3000` (rede interna). `VITE_API_BASE` default `''` (relativo) — só exceção de CDN justificaria valor (Spidey, `rodada2-spidey.md:82`).

---

## 3. Contrato `/healthz` (dono do contrato: Thor; implementação: Stark)

| Endpoint | Comportamento | Consumidor |
|---|---|---|
| `GET /healthz/live` | 200 sem I/O (processo vivo) | debug / política de restart |
| `GET /healthz/ready` | `SELECT 1` **e** `PRAGMA foreign_keys` pela porta do repositório: 200 `{"status":"ok","db":"up"}` / 503 `{"status":"degraded","db":"down"}` | `healthcheck` do `api`, `depends_on: service_healthy`, `up --wait`, `pnpm health`, health check de cloud |

- Sem `auth`, fora do prefixo `/api`, adaptador de infra (restrição de fronteira do Vision, `rodada2-vision.md:93-98`); no `openapi.yaml` com `security: []` + tag `infra` (compromisso do Stark, T2 da `rodada2-thor.md` §1).
- `pnpm health` = `curl -fsS http://localhost:${HTTP_PORT}/healthz/ready` — **mesmo comando nos três modos** (proxy do Vite e do nginx encaminham `/healthz`).

---

## 4. Persistência: caminhos, UID, WAL, backups

1. **Caminho absoluto obrigatório (veredito A4, aceito por Strange em `rodada3-strange.md` §2).** `DATABASE_URL` relativo depende de CWD: host e container podem gravar em dois arquivos diferentes e o dado "some" ao alternar de modo. Regra: **fail-fast no composition root** — a aplicação aborta o boot se `DATABASE_URL` for relativo, se o diretório não existir ou não for gravável (mesma mecânica do assert de PRAGMA do runner, `rodada1-strange.md:55`). Formatos: modo 1 → `file:<repo>/data/app.db`; modos 2 e 3 → `file:/data/app.db`.
2. **UID sem promessa vã (vereditos D2/A2, aceitos).** `Dockerfile` com `ARG USER_ID/GID` (default 1000; `pnpm up:*` passa `$(id -u)`/`$(id -g)` via `.env`), stage de base **comum** a `api` e `db` com `USER` idêntico, e `install -d -o $USER_ID -g $GROUP_ID /data` antes do `USER` — named volume vazio herda essa ownership na primeira montagem (Docker Docs, *Volumes*). Drill de aceite: **INSERT real pela imagem final sobre o volume gerando `-wal`** (script `pnpm db:drill`) — `touch` não serve; `sqlite.org/wal.html` mostra que `-wal`/`-shm` nascem no **diretório**.
3. **WAL/PRAGMAs** (`journal_mode=WAL`, `busy_timeout=5000`, `foreign_keys=ON`, aplicados no connection factory desde a primeira linha) são decisão do adaptador de dados (Strange, `rodada2-strange.md:28`) — infra não sobrescreve, só garante as condições (caminho absoluto, UID, escritor único).
4. **Backups (vereditos A1 e D1).** Runner executa, nesta ordem: **`PRAGMA integrity_check` → `VACUUM INTO` → migração em transação → `schema_migrations`**. Regras:
   - Snapshot **antes de TODA migração** (meu corte "só destrutiva" foi recusado com razão: backfill em migração aditiva muta dado vivo — `rodada3-strange.md` §2 Defesa A1; mantenho a flag de destrutiva só como *classe obrigatória de plano de volta*).
   - Destino: **`BACKUP_DIR` fora do repo e fora do volume destruível** — host `<repo>/backups` (bind `/backups` só no serviço `db`); `.gitignore` + `.dockerignore` excluem `backups/` (dado financeiro não versiona nem vai para imagem).
   - Nome: `app-<NNNN>-<YYYYMMDDTHHMMSS>.db` (timestamp resolve o retry — "`The file named by the INTO clause must not previously exist`", `sqlite.org/lang_vacuum.html` — e dá ordem cronológica).
   - **Retenção: últimos 5 snapshots + prune com log** no runner (número do veredito A1; disco é o custo real — `SQLITE_FULL` é falha silenciosa, Google SRE Book cap. 6).
   - `integrity_check` falhou → **aborta antes do DDL**, exit ≠ 0 (nunca restaurar corrupção com confiança — ataque D1 aceito por mim).
   - Restore (`pnpm db:restore`): parar `api` → trocar o arquivo → subir; **restore drill é item de aceite** (§10): backup → restaurar em arquivo temporário → `integrity_check` → comandos documentados no runbook.
5. **Destruição.** `pnpm destroy` exige flag `--yes`, lista o que será apagado (inclui o volume com histórico), sugere `db:backup` antes; **nenhum script apaga `backups/`** — histórico só some por ação manual (`rodada1-thor.md:82`, ajuste do veredito A1: `down -v` não pode levar db e backup juntos).

---

## 5. Migrações e o runner DDL

1. **Fonte única:** `pnpm db:migrate` (runner de Strange: transação, checksum, `VACUUM INTO` na ordem da §4.4). **Dois gatilhos, um binário:** modo 1 → chamado por `pnpm dev` antes de subir a API; modos 2 e 3 → serviço `db` one-shot.
2. **Proibido no processo `api`** — nada de `command: sh -c "pnpm db:migrate && pnpm start"`: `command:` roda a cada start e vira crash-loop calado (veredito A2, aceito integral por Strange; 12-factor V *Build, release, run* e IX *Disposability*).
3. **Asserção executável no lugar de output colado (veredito A3, ACEITO com nuance).** A SPEC-TECH guarda, para cada índice: `query canônica` + `índice esperado` + plano esperado (`USING INDEX idx_...`). O `EXPLAIN QUERY PLAN` roda como script **`pnpm db:explain`**: seed de volume realista (`pnpm db:seed:bulk`, ~10k linhas), executado **dentro do container do modo 3** (paridade de versão do SQLite com o runtime, 12-factor X), **exit ≠ 0** se o plano não usar o índice esperado. A spec anexa asserção, não output.
4. **ADR-11 (ex-"ADR-003") — Troca de SGBD = adaptador + driver + DDL das migrações** (registro unificado §0.3; conteúdo meu, correção aceita do ataque D4 de Strange):

   - *Contexto:* minha promessa "trocar de banco é mudar a variável, `api`/`web` não mudam uma linha" (`rodada2-thor.md:34,38`) é verdade para o **código da aplicação**, mentira para o **DDL** (`INTEGER PRIMARY KEY` → `IDENTITY`, PRAGMAs SQLite-only, rebuild de 12 passos — `rodada1-strange.md:16,52,55`).
   - *Decisão:* 12-factor IV garante que o **recurso anexado** troca por config; o runner nasce com **costura por dialeto** escolhida pelo `DATABASE_URL` (~5 linhas, testada uma vez). Código da aplicação não muda.
   - *Consequências:* `migrations/postgres/` **não nasce agora** — DDL espelho sem Postgres real é prova que não se executa (veredito A4; YAGNI/Fowler, fonte do próprio Strange em `rodada1-strange.md:87`); nasce quando existir `postgres:17` em compose rodando cada migração como one-shot.

---

## 6. Configuração (12-factor III) — `.env` / `.env.example`

Uma fonte de verdade: **`.env` na raiz (git-ignorado) + `.env.example` versionado**, consumido igual por `pnpm dev` (dotenv) e pelo compose (`env_file:`). Chaves:

| Variável | Exemplo | Quem lê | Observação |
|---|---|---|---|
| `PORT` | `3000` | Nest (Stark, T2) | porta interna; nunca publicada no compose |
| `HOST` | `127.0.0.1` | Nest (Stark, T2) | host dev não expõe na LAN; compose **override** `0.0.0.0` (proxy/healthcheck) |
| `HTTP_PORT` | `8080` | vite (modo 1) + `ports` do compose | **uma origem só**: `http://localhost:8080` nos três modos |
| `DATABASE_URL` | `file:<repo>/data/app.db` | adaptador de dados | absoluto; compose override `file:/data/app.db` para containers (§4.1) |
| `BACKUP_DIR` | `<repo>/backups` | runner | compose override `/backups` no serviço `db` |
| `TZ` | `America/Sao_Paulo` | adaptador de dados / Clock (Strange) | deriva "hoje" do domínio (III §6 D3; INC-9); documentada no `.env.example`, consumida por api+db |
| `USER_ID` / `GROUP_ID` | `1000` | build args do Dockerfile | alinham container e host (§4.2) |
| `COOKIE_SECURE` | `false` | Nest (Lex, T5) | `true` na cloud; **nunca hardcoded** |
| `API_PROXY_TARGET` | `http://127.0.0.1:3000` | só `vite.config.ts` | dev-only; modo 2 = `http://api:3000` |
| `VITE_API_BASE` | *(vazio)* | front | default `''`; só exceção de CDN define valor |
| `SEED_SENHA` | *(vazio)* | só `pnpm db:seed` (modo 3) | senha do seed por argumento ou env; **vazia/ausente ⇒ aborta (exit ≠ 0)**; proibido default hardcoded no script e valor real no `.env.example` (Lex, SPEC-PROD.md:135, INC-7) |

- Overrides vivem **no compose** (config de deploy por ambiente — 12-factor III) e só nas três chaves acima; não há seção `environment:` duplicando as demais (evita a divergência E2 da `rodada1-thor.md:43`).
- `NODE_ENV` é definido pelo modo (dev/prod), não fica no `.env`.
- **Proibido na aplicação:** `localhost`, IP, porta ou path fixo — a lista de mecanismos: `PORT`/`HOST` via env (Stark), `DATABASE_URL` (Strange), `/api` relativo via proxy (Vite/nginx), `COOKIE_SECURE` (Lex), `HTTP_PORT` (esta seção). Se a SPEC-TECH aceitar um desses fixos em código, a divergência "cloud sem dívida" reabre (`rodada2-thor.md` §3-4).

---

## 7. Scripts pnpm (raiz do `package.json`)

| Script | Comando essencial | Notas |
|---|---|---|
| `pnpm dev` | trava → `db:migrate` → `concurrently` (`nest start --watch` + `vite`) | default do modo 1; libera trava no exit |
| `pnpm dev:api` / `pnpm dev:web` | um serviço só, no host | dev loop dirigido |
| `pnpm up:dev` | trava → `mkdir -p data backups` → `docker compose -f compose.yml -f compose.dev.yml up --build --wait --wait-timeout 180` + handler de falha (ps + logs) | modo 2 |
| `pnpm down:dev` | mesmo `-f`, `down` (mantém `./data`), solta trava | |
| `pnpm up:prod` | `docker compose up --build --wait --wait-timeout 180` + handler de falha | modo 3 = aceite; **exit ≠ 0 = falha de release** |
| `pnpm down` | `docker compose down` (mantém volume `orcamento_data`) | |
| `pnpm destroy --yes` | avisa o que apaga → sugere `db:backup` → `docker compose down -v --remove-orphans` | flag obrigatória; nunca toca em `backups/` |
| `pnpm db:migrate` | runner único | gatilho manual ou via `pnpm dev` |
| `pnpm db:backup` | `VACUUM INTO` manual em `BACKUP_DIR` com timestamp | |
| `pnpm db:restore` | runbook: parar `api` → trocar arquivo → subir | drill em §10 |
| `pnpm db:check` | `PRAGMA integrity_check` sobre o arquivo restaurado (arquivo temporário) | restore drill P5; canonizado do inventário Strange (INC-10) |
| `pnpm db:drill` | INSERT real + `-wal` + rollback pela imagem final | gate do veredito D2 |
| `pnpm db:seed` / `pnpm db:seed:bulk` | `db:seed` = primeiro-acesso via **o MESMO caso de uso** (usuário + categorias na transação única; modo 3/dev; senha de arg/env, vazia = erro); `db:seed:bulk` = só 10k lançamentos p/ `db:explain` — nunca cria usuário/conta | domínio do Strange/Lex; INC-7 fechada (Lex 29/09) |
| `pnpm db:explain` | roda asserções de índice dentro do modo 3; exit ≠ 0 fora do plano | veredito A3 |
| `pnpm health` | `curl -fsS http://localhost:$HTTP_PORT/healthz/ready` | idêntico nos 3 modos |
| `pnpm logs` / `pnpm logs:dev` | `docker compose logs -f` (+ `-f compose.dev.yml`) | logs só em stdout (§9) |
| `pnpm doctor` | pré-flight: `.env` existe? `DATABASE_URL`/`BACKUP_DIR` absolutos? trava ocupada? porta `$HTTP_PORT` livre? disco ≥ 2× o DB (reserva do `VACUUM INTO`)? | fail-fast antes de subir (§4.1, §4.4) |

Ninguém digita `docker compose ...` decorado. `pnpm` versionado via `packageManager`/corepack (o Dockerfile usa `corepack enable`). `concurrently` é dev-dependency da raiz.

---

## 8. Preparo para cloud (diretriz fixa 3: localhost agora, cloud depois, **sem dívida**)

| Localhost hoje | Cloud depois | Por que não há dívida |
|---|---|---|
| `nginx` (estático + proxy, porta única) | CDN/obj storage (estático) + ALB/Ingress com TLS (proxy) | Nest nunca serviu estático; front é relativo (`VITE_API_BASE=''`) |
| `docker compose up --wait` | definição de serviço gerenciada (as mesmas imagens) | build é imagem multi-stage idempotente, não "máquina preparada" |
| named volume `orcamento_data` | disco persistente único (EBS/PV) | **SQLite é single-node**: escala horizontal exige Postgres — aberto pelo ADR-11 (ex-"ADR-003"; costura por dialeto), não por reescrita |
| `./backups` + `VACUUM INTO` | sync do `BACKUP_DIR` para storage de objetos | mesmo runner, mesma ordem; muda o destino da env |
| `/healthz/live` + `/healthz/ready` | health check do target group / probes | contrato de fronteira, sem auth, já sem I/O vs com I/O |
| stdout + `docker compose logs` | CloudWatch/Loki/etc. (12-factor XI) | **nenhum arquivo de log dentro do container** |
| `COOKIE_SECURE=false` | `true` por env | TLS termina no proxy da cloud; X-Forwarded-Proto já no nginx |
| `pnpm dev` no host | build/CI da imagem | dev é conveniência, artefato é a imagem |

Checklist "zero hardcode": sem `localhost`/IP/porta/path fixo na aplicação (§6); `HTTP_PORT` é env; `DATABASE_URL` é a única verdade do banco; uma origem nos dois modos (zero CORS para configurar em cloud).

---

## 9. Segurança operacional, logs e limitações

- **Não-root** em `api`/`db` (`ARG USER_ID` + `USER`); `web` = `nginx-unprivileged`. **Multi-stage** (targets `dev` / `build` / `prod` / `web`) e **`.dockerignore`** obrigatório: `node_modules`, `data/`, `backups/`, `.env`, `.git/`, artefatos de sessão — build local ≠ build cloud é o que o `.dockerignore` impede. Prova mecânica barata: **hadolint** sem erros novos (mesmo sem CI — `briefing.md:26`).
- **Logs em stdout/stderr** (12-factor XI), rotação via log driver (`max-size: 10m`, `max-file: 3`); nenhum arquivo de log no container.
- **Graceful shutdown:** `stop_grace_period: 30s` + `init: true`; contrato do Stark (SIGTERM → `app.close()` → exit 0, T2).
- **TLS no MVP: NÃO** — risco aceito pelo Lex com texto registrado: *"TLS fora do MVP em localhost (risco aceito: credencial trafega em loopback sem cifra; ambiente single-user sem exposicao de rede); cookie HttpOnly+SameSite; cookie Secure configuravel via COOKIE_SECURE para a cloud."* (`rodada2-lex.md:39-40`).
- **Limitação conhecida:** bind de SQLite sobre **virtiofs (Docker Desktop/macOS)** é arriscado com WAL (`sqlite.org/wal.html`) — em macOS, modo 1 (host) é o recomendado para os dados; modo 3 usa named volume (dentro da VM, sem virtiofs) e fica seguro. Registrado como limitação, não como surpresa (`rodada2-thor.md` §2-4).
- **Alternativa registrada, não default:** `compose watch` para sync de código (Docker Docs, *file watch*) — se um dia o time for 100% containerizado.

---

## 10. Critérios de aceite (provas mecânicas — etapa 7, `briefing.md:46`)

1. `pnpm doctor` → ok (env, caminhos absolutos, trava, disco, porta).
2. `pnpm up:prod` → **exit 0**; `docker compose ps` → `db` Exited(0), `api` healthy, `web` healthy.
3. `curl -fsS http://localhost:8080/healthz/ready` → `200 {"status":"ok","db":"up"}`.
4. `pnpm up:dev` → idem no modo 2; editar arquivo da api reflete sem rebuild (hot-reload provado).
5. `pnpm dev` → idem no modo 1; tentar `pnpm up:dev` com o modo 1 ativo **aborta pela trava** (invariante da §1 provada, não prometida).
6. Migração com falha simulada → `pnpm up:prod` **exit ≠ 0** apontando `db` (falha barulhenta, sem crash-loop).
7. `pnpm db:explain` → exit 0; `pnpm db:drill` → exit 0 e `-wal` presente após escrita (ownership provada).
8. **Restore drill:** `db:backup` → restaurar em arquivo temporário → `integrity_check` ok → comandos no runbook.
9. `pnpm destroy --yes` → sobe do zero com `pnpm up:prod` (ambiente descartável comprovado); `backups/` intactos.

---

## 11. Decisões incorporadas do confronto (vereditos)

| Veredito | De/para | O que mudou nesta seção |
|---|---|---|
| **A1 — ACEITO PARCIAL** | Strange sobre meu ataque ao `VACUUM INTO` | retenção **5** + prune com log (§4.4); nome com timestamp; `BACKUP_DIR` fora do repo e fora do volume (`external`/host bind); runner exit ≠ 0; **recusa aceita** do meu corte "só destrutiva" → snapshot antes de toda migração |
| **A2 — ACEITO INTEGRAL** | Strange | `db` one-shot + `service_completed_successfully` + `up --wait` exit ≠ 0; nunca migração no `command:` do `api` (§2.4, §5.2) |
| **A3 — ACEITO COM NUANCE** | Strange | `pnpm db:explain` aceito; **asserção** (query + índice + `USING INDEX`) continua obrigatória na spec (§5.3) |
| **A4 — ACEITO O DEFEITO** | Strange | `DATABASE_URL` absoluto + fail-fast (§4.1); **moldura "incoerente com 12-factor III" recusada por ele e aceita por mim** — causa certa é aliasing de CWD, registrada assim |
| **D1 — ACEITO c/ ajustes** | mim sobre Strange | ordem `integrity_check → VACUUM INTO → migração`; destino `./backups/` host (bind só no `db`); restore drill como aceite (§4.4) |
| **D2 — ACEITO INTEGRAL** | mim sobre Strange | `ARG USER_ID` de stage comum + `install -d` + drill INSERT com `-wal` como gate (§4.2) |
| **D3 — ACEITO (corte) c/ 3 condições** | mim sobre Strange | caminho absoluto (cond. 1 → §4.1), dado por ambiente com seed no modo 3 (cond. 2 → §1), writer-único fecha por física no modo 1 + trava PID no modo 2 reaberto pelo âmbito desta rodada (cond. 3 → §1); `docker compose up` default = prod-like (§2.1); caveat virtiofs caiu do modo 1 e permanece como limitação do modo 2 (§9) |
| **D4 — ACEITO correção (b), RECUSADO (a)** | mim sobre Strange | **ADR-11** (ex-"ADR-003"; §5.4); costura por dialeto no runner; `migrations/postgres/` adiada para houver Postgres real |

---

## 12. Fontes de mercado

1. **The Twelve-Factor App** — III Config `https://12factor.net/config`; IV Backing services `https://12factor.net/backing-services`; V Build, release, run `https://12factor.net/build-release-run`; VII Port binding `https://12factor.net/port-binding`; IX Disposability `https://12factor.net/disposability`; X Dev/prod parity `https://12factor.net/dev-prod-parity`; XI Logs `https://12factor.net/logs`.
2. **Docker Docs** — *Use multiple Compose files* `https://docs.docker.com/compose/how-tos/multiple-compose-files/`; *services: depends_on conditions* `https://docs.docker.com/reference/compose-file/services/#conditions`; *Compose profiles* `https://docs.docker.com/compose/how-tos/profiles/`; *Volumes* (semente de conteúdo/ownership) `https://docs.docker.com/engine/storage/volumes/`; *Multi-stage builds* `https://docs.docker.com/build/building/multi-stage/`; *Dockerfile best practices* `https://docs.docker.com/build/building/best-practices/`; *file watch* `https://docs.docker.com/compose/how-tos/file-watch/`.
3. **Hadolint** `https://hadolint.github.io/hadolint/` — prova mecânica das regras de Dockerfile.
4. **SQLite** — WAL `https://sqlite.org/wal.html`; VACUUM INTO `https://sqlite.org/lang_vacuum.html`; PRAGMAs `https://sqlite.org/pragma.html`; EXPLAIN QUERY PLAN `https://sqlite.org/lang_explain.html`.
5. **Google SRE Book**, cap. 6 *Monitoring Distributed Systems* `https://sre.google/sre-book/monitoring-distributed-systems/` — falha precisa virar sinal (disco/`SQLITE_FULL`, health, exit code).
6. **AWS Well-Architected — Operational Excellence** `https://docs.aws.amazon.com/wellarchitected/latest/operational-excellence-pillar/welcome.html` — infra como código e runbooks repetíveis (o compose é o IaC de partida).
7. **nginx-unprivileged** `https://hub.docker.com/r/nginxinc/nginx-unprivileged`; **Vite** (HMR/server options) `https://vite.dev/guide/features.html` e `https://vite.dev/config/server-options/`; **NestJS CLI** `https://docs.nestjs.com/cli/overview`; **concurrently** `https://www.npmjs.com/package/concurrently`.


---

# FIM DO DOCUMENTO CONSOLIDADO

Integração: Vision — sessão 0007, 29/09/2026. **Passada de correção do `review-tech` (Spidey, C1–C12) aplicada:** C1 (`atrasadosGlobais`, decisão de Lex 29/09), C2 (`LancamentoListaDTO` publicado em II §5.4), C3 (backups convergidos: antes de TODA migração, retenção 5, bind `./backups`), C4 (`/healthz/live|ready` em todo o corpo), C5 (árvore + `contracts/` na raiz), C6 (ADR-11), C7 (`TZ` no env), C10 (enum do 422 declarado fechado), C11 (efeito de UI na INC-7), C12 (INC-11), INC-10 fechada. Estado das incoerências: §0.2 — **RESOLVIDAS** INC-1, INC-2, INC-3, INC-4, INC-5, INC-6, INC-8, INC-9, INC-10, INC-11, INC-12 (C8, Lex 29/09), INC-13 (C9, Lex 29/09), INC-14; **PENDENTE** só INC-7 (seed × primeiro-acesso × boot — donos Strange/Thor/Lex) — *atualizado pós-conselho: **INC-7 RESOLVIDA** (Lex 29/09, `SPEC-PROD.md:135`; linha da INC-7 acima + III §2.4 aplicados por Strange) — **nenhuma incoerência pendente**.* Itens abertos de produto para o relatório: ~~R6 (fechamento mensal, Lex)~~ **R6 DECIDIDA em 29/09/2026 (sessão 0008) = opção B, só relatório — nenhum item aberto.**

---

**Revisão 1 (29/09/2026) — sessão 0008 — R6 decidida como B (opção só relatório; ADR-08 e menções de item aberto marcadas).** Evidência: `sessoes/0008-2026-09-29-decisoes-p0/decisoes-d1-d4.md`.
**Revisão 2 (29/09/2026) — sessão 0008 — INC-15 (composition root × R4; R4 ajustado + R7).** Evidência: `sessoes/0008-2026-09-29-decisoes-p0/decisoes-d1-d4.md`.
