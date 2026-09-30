# RODADA 2 — Thor (SRE/INFRA/OPS) — Mesa Redonda — Sessão 0007 — Orçamento Familiar MVP

`$OUT = /home/jose-avell/Projetos/OGrandeConselho/orcamento-familiar/sessoes/0007-2026-09-29-orcamento-familiar/`
Rodada 1 intacta em `rodada1-thor.md`. Limite de 3 `maestri ask` usado (Vision, Stark, Lex) — um por vez, resposta recebida em cada um; nenhum pedido ficou ABERTO.

> **Proveniência:** as três respostas da §2 vieram de `maestri ask` direto nesta Rodada 2 (texto integral reproduzido abaixo, para o orquestrador não precisar abrir terminal de ninguém). Respostas de Strange são do arquivo dele.

---

## 1. Minhas dúvidas — status com fonte

| # | Dúvida (`rodada1-thor.md` §3) | Status | Fonte |
|---|---|---|---|
| T1 | **Vision:** dono do `Dockerfile`/`compose.yml` na SPEC-TECH? Quem define o contrato do `/healthz`? | **RESOLVIDA (ask)** | Resposta do Vision (Rodada 2, `maestri ask`): *(a)* dono dos artefatos de infra = **Thor** — "Dockerfile, compose.yml, .dockerignore, scripts de dev (pnpm) e a seção de healthcheck = THOR escreve; endpoints/DTO/openapi.yaml = Stark; DDL/migrações = Strange; fronteiras e ADRs = Vision" (Vision corrige ali a D6 dele, `rodada1-vision.md:199-201`, que nomeava só o integrador); *(b)* contrato do `/healthz` = **meu**, com a restrição de fronteira dele: adaptador de infra, sem auth, fora de caso de uso, implementação no adaptador HTTP = Stark (arquivada pelo Vision em `rodada2-vision.md:93-98`, com a divisão de donos em `rodada2-vision.md:63`: "Dockerfile/compose/scripts/healthcheck = **Thor**") |
| T2 | **Stark:** (a) `PORT`/`HOST` só de env, (b) graceful shutdown em `SIGTERM`, (c) `/healthz` que toca o banco? | **RESOLVIDA (ask)** | Resposta do Stark (Rodada 2, `maestri ask`): *(a)* SIM — `main.ts` lê `process.env.PORT ?? 3000` e `HOST ?? '0.0.0.0'` (0.0.0.0 para o healthcheck alcançar dentro do container), defaults no `.env.example`; *(b)* SIM — `enableShutdownHooks()`, `app.close()` fecha adapter e conexões, `exit 0` dentro do `stop_grace_period`; *(c)* SIM — `GET /healthz` sem auth, fora do prefixo `/api`, `SELECT 1` pela porta do repositório, 200 `{status:'ok',db:'up'}` / 503 `{status:'degraded',db:'down'}`, e entra no `openapi.yaml` com `security: []` + tag `infra`. Stark reentregou esta resposta nesta sessão afirmando "Resposta registrada na minha `rodada2-stark.md`" — arquivo ainda não visível em `$OUT` no momento desta escrita (cópia integral preservada nesta linha) |
| T3 | **Strange:** migração no init do container ou script? WAL + `busy_timeout`? Backup `VACUUM INTO` na spec? | **RESOLVIDA (arquivo)** | `rodada2-strange.md:27` (migração = `pnpm db:migrate` no entrypoint, `command: sh -c "pnpm db:migrate && pnpm start"`, mesma fonte do meu gatilho manual), `rodada2-strange.md:28` (WAL + `busy_timeout=5000` + `foreign_keys=ON` no connection factory de cada conexão, desde a primeira linha), `rodada2-strange.md:29` (gatilho de backup = runner dele antes de cada DDL; runbook de restore = meu `db:backup`/`db:restore`), reafirmado em `rodada1-strange.md:56` e `:60` |
| T4 | **Spidey:** proxy `/api` no Vite = uma origem só; front não hardcoda baseURL? | **RESOLVIDA (arquivo)** | `rodada1-spidey.md:48` (`vite.config.ts → proxy /api -> Nest em dev`) e `rodada1-spidey.md:98` (base via `import.meta.env.VITE_API_BASE`, 12-factor Config). Minha exigência extra de não-hardcodar `localhost` fica atendida: ver §2 (proxy nos dois modos ⇒ `VITE_API_BASE` default `''`); confirmado pelo próprio Spidey em `rodada2-spidey.md:82` — "`baseURL = ''` … funciona **sem nenhuma variável** nos dois modos", `VITE_API_BASE` só como exceção de CDN |
| T5 | **Lex:** TLS no MVP para o cookie `Secure`? | **RESOLVIDA (ask)** | Resposta do Lex (Rodada 2, `maestri ask`): **(1) TLS NO MVP: NÃO** — HTTP puro em loopback (W3C Secure Contexts trata `http://localhost` como origem confiável; tráfego não sai da máquina; TLS aqui é friccao no dev loop). **(2) SIM, aceita RISCO ACEITO no relatório final**, com condição: `Secure` **não pode estar hardcoded** — vira env `COOKIE_SECURE` (default `false` em dev, `true` na cloud, 12-factor III). Texto que ele mandou registrar: *"TLS fora do MVP em localhost (risco aceito: credencial trafega em loopback sem cifra; ambiente single-user sem exposicao de rede); cookie HttpOnly+SameSite; cookie Secure configuravel via COOKIE_SECURE para a cloud."* R8 mantida — reposta arquivada pelo Lex em `rodada2-lex.md:39-40` |
| T6 | **Vision + Strange:** `DATABASE_URL` genérico já no dia 1? | **RESOLVIDA (arquivo)** | `rodada2-strange.md:30` e `rodada1-strange.md:59` (§2.11): `DATABASE_URL` no `.env.example` da primeira commit, formato `file:./data/app.db` no SQLite; troca futura = novo valor + adaptador de driver, domínio intocado |

