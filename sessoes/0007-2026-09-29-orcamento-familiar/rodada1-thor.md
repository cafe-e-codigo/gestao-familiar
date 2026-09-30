# RODADA 1 — Thor (SRE/INFRA/OPS) — Sessão 0007 — Orçamento Familiar MVP

Escopo desta rodada (conforme pauta): Docker/compose dev + prod-like, dev fora do container permitido, ambiente localhost, scripts de dev, base para migração futura à cloud (12-factor).

> Nota de honestidade: o projeto ainda não existe — `$OUT` só contém `briefing.md`/`pauta.md` e não há scaffold novo em `/home/jose-avell/Projetos/OGrandeConselho/orcamento-familiar/`. Portanto **nenhum claim aqui cita `arquivo:linha`**: tudo é decisão de desenho a ser materializada na SPEC-TECH. Referência legada (`/home/jose-avell/Documentos/0001/orcamento-familiar-mvp`) é só leitura de domínio/UI, não de infra.

---

## 1. Posição

Docker é obrigatório e o compose precisa entregar **dois perfis**: `dev` (api+web com hot-reload fora do container via `pnpm dev`, db em container) e `prod-like` (imagens multi-stage, não-root, servidas de trás de um proxy único) — mesma config, mesmo contrato de portas, mesma source of truth de variáveis (`.env` git-ignorado + `.env.example` versionado), porque é isso que paga a migração futura à cloud sem dívida (12-factor X). O ponto técnico mais frágil do desenho é o **SQLite em container com API rodando no host**: SQLite não tem protocolo de rede (não é Postgres), então "db como serviço" não existe — ou o arquivo fica acessível aos dois lados por bind mount com regra dura de *writer único*, ou a API roda no container também; recomendo a segunda como default e a primeira apenas como modo explícito documentado. Por fim, nada de falha silenciosa: compose sem `healthcheck` + `depends_on: condition: service_healthy` + `docker compose up --wait` não sobe, e sem `/healthz` não há como provar que subiu.

## 2. Trade-offs

**A. Onde roda o dev (o coração do "dev fora do container permitido")**

| Opção | Prós | Contras |
|---|---|---|
| A1 — Tudo no host (`pnpm dev`), só db em container | HMR instantâneo, zero overhead de FS, menor custo de máquina | Estado e código em mundos diferentes; bind de arquivo SQLite host↔container é o modo clássico de corromper WAL; paridade dev/prod quebrada (12-factor X) |
| A2 — Tudo em container + bind mount + `compose watch` / Vite HMR | `docker compose up` é a única receita; idêntico em qualquer máquina; paridade total | HMR depende de sync de arquivos (latência em macOS/virtiofs); `node_modules` precisa virar volume nomeado senão vira ruído de sync; "esqueci de subir o container" deixa de existir — mas também some o "funciona na minha máquina" |
| **A3 (recomendada) — Híbrido explícito com 2 modos documentados** | Dev rápido (`pnpm dev` no host, db em container) e `--profile prod-like` para o teste realista; mesma `.env`, mesmas portas, mesmo `/healthz` nos dois | exige disciplina: regra de **writer único** no arquivo SQLite (nunca api-host e api-container ativos ao mesmo tempo) e um script que valida isso antes de subir |

**B. Persistência do SQLite**

- **B1 named volume** (`orcamento_data`): backup/restore via `docker compose exec`/`tar` reproduzível, dono de UID previsível, some com `down -v` de propósito. Contra: invisível no explorer, precisa de script de backup.
- **B2 bind mount (`./data`)**: arquivo visível e editável fora. Contra: permissão de host (uid 1000 vs uid de dentro da imagem), risco de exclusão acidental, e no dev híbrido é justamente o ponto de contenção writer-único.
- **Recomendação:** B1 como default + script `pnpm db:backup` / `pnpm db:restore`; B2 só documentado como exceção do modo híbrido.

**C. Topologia do acesso no localhost (e já pensando em cloud)**

- **C1 — `web` e `api` em portas separadas expostas** (5173/3000): simples no dev. Contra: CORS configurado em dois lugares, "duas URLs" que viram config divergente.
- **C2 (recomendada) — porta única**: prod-like com `nginx` servindo o build estático do Vue e fazendo proxy reverso de `/api` → `api:3000`; dev com o proxy do Vite (`/api` → Nest) fazendo o mesmo papel. Um hostname `http://localhost` só, sem CORS, e na cloud vira o reverse proxy do runtime (ALB/Ingress) sem tocar na aplicação — 12-factor VII (port binding) e IV (backing services tratados como recursos anexados).

