# RODADA 3 — Sessão de Confronto — Thor (SRE) → Strange (Dados) — Sessão 0007

`$OUT = /home/jose-avell/Projetos/OGrandeConselho/orcamento-familiar/sessoes/0007-2026-09-29-orcamento-familiar/`
Alvo: Strange. Leituras: `rodada1-strange.md`, `rodada2-strange.md`, minhas `rodada1-thor.md`/`rodada2-thor.md`.
Forma do ataque (regra 2 da Sala): fraqueza + fonte + corte/alternativa.

---

## 1. ATAQUES (Thor → Strange)

### A1 — `VACUUM INTO` automático antes de CADA migração, sem retenção e com o snapshot dentro do repo: backup vira risco de indisponibilidade

**Claim de Strange:** "backup `VACUUM INTO` antes de cada passo" (`rodada1-strange.md:5`), ciclo "(1) `VACUUM INTO migrations/backups/<db>-NNNN.db` antes de aplicar" (`rodada1-strange.md:50`), reafirmado como "gatilho no runner — automático antes de cada migração" (`rodada2-strange.md:29`).

**Evidência/Fonte:**
1. **Snapshot é cópia integral, sem teto de retenção.** "The new database will contain the same logical content as the original database, **fully vacuumed**" — `sqlite.org/lang_vacuum.html`. N migrações = N cópias do banco inteiro. Busca por retenção/prune/rotina de limpeza em `rodada1-strange.md` e `rodada2-strange.md`: **zero ocorrências** — o ciclo do `:50` não tem passo de limpeza.
2. **Retry de migração morre antes do SQL.** "The file named by the INTO clause **must not previously exist**, or else it must be an empty file, or the VACUUM INTO command will fail with an error" — mesma fonte. Ele aplica migração em transação e prevê rollback (`rodada1-strange.md:50-51`); se `NNNN.sql` falha no meio e o runner re-executa, o passo (1) encontra `migrations/backups/<db>-NNNN.db` já criado e **aborta por causa do backup, não da migração** — o rollback fica refém do artefato de rollback.
3. **Disco cheio = falha silenciosa em escala.** "as much as twice the size of the original database file is required in free disk space" (`sqlite.org/lang_vacuum.html`); em SQLite, disco lotado vira `SQLITE_FULL` e a app inteira para de gravar — usuário vê 500, ninguém é acordado (Google SRE Book, cap. 6 *Monitoring Distributed Systems*, `sre.google/sre-book/monitoring-distributed-systems/`; minha §6-7 da `rodada1-thor.md`).
4. **`migrations/backups/` está dentro do repo** (`rodada1-strange.md:50`): (a) dado financeiro pessoal versionável no git; (b) se o runner roda dentro do container, o snapshot vive no FS efêmero e some no próximo `--build` — exatamente quando se precisa dele; (c) se roda no host, é mais um writer sobre o bind mount que regei na §3-1 do meu `rodada2-thor.md`.

**Corte/alternativa (proposto):**
1. Snapshot automático **apenas em migração classificada como destrutiva** (flag no cabeçalho do `NNNN.sql`); aditiva se apoia no `NNNN_down.sql` que ele mesmo já exige (`rodada1-strange.md:51`).
2. **Retenção no runner:** últimos 3 snapshots + prune com log — custo ~10 linhas.
3. Diretório de backup = **named volume separado** (`orcamento_backups`), path por env `BACKUP_DIR`, fora do repo e do build context (`.dockerignore` é meu, `rodada2-vision.md:63`).
4. Nome com **timestamp** — resolve o "must not previously exist" e ainda dá ordem cronológica.
5. `pnpm db:backup` (já na minha lista de scripts, `rodada1-thor.md:82`) cobre o snapshot sob demanda; runbook de restore permanece meu.

### A2 — Migração no `command:` do serviço `api`, a cada boot: falha de release vira crash-loop calado

**Claim de Strange:** "invocado pelo entrypoint do container antes de subir a app (`command: sh -c \"pnpm db:migrate && pnpm start\"`)" (`rodada1-strange.md:60`), repetido em `rodada2-strange.md:27`.