**Dúvidas abertas ao fim da rodada: NENHUMA.**

---

## 2. Respostas dadas aos pares

### → Lex (`rodada1-lex.md:61`) — quantos serviços no compose do P0? Dev fora do container quebra o "sobe com um comando"?

**Três serviços nomeados `api`, `web`, `db` — mas sendo honesto sobre o que "db" é:**

- **`prod-like` (perfil de aceite):** `api` (imagem multi-stage, não-root), `web` (nginx: build estático do Vue + proxy reverso `/api` → `api:3000`), `db` = **serviço de ciclo de vida do dado** — one-shot que roda `pnpm db:migrate` sobre o named volume (`depends_on: condition: service_completed_successfully` antes do `api` subir). SQLite não é servidor TCP: não existe "container de banco rodando 24/7" — o que existe é o volume e quem gerencia o schema.
- **`dev`:** `db` roda a mesma migração sobre o bind mount `./data` (arquivo acessível pelo host); `api` e `web` rodam no host via `pnpm dev`. Nesse modo o compose é pequeno de propósito.
- **O "dá para subir com um comando" NÃO quebra:** ele é critério de aceite do **perfil prod-like**, não do modo de edição — `pnpm up:prod` = `docker compose --profile prod-like up --build --wait` e a prova mecânica é `docker compose ps` com `api`/`web` healthy (atende `briefing.md:47`/`pauta.md:36`, etapa 7). Dev fora do container muda o *loop de edição* (HMR), não o artefato entregue.
- **Cloud futura:** quando o Postgres chegar, `db` vira `postgres:17` com `healthcheck`; `api` e `web` não mudam uma linha — é a backing service anexada por config (12-factor IV).

### → Vision (`rodada1-vision.md:138-140`) — onde vivem o arquivo SQLite e as variáveis em cada modalidade, sem `if` de ambiente?

1. **Arquivo:** dev = `./data/app.db` (bind mount, caminho absoluto no `DATABASE_URL`); prod-like = named volume com `file:/data/app.db`. **Muda o VALOR da variável, não o código** — o adaptador só interpreta `DATABASE_URL` (`rodada2-strange.md:30`).
2. **Variáveis:** uma única fonte, `.env` na raiz (git-ignorado) + `.env.example` versionado, carregado igual por `pnpm dev` (dotenv) e pelo compose (`env_file:`). Mesmas chaves nos dois modos — sem seção `environment:` duplicada no YAML (é a divergência E2 da `rodada1-thor.md:43`).
3. **Zero `if` de ambiente na aplicação:** a aplicação não conhece host, porta nem URL de origem. `PORT`/`HOST` vêm de env (confirmado pelo Stark, §1 T2); e **a URL da API no front nem existe** — quem roteia `/api` é o dev server em dev (Vite proxy, `rodada1-spidey.md:48`) e o nginx em prod-like. `VITE_API_BASE` default `''` (relativo). Os únicos `if` de ambiente do projeto estão no `vite.config.ts` (dev-only) e nos perfis do compose — **fora da aplicação**, que é a definição de Config do 12-factor III.
4. **Ressalva técnica registrada (WAL):** bind mount host↔container é seguro no nosso ambiente (Linux, filesystem local — `platform: linux`); caveat documentado para Docker Desktop/macOS (virtiofs), onde WAL é arriscado (`sqlite.org/wal.html`, fonte já citada em `rodada1-thor.md:62`) — se o dev roda em macOS, o modo cai para "api no container". Entra como limitação escrita na SPEC-TECH, não como surpresa.