**D. Mecanismo de hot-reload**

- **D1 — `nest start --watch` + `vite` no host**: já é o fluxo nativo do stack, sem mágica. Contra: nada garante que o container "prod-like" é o mesmo código — mitigação: `pnpm build` obrigatório antes de `--profile prod-like`.
- **D2 — tudo em container com `compose watch` (sync/rebuild)**: reprodutível. Contra: mais uma camada para o dev entender, sync de `node_modules` é armadilha.
- **Recomendação:** D1 no dia a dia; D2 disponível mas não obrigatório (é o caminho se um dia o time for remoto/containerizado).

**E. Configuração**

- **E1 (recomendada)** `.env` raiz (git-ignorado) + `.env.example` versionado, consumido igual por `pnpm dev` e por `compose` (`env_file:`) — 12-factor III, zero segredo em imagem ou em YAML versionado.
- **E2** valores inline em `compose.yml`: rápido, mas quebra quando o dev roda fora do container (duas fontes de verdade = dívida de migração).

## 3. Duvidas aos pares (apenas listadas — sem `maestri ask` nesta rodada)

- **Vision**: quem é dono do `Dockerfile`/`compose.yml` na SPEC-TECH — SRE ou Backend? E o contrato do `/healthz` (liveness vs readiness, formato) é definido por você ou por mim?
- **Stark**: a API Nest aceita como pré-requisito (a) `PORT`/`HOST` só via env, (b) graceful shutdown em `SIGTERM` (12-factor IX — disposability), (c) endpoint `/healthz` que toca o banco? Sem (c) meu `service_healthy` vira mentira.
- **Strange**: migração roda como passo de init do container (`docker-entrypoint` ou `command:`) ou como script `pnpm db:migrate` invocado pelo orquestrador? E o SQLite sobe com **WAL + `busy_timeout`** desde a primeira linha, certo? Backup `VACUUM INTO` entra no escopo da spec ou fica como runbook meu?
- **Spidey**: o Vite em dev serve como proxy de `/api` (uma origem só no localhost) — o front aceita **não** hardcodar baseURL e assumir que `API_URL` só existe em build prod-like?
- **Lex**: "login local single-user" em localhost exige TLS já no MVP (cookie de sessão `Secure`)? Se sim, entra `mkselfsigned`/Caddy no compose; se não, registro explícito de risco aceito.
- **Vision + Strange**: SQLite trocável por PostgreSQL sem tocar o domínio — a troca é *swap de adaptador + connection string*, ou a spec exige que já exista um `DATABASE_URL` genérico no dia 1? (afeta o formato do `.env.example`).

## 4. Fontes de mercado

1. **The Twelve-Factor App** — III Config (`https://12factor.net/config`), IV Backing services (`https://12factor.net/backing-services`), V Build, release, run (`https://12factor.net/build-release-run`), VII Port binding (`https://12factor.net/port-binding`), IX Disposability (`https://12factor.net/disposability`), X Dev/prod parity (`https://12factor.net/dev-prod-parity`).
2. **Docker Docs — Compose profiles**: `https://docs.docker.com/compose/how-tos/profiles/` (base do par `dev` / `prod-like`).
3. **Docker Docs — Use watch**: `https://docs.docker.com/compose/how-tos/file-watch/` (sync de código em container, alternativa D2).
4. **Docker Docs — Compose `depends_on` com `condition: service_healthy`**: `https://docs.docker.com/reference/compose-file/services/#conditions` (ordem de subida determinística).
5. **Docker Docs — Dockerfile best practices / multi-stage builds**: `https://docs.docker.com/build/building/best-practices/` e `https://docs.docker.com/build/building/multi-stage/` (imagem de runtime enxuta, não-root, sem toolchain).
6. **Hadolint** (linter de Dockerfile): `https://hadolint.github.io/hadolint/` — prova mecânica de conformidade das regras do item 5.
7. **SQLite — Write-Ahead Logging**: `https://sqlite.org/wal.html` — leitura obrigatória para o modo concorrência/host↔container (e limitação: WAL não atravessa sistema de arquivos de rede/VM com segurança).
8. **Google SRE Book — cap. 6, "Monitoring Distributed Systems"** (four golden signals + no alerta sem ação humana): `https://sre.google/sre-book/monitoring-distributed-systems/` — base de "a falha vira alerta em vez de silêncio", mesmo que o MVP só tenha `/healthz`.
9. **AWS Well-Architected — Operational Excellence pillar**: `https://docs.aws.amazon.com/wellarchitected/latest/operational-excellence-pillar/welcome.html` (infra como código, runbooks repetíveis — o compose é o IaC de partida).
10. **NestJS CLI** (scaffold + `nest start --watch`): `https://docs.nestjs.com/cli/overview` — é o binário por trás do modo dev da API.
11. **Vite — Hot Module Replacement**: `https://vite.dev/guide/features.html#hot-module-replacement` — é o HMR do `web`.

