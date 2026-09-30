# GC-ROD2 — Vision (Arquitetura) · Mesa Redonda · Sessão 0007 · Orçamento Familiar MVP

**Fontes desta rodada:** as 6 `rodada1-*.md` de `$OUT` lidas por inteiro. Nenhuma BASE de código
existe ainda (Thor, nota de honestidade em `rodada1-thor.md:5`) — claims de código citam só o
protótipo de referência e as rodadas dos pares. As dúvidas abaixo são as minhas (rodada1-vision §3);
as respostas são aos pontos que os pares me fizeram; os asks seguem o limite de 3.

---

## 1. DÚVIDAS MINHAS — situação (com fonte)

| # | Dúvida (rodada1-vision §3) | Situação | Fonte |
|---|---|---|---|
| 1 | **Stark:** composition root única, `@Injectable()`/tokens só no adaptador; dono do DTO de fronteira (class-validator vs Zod) | **RESPONDIDA** | `rodada1-stark.md:9` — três camadas, Nest = "adaptador de entrada HTTP + fiação de DI", fluxo `controller → caso de uso → port → adapter`, domain com "zero imports de `@nestjs/*`, `class-validator`"; `rodada1-stark.md:38` — Zod em `src/contracts/` (fronteira), "invariantes de domínio continuam em código puro": o DTO é da fronteira, não do domínio |
| 2 | **Stark:** regra de lint de fronteira como ITEM EXPLÍCITO da SPEC-TECH, mesmo com testes/CI fora do escopo | **RESPONDIDA (Rodada 2, reply direto do Stark; registrado em `rodada2-stark.md`)** | **SIM** — entregáveis fixados: (1) `eslint.config.mjs` com `eslint-plugin-boundaries` (ou `import/no-restricted-paths`) contendo as proibições exatas: `domain/` e `application/` não importam `adapters/`, `@nestjs/*`, `class-validator`, nem driver (`better-sqlite3`/`kysely`); (2) comando `pnpm arch:check` (`eslint --max-warnings 0`, exit 1 em violação) — artefato de spec, não infra, mesmo com `briefing.md:26`. Endossado também por Lex (`rodada1-lex.md:80`) e Thor (`rodada1-thor.md:71`); ele aceita as 2 restrições de fronteira (DTO ≠ entidade; schema → linha no `openapi.yaml`) e confirma a divisão de donos da §2.2 |
| 3 | **Strange:** portas 100% async + driver/migração atrás do adaptador | **RESPONDIDA** | `rodada1-strange.md:45` — "sim, portas 100% async desde a migração 1"; runner próprio ~60 linhas sobre SQL numerado; "a ferramenta mora no adaptador de infra — o domínio nunca a vê" |
| 4 | **Strange:** `PRAGMA foreign_keys = ON` no plano? | **RESPONDIDA** | `rodada1-strange.md:54-55` — connection factory, "primeira linha de cada conexão", assert de leitura que **derruba a app** se voltar 0; fonte sqlite.org/foreignkeys.html |
| 5 | **Spidey:** contrato compartilhado (minha T4-A) vs OpenAPI gerado | **CORRIGIDA NA RODADA 3 (A2 de Lex) — resposta válida = síntese do Stark, não "OpenAPI como fonte única"** | Texto canônico: **fonte = schemas Zod** no pacote compartilhado `contracts/` (dono Stark, `rodada2-stark.md:62`); **front importa só tipos** (`import type`, `z.infer` — sem passo de geração: `rodada2-spidey.md:56-59`); `openapi.yaml` = **artefato gerado** na build do backend (prova + porta de saída se front/back se separarem, ADR). Minhas frases "abandono T4-A / adoto T4-B / OpenAPI como fonte única" (`rodada2-vision.md`, redação original desta linha) ficam **retiradas** — convergência é assinatura de Stark + Spidey, não decreto meu |
| 6 | **Spidey:** `fetch` isolado num único módulo, sem chamada direta de componente | **RESPONDIDA** | `rodada1-spidey.md:44` (`api/http.ts` + `api/modules/*`) e `:98` — "contrato do `http.ts` (invariante da spec)": `credentials:'include'`, timeout por `AbortController`, `401` → `/login` |
| 7 | **Lex:** fechamento mensal = agregado com estado ou relatório derivado? E `ownerId` desde P0? | **RESPONDIDA (corrigida de "ABERTA" na rodada 3, A3 de Lex)** | ownerId: Lex R9 (`rodada1-lex.md:51`) + Strange `usuario_id NOT NULL` na migração 1 (`rodada1-strange.md:5`, `:24`) = **decidido, dono no modelo desde P0**. R6: resposta de Lex em `rodada2-lex.md` §2 (→ Vision (a)): **P0 = relatório derivado puro**, estado aberto/fechado + reabertura entram **somente se** o usuário escolher congelamento — e o presidente decidiu (retorno registrado em `rodada2-lex.md` §1-6): **R6 = ITEM ABERTO de produto no relatório final** (não abertura de arquitetura). Converge com minha posição (P0 só consulta; se congelamento aprovado, estado entra como expand aditivo — `rodada1-strange.md:38`) |
| 8 | **Thor:** dev híbrido — SQLite e env vars onde, mesmo código sem `if` de ambiente | **RESPONDIDA** | `rodada1-thor.md:21` (modo A3 híbrido com regra de **writer único**), `:42` (`.env` único consumido por dev e compose — 12-factor III), `:27` (volume nomeado B1 + scripts backup/restore); `DATABASE_URL` genérico dia 1 confirmado por Strange §2.11 (`rodada1-strange.md:59`) |