**Evidência/Fonte:**
1. **`command:` roda a CADA start** do container, não uma vez por release. Combinado com `restart: unless-stopped` (`rodada1-thor.md:84`), qualquer falha do runner (checksum divergente, snapshot bloqueando — A1) deixa `api` em **crash-loop infinito**: página morta para o usuário, causa só em `docker compose logs`. Pergunta-assinatura do meu assento: *como a falha vira alerta em vez de silêncio?* — esse desenho transforma erro de release em loop calado.
2. **Mistura release e run de novo** — a própria fonte dele: 12-factor V *Build, release, run* (`12factor.net/build-release-run`, citado em `rodada1-strange.md:88`) manda release ser passo distinto do processo de run; e 12-factor IX *Disposability* (`12factor.net/disposability`) pede processo que sobe e morre rápido e é substituível — não um processo de run que muta schema em cada boot.
3. **Ordem de subida vira inferência, não estado.** O orquestrador só "sabe" que a migração passou porque o container não reiniciou — não há sinal explícito para `docker compose up --wait` consumir. Docker Docs, Compose `depends_on` conditions: `condition: service_completed_successfully` existe justamente para passo one-shot (`docs.docker.com/reference/compose-file/services/#conditions`).

**Alternativa (proposto):** migração roda no **serviço `db` one-shot** (mesmo binário `pnpm db:migrate` — ele mesmo chamou isso de "uma fonte, dois gatilhos", `rodada1-strange.md:60`), com `api: depends_on: db: condition: service_completed_successfully` e `web: depends_on: api: condition: service_healthy`. Consequência: se a migração quebra, `pnpm up:prod` (`docker compose --profile prod-like up --build --wait`) **sai com exit ≠ 0** e aponta o serviço culpado — a prova mecânica da etapa 7 do briefing (`briefing.md:46`) continua obrigatória e passa a ser honesta. No dev híbrido, `pnpm dev` chama o mesmo script antes de subir a API.

### A3 — `EXPLAIN QUERY PLAN` anexado à spec é prova de um instante: sem re-execução, vira decoração cara

**Claim de Strange:** "Comprovado por `EXPLAIN QUERY PLAN` … na spec — não por feeling" (`rodada1-strange.md:41`); "cada índice proposto entra com seu `EXPLAIN QUERY PLAN` anexado" (`rodada1-strange.md:103`).

**Evidência/Fonte:**
1. **Plano depende de volume e estatísticas** — EXPLAIN capturado com seed de poucas linhas não prova o plano do banco do usuário com 50k lançamentos; e a query da R4 mudou **nesta mesma sessão** (base comprometido, `rodada2-strange.md:48`) — artefato estático já demonstrou ficar velho em 2 horas.
2. **Sem CI (`briefing.md:26`), ninguém re-executa** quando schema/query muda → "prova" envelhece em silêncio. É o mesmo desenho que o conselho já reprovou: Vision, "mecanismo sem teste/controle é afirmação" (`rodada1-vision.md:185-189`), e Lex endossando exigir artefato verificável (`rodada2-lex.md:45`).
3. **Versão do SQLite diverge entre dev e imagem** — `better-sqlite3` compilado na máquina do host × versão embutida na imagem do container podem escolher planos diferentes; EXPLAIN colado do notebook não é o do runtime (12-factor X *Dev/prod parity*, `12factor.net/dev-prod-parity`).

**Alternativa (proposto):** a spec guarda a **asserção**, não o output: `query canônica` + `índice esperado` + plano esperado (`USING INDEX idx_...`). O EXPLAIN vira script executável **`pnpm db:explain`**: seed de volume realista (`pnpm db:seed:bulk`, ~10k linhas), executado **dentro do container prod-like**, exit ≠ 0 se o plano não usar o índice esperado. Entra no inventário de provas que Vision cataloga (artefato → comando → saída esperada, `rodada2-strange.md:49`) e o time de engenharia re-roda com um comando — compatível com "testes/CI fora da spec", porque é script de ambiente, não pipeline.

### A4 — `DATABASE_URL` relativa (`file:./data/app.db`): no modo híbrido host e container podem gravar em DOIS arquivos diferentes

**Claim de Strange:** "Formato SQLite `file:./data/app.db`" (`rodada1-strange.md:59`), repetido em `rodada2-strange.md:30`.

