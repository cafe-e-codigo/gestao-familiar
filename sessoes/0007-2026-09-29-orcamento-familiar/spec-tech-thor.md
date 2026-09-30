> **DRAFT superado** — versão canônica: `specs/SPEC-TECH.md` (integração + correções). Arquivo de processo da sessão 0007; não seguir para construção.

# SPEC-TECH — SEÇÃO DE INFRAESTRUTURA, AMBIENTE E OPERAÇÃO (Thor)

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
4. **ADR-003 — Troca de SGBD = adaptador + driver + DDL das migrações** (registro pelo Vision; conteúdo meu, correção aceita do ataque D4 de Strange):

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
| `USER_ID` / `GROUP_ID` | `1000` | build args do Dockerfile | alinham container e host (§4.2) |
| `COOKIE_SECURE` | `false` | Nest (Lex, T5) | `true` na cloud; **nunca hardcoded** |
| `API_PROXY_TARGET` | `http://127.0.0.1:3000` | só `vite.config.ts` | dev-only; modo 2 = `http://api:3000` |
| `VITE_API_BASE` | *(vazio)* | front | default `''`; só exceção de CDN define valor |
| `SEED_SENHA` | *(vazio)* | só `pnpm db:seed` (modo 3) | senha do seed por argumento ou env; **vazia/ausente ⇒ aborta (exit ≠ 0)**; proibido default hardcoded no script e valor real no `.env.example` (Lex, SPEC-PROD.md:135) |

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
| `pnpm db:drill` | INSERT real + `-wal` + rollback pela imagem final | gate do veredito D2 |
| `pnpm db:seed` | **modo 3 apenas**: invoca o **MESMO caso de uso de primeiro-acesso** — transação única (usuário + categorias padrão), ao final `GET /auth/status` = `configurado=true` (é nessa transação que `GET /categorias` passa a devolver a lista); senha obrigatória por arg/env `SEED_SENHA`, **vazia/ausente ⇒ aborta**; **não cria conta** (1ª conta é ato do usuário no `/contas`) | reuso do caso de uso: Strange/Stark; script/env: Thor; regras: Lex (SPEC-PROD.md:135, INC-7) |
| `pnpm db:seed:bulk` | **só** volume de lançamentos (~10k linhas) p/ `db:explain`; **nunca cria usuário** (FK `usuario_id NOT NULL` — exige banco já `configurado=true`) | domínio do Strange; script: Thor |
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
| named volume `orcamento_data` | disco persistente único (EBS/PV) | **SQLite é single-node**: escala horizontal exige Postgres — aberto pelo ADR-003 (costura por dialeto), não por reescrita |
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
| **D4 — ACEITO correção (b), RECUSADO (a)** | mim sobre Strange | **ADR-003** (§5.4); costura por dialeto no runner; `migrations/postgres/` adiada para houver Postgres real |

---

## 12. Fontes de mercado

1. **The Twelve-Factor App** — III Config `https://12factor.net/config`; IV Backing services `https://12factor.net/backing-services`; V Build, release, run `https://12factor.net/build-release-run`; VII Port binding `https://12factor.net/port-binding`; IX Disposability `https://12factor.net/disposability`; X Dev/prod parity `https://12factor.net/dev-prod-parity`; XI Logs `https://12factor.net/logs`.
2. **Docker Docs** — *Use multiple Compose files* `https://docs.docker.com/compose/how-tos/multiple-compose-files/`; *services: depends_on conditions* `https://docs.docker.com/reference/compose-file/services/#conditions`; *Compose profiles* `https://docs.docker.com/compose/how-tos/profiles/`; *Volumes* (semente de conteúdo/ownership) `https://docs.docker.com/engine/storage/volumes/`; *Multi-stage builds* `https://docs.docker.com/build/building/multi-stage/`; *Dockerfile best practices* `https://docs.docker.com/build/building/best-practices/`; *file watch* `https://docs.docker.com/compose/how-tos/file-watch/`.
3. **Hadolint** `https://hadolint.github.io/hadolint/` — prova mecânica das regras de Dockerfile.
4. **SQLite** — WAL `https://sqlite.org/wal.html`; VACUUM INTO `https://sqlite.org/lang_vacuum.html`; PRAGMAs `https://sqlite.org/pragma.html`; EXPLAIN QUERY PLAN `https://sqlite.org/lang_explain.html`.
5. **Google SRE Book**, cap. 6 *Monitoring Distributed Systems* `https://sre.google/sre-book/monitoring-distributed-systems/` — falha precisa virar sinal (disco/`SQLITE_FULL`, health, exit code).
6. **AWS Well-Architected — Operational Excellence** `https://docs.aws.amazon.com/wellarchitected/latest/operational-excellence-pillar/welcome.html` — infra como código e runbooks repetíveis (o compose é o IaC de partida).
7. **nginx-unprivileged** `https://hub.docker.com/r/nginxinc/nginx-unprivileged`; **Vite** (HMR/server options) `https://vite.dev/guide/features.html` e `https://vite.dev/config/server-options/`; **NestJS CLI** `https://docs.nestjs.com/cli/overview`; **concurrently** `https://www.npmjs.com/package/concurrently`.