## 5. Divergências com o contexto herdado

1. **"Dev fora do container permitido" lido como permissão livre é dívida.** O briefing (diretriz 3 + pauta "dev fora do container permitido") não estabelece quem escreve no SQLite quando a API roda no host e o db em container. Sem a regra de *writer único* isso não é incomodidade: é corrupção de arquivo. Contesto a leitura passiva — quero isso escrito como restrição na SPEC-TECH, não como costume.
2. **"Testes/CI fora da spec" não pode virar "sem prova mecânica".** O briefing corta CI (correto, decisão do usuário), mas isso não me tira o direito de exigir `docker compose up --wait` + `/healthz` como critério de "ambiente ok" dentro da spec. Sem isso, o aceite de infra é subjetivo.
3. **"SQLite inicialmente" sem falar em backup/volume subestima o risco.** Briefing linha 24 trata só da troca de banco; não diz nada sobre persistência, UID, nem backup. Para um MVP de finanças familiares, `down -v` perdendo o histórico é falha operacional de primeira linha — precisa de item na spec.
4. **"Cloud futura" é condicional, não opcional.** A diretriz 3 ("sem criar dívida") é mais forte do que o resumo sugere: significa que nenhuma decisão de localhost pode ser *hardcodada* (host `localhost` dentro de código, porta fixa, path absoluto, CORS por IP). Se a SPEC-TECH aceitar um único `localhost:3000` no front, a divergência já nasceu.
5. **Topologia do conselho não resolve meu gargalo real.** Malha total (briefing linha 33) organiza debate, mas as decisões que me travam são binárias (perfil do compose, caminho do volume, `/healthz`) e dependem de Stark/Strange/Vision **em simultâneo** — duvido que a "Sala de Confronto" gere esses três contratos antes da Rodada 2.

## 6. Novidade (o que o resumo não cobre)

1. **SQLite não tem porta.** Todo desenho de compose que se aprende na internet assume `postgres:16` em `depends_on`. Aqui não dá: ou o arquivo é compartilhado por bind mount (writer único) ou a API mora no container. Isso é a decisão nº 1 de infra deste projeto e não aparece em nenhum dos dois briefings.
2. **Dois perfis = a entrega de fato.** `docker compose --profile dev up` (api+web fora, db dentro, HMR) e `docker compose --profile prod-like up --build` (nginx + api multi-stage + db em volume) — mesma `.env`, mesmo `compose.yml`. O "perfil prod-like" não existe hoje em nenhum documento; é a única forma de testar a camada de build/imagens **antes** de existir cloud.
3. **Ordem de subida determinística** (`healthcheck` → `service_healthy` → `up --wait`): sem isso, "a API subiu antes do db" vira corrida perdida aleatória e o erro aparece como 500 silencioso para o usuário — exatamente o tipo de falha que meu assento detesta.
4. **Raiz não-root, `.dockerignore` e multi-stage não são frescura**: são o que impede que o build local e o build de cloud tenham comportamentos diferentes (e o hadolint dá a prova mecânica barata, mesmo sem CI na spec).
5. **Scripts de dev canônicos** (propostos para a SPEC-TECH): `pnpm dev` (api+web no host), `pnpm dev:db`, `pnpm db:migrate`, `pnpm db:backup`, `up:dev`, `up:prod` (`--profile prod-like --build --wait`), `down`, `destroy` (remove volumes — só com flag explícita), `logs`, `health` (curl `/healthz`). Ninguém digita `docker compose run ...` decorado.
6. **Logs em stdout** (12-factor XI): NestJS e Vite já falam stdout; o compose é quem coleta (`docker compose logs -f`). Nenhum arquivo de log dentro do container — senão a futura cloud (que lê stdout) diverge do localhost.
7. **Observabilidade mínima já no MVP**: mesmo sem APM, `/healthz` + logs estruturados + `restart: unless-stopped` + política de `max-size` de log driver. Falha que ninguém vê é falha que ninguém conserta.