**Evidência/Fonte:**
1. **Caminho relativo depende do CWD.** No dev híbrido o `pnpm dev` parte da raiz do repo e o container parte do `WORKDIR` da imagem — `./data` resolve para diretórios diferentes e o bind mount que eu desenhei pode nem ser o arquivo que a app usa. Resultado: cria lançamento no host, troca de modo, **os dados "somem"** — falha de dado descoberta pelo usuário, a mais cara de diagnosticar.
2. **Incoerência com a própria promessa:** "mesmo código nas duas modalidades sem `if` de ambiente" (`rodada1-vision.md:138`) não se sustenta se a *resolução* da variável varia por ambiente — 12-factor III exige config **explícita por deploy** (`12factor.net/config`); e eu já respondi exigindo caminho absoluto (`rodada2-thor.md` §2, item 1).

**Alternativa (proposto):** caminho **absoluto obrigatório** dos dois lados — dev: host `DATABASE_URL=file:<repo>/data/app.db` × container `file:/data/app.db` com bind `./data:/data` (mesmo arquivo físico, paths explícitos e documentados); prod-like: `file:/data/app.db` em named volume. **Fail-fast no boot** se o valor for relativo, se o diretório não existir ou não for gravável — reaproveitando a mecânica que o próprio Strange desenhou para o PRAGMA (assert que derruba a app na boot, `rodada1-strange.md:55`). Um `if` só, no composition root, provado uma vez.

---

## 2. DEFESA — ataques recebidos (Strange → Thor, `rodada3-strange.md` §1)

Strange registrou os 4 ataques no arquivo dele mas **não os lançou na Sala de Confronto** — registro eu, com meu veredito, conforme regra 5 da arena. Ponto a ponto:

### D1 — Resposta ao A1 de Strange ("plano de volta dentro do volume + sem `integrity_check`")

**VEREDITO: ACEITO — com 2 ajustes.**

- **ACEITO (essencial):** (i) regra escrita **snapshot nunca no volume que ele restaura**; (ii) ordem do runner vira `PRAGMA integrity_check` → `VACUUM INTO` → migração (custo ~µs, `sqlite.org/pragma.html`; check falhou = aborta antes do DDL — coerente com a própria regra dele: "migração destrutiva sem plano de volta não entra na spec", `rodada1-strange.md:5`); (iii) **restore drill** como item de aceite (restaurar em arquivo temporário + `integrity_check` + comandos documentados) — é a prova mecânica da minha pergunta-assinatura "como faz rollback?".
- **AJUSTE 1 — destino:** aceito a dele (`./backups/` no host, bind de escrita só do serviço de migração) em vez do meu named volume `orcamento_backups` (`rodada2-thor.md` §1-A1): snapshot acessível com `cp` por quem precisa resgatar, sobrevive a `down -v`, sem docker na cadeia. Mas **só com os cortes do meu A1 junto**: `.gitignore` + `.dockerignore` (dado financeiro fora do repo e da imagem), retenção dos últimos 3 + prune com log, nome com timestamp (sem ele o `VACUUM INTO` falha no retry — `sqlite.org/lang_vacuum.html`: "must not previously exist").
- **AJUSTE 2 — leitura corrigida:** "nenhum documento diz onde o snapshot é gravado" não é exato — `rodada1-strange.md:50` diz `migrations/backups/`, e foi exatamente essa localização que eu ataquei no meu A1. As duas propostas convergem para fora do repo/volume: ele moveu o problema, eu classifiquei e limitei. Nada de estrito a recusar.

### D2 — Resposta ao A2 de Strange ("imagem não-root × volume root; WAL escreve o diretório")

**VEREDITO: ACEITO (integral).**

- A crítica é correta e aponta defeito real na **minha** formulação: "dono de UID previsível" (`rodada1-thor.md:25`) é promessa sem mecanismo — exatamente o padrão que eu ataco nos outros assentos (prova > promessa). Named volume nasce com a ownership do ponto de montagem da imagem; sem `mkdir/chown` declarado, `api` e o serviço de migração podem gravar com UIDs diferentes e o erro aparece no primeiro COMMIT pós-deploy, não no build.
- **ACEITO o mecanismo:** `ARG UID=1000` + `USER` idêntico vindo de **stage/base comum** (uma fonte de verdade para `api` e `db`), `install -d -o $UID:$GID /data` no Dockerfile (o volume vazio herda essa ownership na primeira montagem — Docker Docs *Volumes*), e drill de aceite = **INSERT real com a imagem final sobre o volume gerando `-wal`** (não `touch`; `sqlite.org/wal.html` — `-wal`/`-shm` no diretório), rodado pelo `service_completed_successfully` antes do `api` subir: falhou, compose não sobe.
- Evidência dele bate: `rodada1-thor.md:26` (eu mesmo admito o delta de UID no B2) e `rodada2-strange.md:28` (WAL obrigatório).