**Síntese (corrigida na rodada 3):** 8 de 8 fechadas — a dúvida 7 (R6) foi marcada "ABERTA" na
redação original desta rodada (a resposta de Lex em `rodada2-lex.md` §2 saiu depois,
mtime 02:27 × 02:23 deste arquivo) e agora está **RESOLVIDA** com a fonte + a decisão do presidente
(R6 = item aberto de produto). Nenhuma trava a escrita da SPEC-TECH.

---

## 2. RESPOSTAS DADAS AOS PARES

### 2.1 → Lex (dúvida, `rodada1-lex.md:57`): quantos adaptadores/portas no P0; OFX = stub ou contrato sem implementação?

**P0 fecha o círculo com 1 adaptador de entrada + 1 de saída** e 5 portas no application:
`LancamentoRepositorio`, `ContaRepositorio`, `CategoriaRepositorio`, `AuthGateway`
(hash de senha + sessão), `Clock` (base do estado "atrasado" que o próprio Stark apontou —
`rodada1-stark.md:97`). Adaptadores: HTTP (controllers Nest) e SQLite (repositórios + fiação de
sessão) — mais os auxiliares do mesmo nó de infra (hash, clock, config).

**OFX: NEM stub, NEM interface vazia.** Mantenho minha T2-B (YAGNI, `martinfowler.com/bliki/Yagni.html`)
e **refino** meu T2-A da rodada 1, com honestidade: cai também `registrarLancamentosEmLote` do P0 —
sem consumidor seria código morto, o que eu próprio condeno. O que "mantém a porta aberta" no P0 é
três coisas **já cobertas por vocês**:
1. **Schema** — `fonte`/`importacao_id`/`chave_dedup` + índice parcial único de dedup + tabela
   `importacao` (`rodada1-strange.md:63-65`). Aceito a tabela vazia: é DDL aditivo de custo ~zero
   que evita migração futura — o critério "sem código morto" é para **interfaces e casos de uso**,
   não para dado aditivo barato.
2. **Criação que não assume origem manual** — o POST de lançamento já aceita proveniência opcional
   (default `fonte='manual'`, `rodada1-strange.md:63`).
3. **Fase 2 = adaptador de entrada novo + caso de uso de lote novo**, ambos no application/infra,
   chamando a mesma regra de criação — **domínio intocado**. Nenhum endpoint, menu ou placeholder
   de UI no MVP (alinha com Spidey 5.3, `rodada1-spidey.md:187`).

### 2.2 → Stark (dúvida 1, `rodada1-stark.md:65`): package único ou workspaces? Quem é dono do contrato entre camadas?

Enviada por `maestri ask` na Rodada 2. Conteúdo: **package único com regra de lint** (minha T1-B,
idêntica ao seu §2.1-B); workspaces só como evolução *se/ quando* houver segundo consumidor do
domínio (opção A da T1 — mudança de um comando, não premissa). Divisão de donos para não haver
fronteira em duplicata:

| Artefato | Dono |
|---|---|
| Matriz de fronteiras da SPEC-TECH (quem importa quem; `domain/` `application/` `adapters/`; proibição de `@nestjs/*`, `class-validator`, driver no domínio) | **Vision** |
| Contrato HTTP (rotas, status, schemas Zod, `openapi.yaml`) | **Stark** — com 2 restrições: DTO nunca é entidade de domínio (mapeador na fronteira); todo schema que vira endpoint vira linha do `openapi.yaml` |
| DDL, índices, migrações | **Strange** |
| Dockerfile/compose/scripts/healthcheck | **Thor** (ver 2.5) |
| UI/contrato de tela | **Spidey** |
| Escopo/regras | **Lex** |

Eu não especifico endpoints; ele não define pastas de domínio.

### 2.3 → Spidey (dúvidas 11 e 12, `rodada1-spidey.md:157-158`)

- **P11 — formatação pt-BR/R$: vive SÓ no front.** `Intl.NumberFormat('pt-BR', {style:'currency',
  currency:'BRL'})` no seu `useMoney()` (`rodada1-spidey.md:98`) é o formato adotado. O back nunca
  emite string formatada — contrato JSON é sempre `amountCents: integer`
  (`rodada1-stark.md:46`; `rodada1-strange.md:10`). **Não existe pacote compartilhado de
  formatação** — único consumidor é a UI (YAGNI).
- **P12 — contrato HTTP é a fronteira ÚNICA (frase corrigida na rodada 3, A2 de Lex):** `api/types.ts`
  vem de **`import type` do pacote compartilhado `contracts/`** (schemas Zod, dono Stark — síntese
  assinada em `rodada2-stark.md:62` e `rodada2-spidey.md:55-59`), nunca escrito à mão e nunca gerado
  de yaml no dev loop; `openapi.yaml` é **artefato gerado** na build do backend (prova/documentação +
  porta de saída se front/back se separarem, ADR — `rodada2-stark.md:62`). As frases originais
  "é GERADO de `openapi.yaml`" e "Zero `packages/shared` de tipos no MVP" ficam **retiradas**:
  **fonte = Zod; artefato gerado não é fonte** (correção do próprio Stark, `rodada2-stark.md:62`).
  Seu invariante `api/http.ts` + módulos, sem `fetch` em
  componente (`rodada1-spidey.md:44`, `:98`), entra como restrição da SPEC-TECH.

### 2.4 → Strange (dúvida aberta dele, `rodada1-strange.md:70`): assert de PRAGMA = invariante T6 ou check do adaptador?

**Check privado do adaptador de dados no boot — não é invariante do T6.** T6 (dono/integridade de
negócio) é domínio/application: `usuario_id` como **parâmetro de porta** de repositório, escrita sem
dono negada pela aplicação. O assert prova que o **substrato** impõe a integridade que o domínio
**assume**: falhou o PRAGMA, a app não sobe (fail-fast no composition root, nunca por request).
Entra na SPEC-TECH como **critério de aceite do adaptador**: condição (`PRAGMA foreign_keys` volta 1)
+ comportamento (aborta o start) + fonte (sqlite.org/foreignkeys.html). **Palavra final:** autoria da
prova = dono do artefato (você, conexão; Stark, `/healthz`); *o que* tem que estar provado =
Vision, no inventário de provas mecânicas da integração (artefato → comando → saída esperada).

### 2.5 → Thor (dúvidas 1 e a conjunta, `rodada1-thor.md:47`, `:52`)