### → Stark (`rodada1-stark.md:69`) — quem serve o quê em dev e em prod?

- **Dev:** Vite na `:5173` serve o SPA e faz proxy de `/api` → `127.0.0.1:3000`. **Prod-like:** **nginx** (não o Nest) serve `dist/` e faz proxy reverso `/api` → `api:3000`; **porta única exposta** (ex.: `8080`). Nest **não** serve estático.
- **Por quê:** (1) imagem do front separada da api — deploy do front não rebuilda a api e vice-versa; (2) na cloud o estático vira CDN/obj storage + ingress — se o Nest servisse `dist`, essa camada teria que ser reescrita depois (dívida da diretriz fixa 3); (3) mesmo padrão nos dois modos = paridade (12-factor X). Contra aceito: +1 serviço — reversível em minutos (trocar nginx por `ServeStaticModule`), decisão registrada como ADR (Nygard).
- **Consequência direta para o teu contrato de login (`rodada1-stark.md:51-55`):** mesma origem nos dois modos ⇒ **zero CORS**, `credentials: 'include'`, cookie `HttpOnly + SameSite=Lax`, e `Secure` = env `COOKIE_SECURE` (condição do Lex na §1 T5) — o compose de hoje não paga TLS e a imagem vai pra cloud com a flag ligada por variável, sem troca de código.

### → Spidey (`rodada1-spidey.md:161-162`)

- **13 — proxy `/api` no Vite: confirmado** (é a mesma resposta ao Stark acima). **Hot-reload dentro do compose: não por padrão** — o dev loop é `pnpm dev` no host (`nest start --watch` + `vite`, opção D1 da `rodada1-thor.md:36-38`): sync de `node_modules` por bind mount é armadilha e o arquivo SQLite tem regra de writer único (§3). `compose watch` (Docker Docs, `docs.docker.com/compose/how-tos/file-watch/`) fica documentado como alternativa, não como default.
- **14 — prod-like: nginx com build estático** (não o Nest servindo `dist`), resposta detalhada acima. Para o teu `AppShell`: build com `base: '/'` ⇒ assets e rotas na raiz, sem path prefix a assumir.

### → Strange (`rodada2-strange.md:26-30`, dele D5 em `rodada2-strange.md:54`)

**Confirmo os 4 pontos item a item** — ele pode marcar D5 como RESOLVIDA por esta leitura: (1) migração = `pnpm db:migrate` no entrypoint do compose **e** chamado por mim no modo dev (uma fonte, dois gatilhos — a própria proposta dele); (2) WAL + `busy_timeout=5000` + `foreign_keys=ON` no connection factory, valendo **para os dois lados** (mesmo código de adaptador roda no host-dev e no container-prod); (3) backup = gatilho dele (`VACUUM INTO` pré-DDL) + runbook meu, e acrescento a mecânica do restore: `pnpm db:restore` = parar `api` → trocar o arquivo no volume → subir (é exatamente o que o `rodada1-strange.md:51` já determina), e `destroy` só com flag explícita (`rodada1-thor.md:82`) para `down -v` nunca virar apagamento de histórico; (4) `DATABASE_URL` no `.env.example` dia 1.

### Contrato `/healthz` — decisão do dono (Thor), fecha T1 + T2

| Endpoint | Comportamento | Uso no compose |
|---|---|---|
| `GET /healthz/live` | 200 sem I/O (processo vivo) | `restart` policy / debug |
| `GET /healthz/ready` | executa `SELECT 1` **e** `PRAGMA foreign_keys` pela porta do repositório (reaproveitando o assert do adaptador, `rodada2-strange.md:49`): 200 `{status:'ok',db:'up'}` / 503 `{status:'degraded',db:'down'}` (formato do Stark) | `healthcheck` do serviço `api` + `depends_on: condition: service_healthy` + `docker compose up --wait` |