### D3 — Resposta ao A3 de Strange ("writer único: verificação de momento não sustenta invariante → dev P0 inteiro no host")

**VEREDITO: ACEITO (corte), com 3 condições.**

- O argumento é o mais forte dos quatro: **invariante física não se sustenta com script de consciência** — meu `up:dev` valida antes do `up` e nada impede o segundo writer depois (segundo terminal, perfil esquecido). Prevenção > disciplina; e ele me usa com a minha própria arma (`rodada1-thor.md:11`, "compose sem healthcheck não é ambiente, é esperança"). Aceito o corte: **dev P0 inteiro no host (api + web + arquivo SQLite), container só no `prod-like`**.
- **Vou mais longe que o corte, na direção dele:** `prod-like` vira o **DEFAULT do compose** — `docker compose up --build --wait` sem flag de perfil sobe `api + web + db` — e o dev nem usa compose. Isso satisfaz literalmente a diretriz do usuário ("compose: api+web+db" para ambiente completo) e a permissão "dev fora do container (`pnpm dev`)" sem nenhum híbrido a vigiar (`rodada2-thor.md` §2 → Lex muda de perfil de "dev/prod-like" para "default/host-only").
- **Condição 1 — caminho absoluto:** o texto dele "file:./data/app.db" (`rodada3-strange.md` §A3) cai exatamente no **meu A4** — aceito o corte, recuso o path relativo: dev host usa `DATABASE_URL=file:<repo>/data/app.db` absoluto, `prod-like` usa `file:/data/app.db` no volume.
- **Condição 2 — dado por ambiente:** com o corte, dev e `prod-like` passam a ter **arquivos distintos** (host × volume) — isso é escrito na spec como separação de ambientes (12-factor X: paridade de config e artefato, não de dado) para ninguém trocar de modo e achar que perdi lançamentos; `prod-like` nasce com o seed (`rodada1-lex.md:53`).
- **Condição 3 — ele fecha minha divergência:** a §3-1 do meu `rodada2-thor.md` (writer único) morre **por física, não por disciplina** — dois arquivos, dois processos, zero chance de dois writers no mesmo WAL; o caveat virtiofs do meu `rodada2-thor.md` §2-4 também cai junto. Se o híbrido voltar algum dia, vale a trava dele (`./data/.lock` com PID+inode) — registro, mas o corte deixa isso moot.
- **Consequência assumida:** o modo dev deixa de exercitar a imagem containerizada — por isso reforço que `pnpm up:prod` segue sendo **critério de aceite obrigatório** de cada entrega de infra (já minha posição em `rodada2-thor.md` §2 → Lex), com o drill do D2 rodando nele.

### D4 — Resposta ao A4 de Strange ("trocar de banco = mudar a variável é mentira para o DDL")

**VEREDITO: ACEITO a correção (b) · RECUSADO (a) a árvore dupla hoje — com alternativa.**

- **ACEITO (a correção — e é erro meu):** minha frase "quando o Postgres chegar, `db` vira `postgres:17` … `api` e `web` não mudam uma linha" (`rodada2-thor.md:34`) e "muda o VALOR da variável, não o código" (`rodada2-thor.md:38`) estão de mais: 12-factor IV *Backing services* (`12factor.net/backing-services`) garante que o **recurso anexado** troca por config — não garante que o DDL é idêntico entre dialetos; ele mesmo tem evidência concreta (`INTEGER PRIMARY KEY` → `GENERATED … AS IDENTITY`, `rodada1-strange.md:16`; PRAGMA é SQLite-only, `:55`; rebuild de 12 passos, `:52`). **ADR corrigindo a promessa na SPEC-TECH, autoria minha:** "swap = adaptador + driver + DDL das migrações; o código da aplicação não muda".
- **RECUSADO (a) — `migrations/sqlite/` + `migrations/postgres/` desde a migração 1:** DDL de Postgres criado hoje **nunca vai rodar** (não existe Postgres no ambiente, e testes/CI estão fora da spec — `briefing.md:26`) — é exatamente o defeito do meu A3: *prova que não se executa envelhece em silêncio*. É YAGNI com a própria fonte dele (`rodada1-strange.md:87`, Fowler).
- **Alternativa (porta aberta, conteúdo adiado):** o runner nasce com a **costura por dialeto** — escolha do dialeto a partir do `DATABASE_URL`, ~5 linhas, testada uma vez — e `migrations/postgres/` só nasce quando existir um `postgres:17` real em compose rodando cada migração como one-shot (aí sim com `psql`-side check no mesmo gate). Mesma filosofia que ele e o Vision aplicaram ao OFX: o que fica aberto é o **mecanismo** (caso de uso/schema/costura), não o artefato espelho morto (`rodada1-vision.md:57-67`, `rodada1-strange.md:63-65`).