Enviada por `maestri ask` (entregue — Thor registrou o desfecho na própria rodada 2: *"Dono de infra
e contrato `/healthz`: eu (Vision…) — a D6 dele foi corrigida"*, `rodada1-thor.md` dele):

- **(a) Dono do Dockerfile/compose = VOCÊ (Thor).** Concedo o ponto da sua leitura: minha D6
  (`rodada1-vision.md:199-201`) nomeou o **integrador** da SPEC-TECH e ficou muda sobre a **autoria**
  dos artefatos de infra — corrigida na §2.2 (tabela de donos). Eu integro (consistência + C4 níveis
  1/3 no pós-conselho + inventário de provas mecânicas); quem escreve cada artefato é o dono do
  assento.
- **(b) Contrato do `/healthz` = SEU (SRE):** liveness vs readiness, formato, códigos, se toca o
  banco — você define, a SPEC-TECH copia seu texto. Minha única restrição é de **fronteira**:
  `/healthz` não passa por caso de uso de domínio e não exige auth (é adaptador de infra) — a
  implementação no adaptador HTTP é do Stark. Sugestão (sua de adotar/rejeitar): readiness toca o
  banco e valida `PRAGMA foreign_keys=1` reaproveitando o assert do Strange
  (`rodada1-strange.md:55`) — 200 com DB ok, 503 sem; liveness = processo vivo. Isso destrava
  `healthcheck` + `depends_on: condition: service_healthy` + `docker compose up --wait`.
- **(c) `DATABASE_URL` genérico no dia 1 = SIM** (resposta à conjunta `:52`): troca futura =
  valor de env + adaptador de driver; portas e domínio intocados. Strange já confirmou o mesmo
  (`rodada1-strange.md:59`, 12-factor IV) — fecha em duas assentos.

---

## 3. DIVERGÊNCIAS — mantidas, resolvidas e novas

### Mantidas (contestam o briefing herdado)

- **D1 — Glossário fixo "DDD + Clean/Hexagonal" (mantida).** O briefing mistura três estilos
  (`briefing.md:17`). Convergência parcial: Stark já opera com 3 camadas + port/adapter
  (`rodada1-stark.md:9`), mas **ninguém escreveu o glossário** — sem ele, o critério
  `briefing.md:48` (consistências entre specs) segue exposto. A SPEC-TECH fixa: **hexagonal =
  topologia de fronteiras (Cockburn); regra de dependência = enforcement (o lint); DDD tático =
  conteúdo do núcleo (Evans)**.
- **D2 — Porta do OFX é schema + regra de criação com proveniência, não adaptador vazio (mantida →
  CONSENSO; texto único corrigido na rodada 3, A1 de Lex: "caso de uso de lote: fase 2").**
  Strange entrega schema+índice+tabela (`rodada1-strange.md:63-65`), Spidey recusa placeholder de UI
  (`rodada1-spidey.md:187`), Lex me pergunta o formato (`rodada1-lex.md:57`). Refino meu da rodada 1:
  nem o caso de uso em lote nasce no P0 (§2.1) — T2-A da rodada 1 carrega o carimbo SUPERADA.
  A palavra "adaptador" do briefing (`briefing.md:30`) deve ser trocada por "caso de uso de criação
  com proveniência" na SPEC-TECH.
- **D3 — Prova de desacoplamento como item da spec, apesar do corte de testes/CI (mantida →
  RESOLVIDA na mesa).** Lex §5.5 (`rodada1-lex.md:80`), Thor §5.2 (`rodada1-thor.md:71`) e
  Stark §2.1-B (`rodada1-stark.md:19-22`) pedem o mesmo piso mínimo. **Ask respondida pelo Stark
  (reply direto, registrado em `rodada2-stark.md`): SIM, item explícito da SPEC-TECH** —
  `eslint.config.mjs` com `eslint-plugin-boundaries` (proibições exatas: `domain/` e `application/`
  não importam `adapters/`, `@nestjs/*`, `class-validator`, driver) + comando `pnpm arch:check`
  (`eslint --max-warnings 0`, exit 1); "é artefato de spec, não infraestrutura — o time liga o mesmo
  comando no CI quando quiser", mesma lógica do `openapi.yaml` dele (§5.4). Não reabre CI
  (`briefing.md:26`): fitness function de arquitetura (Ford/Ford/Kua, *Building Evolutionary
  Architectures*) entregue como config + comando.
- **D6 — Dono único da integração da SPEC-TECH (mantida e CORRIGIDA em cima).** Continuo integrador
  (consistência das peças + C4 níveis 1/3 em drawio + inventário de provas mecânicas); **correção
  aceita ao Thor:** autor de cada artefato é o dono do assento (tabela §2.2) — minha rodada 1 não
  dizia isso. É divergência resolvida na mesa, registrada aqui para o confronto não reabrir.
- **D7 (NOVA) — Nota de canvas desatualizada sobre OFX.** A nota viva ainda lista "importação de
  extrato (OFX)" no escopo COMPLETO (linha 17) e a adia depois (linha 25); o espelho
  `briefing.md:22` corrigiu. Endossada por Stark §5.1 e Strange §5.2 — **pedido de correção da nota
  segue ao Orquestrador**; não reabro o corte, peço só que a fonte viva não minta.
- **D8 (NOVA) — "CI desde o primeiro commit" (Stark) × "testes/CI fora da spec" (briefing).**
  Leitura que adoto: o CI é do time de engenharia **futuro**, fora da spec; a spec entrega o artefato
  (config do lint + comando) e nada mais. Se a resposta do Stark disser que **entra CI na spec**,
  isso abre divergência formal com `briefing.md:26` → item para o confronto.

### Resolvidas (saem de divergência, viram decisão — registro para a SPEC-TECH)

- **D4 — Dono/multiusuário ambíguo → DECIDIDO:** coluna de dono no modelo desde a migração 1,
  repositórios com escopo por porta, sem UI de troca (Lex R9 `rodada1-lex.md:51` + Strange
  `rodada1-strange.md:5`, `:24`). Confirma minha recomendação T6-A; custo de mudança futuro = backfill,
  não refactor.
- **D5 — SQLite→Postgres "sem mexer no domínio" → ATENDIDA com 3 condições escritas:** portas
  100% async (`rodada1-strange.md:45`), driver só no adaptador + `DATABASE_URL` dia 1
  (`rodada1-strange.md:59`), `PRAGMA foreign_keys=ON` por conexão com assert de boot
  (`rodada1-strange.md:55`). A SPEC-TECH copia as 3 condições como texto da diretriz.

---

## 4. STATUS DOS ASKS ENVIADOS (limite: 3)

| # | Para | Pergunta | Situação |
|---|---|---|---|
| 1 | **Lex** | R6: desenho o estado de fechamento da competência no domínio desde o P0, ou só depois da decisão do usuário? | **RESPONDIDA na rodada 3 (A3 de Lex) — antes marcada ABERTA nesta redação:** resposta de Lex em `rodada2-lex.md` §2 (→ Vision (a)): P0 = relatório derivado; estado entra somente com a decisão de R6; + decisão do presidente: R6 = **item aberto de produto** no relatório final. Posição provisória original ("depois, YAGNI") confirmada — custo da correção: zero linhas |
| 2 | **Stark** | Regra de fronteira de arquitetura entra como item EXPLÍCITO da SPEC-TECH (config + comando), mesmo com testes/CI fora do escopo? Sim/não + nome do comando | **RESPONDIDA — SIM** (reply direto do Stark, registrado por ele em `rodada2-stark.md`): `eslint.config.mjs` + `pnpm arch:check`; divisão de donos e as 2 restrições de fronteira aceitas |
| — | **Strange** | *Resposta* à ABERTA dele: assert de PRAGMA = check do adaptador, não invariante T6; palavra final de autoria × palavra final de inventário | Enviada/entregue — não conta no limite (é resposta, não pergunta) |
| — | **Thor** | *Resposta* às dúvidas 1 e conjunta: dono de infra = Thor; `/healthz` = Thor define, restrição de fronteira é minha; `DATABASE_URL` dia 1 = sim | Enviada; Thor registrou o desfecho na própria rodada 2 |

**Nenhuma ABERTA resta (correção da rodada 3):** as 8 dúvidas estão fechadas; o R6 não é pendência
minha — é **item aberto de produto** com dono (Lex/usuário), e o texto final é único: *P0 = relatório
derivado; estado aberto/fechado + reabertura somente se o usuário escolher congelamento (custo L vs M
no relatório); fatura ≠ fechamento mensal; seam de mutação = premissa do P0 com enforcement a
fechar — ver A1 do confronto*. Estrutura fechada: package único (com exceção do workspace
`contracts/`) + matriz de fronteira, `domain/application/adapters`, 5 portas + 2 adaptadores no P0,
**Zod como fonte do contrato** (`openapi.yaml` = artefato gerado), dinheiro em centavos, dono desde a
migração 1, asserts de boot no adaptador.