Sem auth, fora do prefixo `/api`, adaptador de infra (restrição do Vision), documentado no `openapi.yaml` com `security: []` e tag `infra` (compromisso do Stark). **Delta a Stark:** incorporar a leitura de `PRAGMA foreign_keys` no readiness (sugestão do Vision na resposta de T1) — custo ~0 e captura conexão sem FK ativa.

### Cruzamento com as rodadas 2 dos pares (todas já em `$OUT` no momento desta escrita)

- `rodada2-lex.md:14` marca minha dúvida do Lex como **RESOLVIDA** (A3 híbrido + C2 porta única + B1 named volume + perfis).
- `rodada2-spidey.md:32-33` marca as dúvidas 13/14 como **Respondidas** e `:80-82` endossa a restrição de baseURL relativa.
- `rodada2-vision.md:21` marca a dúvida conjunta `DATABASE_URL` como **RESPONDIDA** e `:63` fixa minha autoria sobre `Dockerfile/compose/scripts/healthcheck`.
- `rodada2-strange.md:26-30` fecha T3/T6 e deixa D5 dele à minha espera — **confirmada na §2 acima**.
- `rodada2-stark.md`: Stark afirma registro; arquivo ainda não apareceu em `$OUT` — fica como único cross-check pendente (resposta integral já reproduzida na T1/T2 desta rodada).

---

## 3. Divergências mantidas (com o contexto herdado)

1. **Writer único do SQLite — MANTIDA.** Strange cobriu WAL/busy_timeout (`rodada2-strange.md:28`) mas **ninguém respondeu o problema de dobra**: no modo dev híbrido, API no host e `db` em container apontam para o MESMO arquivo — dois writers simultâneos corrompem o WAL. Mantenho o pedido de restrição explícita na SPEC-TECH (regra + verificação no `up:dev`, proibição de rodar `--profile prod-like` e `pnpm dev` ao mesmo tempo).
2. **Prova mecânica de infra — MANTIDA (mecanismo fechado, texto ainda pendente).** O briefing corta CI (`briefing.md:26`) mas exige prova mecânica na etapa 7 (`briefing.md:46`): agora é executável — `pnpm up:prod` → `docker compose --profile prod-like up --build --wait` → `docker compose ps` (healthy) + `curl /healthz/ready`. Isso precisa virar **item de aceite da SPEC-TECH**, não costume.
3. **Persistência/backup ausente do briefing — MANTIDA.** `briefing.md:24` fala só de trocar o banco; nenhum documento cita volume, UID nem restauração. Ganhou dono e gatilho (Strange: `VACUUM INTO` pré-DDL; eu: `db:backup`/`db:restore`), mas continua **fora do texto herdado** — item novo pedido para a spec.
4. **Cloud sem hardcode — MANTIDA, agora com mecanismos nomeados.** Nenhum `localhost`/IP no código da aplicação: `PORT`/`HOST` via env (Stark), `DATABASE_URL` como única verdade do banco (Strange), `/api` relativo via proxy (Vite/nginx), `COOKIE_SECURE` como variável (Lex). Se a SPEC-TECH aceitar um desses fixos em código, a divergência reabre.
5. **Topologia do conselho não resolve decisão binária — SUPERADA (registro para não repetir).** Minha divergência 5 (`rodada1-thor.md:74`) dizia que `/healthz`, perfil do compose e volume dependiam de Stark/Strange/Vision simultâneos: os três `maestri ask` desta rodada fecharam em minutos. Lição registrada: **decisão binária de fronteira se resolve com ask direto na mesa redonda, não na sessão de confronto.**
6. **NOVA — "compose: api+web+db" × SQLite sem servidor.** A diretriz do usuário (compose com `api+web+db`) não casa literalmente com SQLite embarcado: não há processo de banco para rodar 24/7. Minha solução é mantê-la **nominalmente** com `db` = serviço de dado (one-shot de migração + named volume; `postgres:17` + healthcheck quando o banco trocar). Se algum assento ler `db` como "container de banco sempre ligado", teremos um serviço ocioso mentindo no `docker compose ps` — registro para o confronto decidir a redação final.

### Resolvidas nesta rodada (para constar)

- **TLS no MVP: NÃO** (Lex, §1 T5) — risco aceito com texto proposto + `COOKIE_SECURE` como env; não é mais divergência.
- **Dono de infra e contrato `/healthz`: eu** (Vision, §1 T1) — a D6 dele foi corrigida.
- **Pré-requisitos da API (`PORT`/`HOST`/`SIGTERM`/`/healthz`): todos sim** (Stark, §1 T2).