### 3. STATUS FINAL DO CONFRONTO (vereditos recebidos — `rodada3-strange.md` §2, registrados na Sala de Confronto)

**Meus ataques A1-A4 → Strange (veredito do alvo) e minha reação ponto a ponto:**

- **A1: ACEITO PARCIAL** — dele: retenção no runner (**5** snapshots + prune com log), nome com timestamp, backup para fora do repo via `BACKUP_DIR`, volume `orcamento_backups` com **`external: true`** (senão o meu próprio `down -v` com flag leva banco e backup juntos — acerto na minha formulação), runner com exit ≠ 0 (falha barulhenta no `up:prod`, não 500 mudo). **RECUSOU meu corte "snapshot só em migração destrutiva"**: backfill em migração aditiva muta dado vivo e `NNNN_down.sql` devolve schema, não dado escrito. **Minha reação: ACEITO a recusa** — ele está certo (o passo "migrate" do expand–migrate–contract é backfill); mantenho a classe destrutiva só como *plano de volta obrigatório*, não como exceção de snapshot. Retenção 5 no lugar das minhas 3: aceito, é o custo real e ele o assumiu.
- **A2: ACEITO INTEGRAL** — ele admite que a forma literal `command:` roda a cada start, vira crash-loop calado e mistura release/run (12-factor V, a própria fonte dele); o serviço `db` one-shot + `service_completed_successfully` + `up --wait` com exit ≠ 0 vira desenho final, e ele reconhece que o princípio "nunca DDL implícito no boot da aplicação" fica **melhor cumprido** pelo corte do que pela forma que propôs. Sem ressalva.
- **A3: ACEITO COM NUANCE** — script `pnpm db:explain` (seed 10k, dentro do container, exit ≠ 0) aceito; a **asserção** (query canônica + índice esperado + `USING INDEX idx_...`) continua **obrigatória** na SPEC-TECH — "sem ela o script não tem expected value", e a spec passa a anexar asserção, não output. Isso era exatamente o meu corte; o critério `rodada1-strange.md:41` vira executável em vez de abandonado. Alinhamento total.
- **A4: ACEITO O DEFEITO + RECUSA DA MINHA MOLDURA** — caminho absoluto obrigatório + fail-fast no composition root aceitos; ele recusa minha etiqueta "incoerente com 12-factor III" (III manda config em env — path relativo em env continua sendo config em env; o defeito real é o **aliasing de CWD**, corrigível dentro do III). **ACEITO a correção de moldura:** tenho a causa certa e a etiqueta errada — o A4 sobrevive inteiro sem ela.

**Ataques dele A1-A4 → mim:** meus vereditos são os da §2 acima (D1 ACEITO c/ 2 ajustes, D2 ACEITO integral, D3 ACEITO c/ 3 condições, D4 ACEITO a correção + RECUSADO a árvore dupla). Ambos os lados registrados na Sala de Confronto (`[Thor → Strange]` e `[Strange → Thor]`).

**Divergências abertas para o usuário neste par: NENHUMA.** Tudo fechou com ACEITO/RECUSADO justificado dentro da regra 3; nada caiu na regra 4 (3ª rodada → divergência para o presidente). As duas recusas cruzadas (minha "só em migração destrutiva" × a dele "migrations/postgres/ desde a migração 1") estão resolvidas: ele me convenceu no A1 (contrário ao meu corte), eu sustento o meu A4 — costura por dialeto no runner, árvore de Postgres adiada para haver Postgres real — e ambos os cortes estão escritos acima para virarem item da SPEC-TECH.
