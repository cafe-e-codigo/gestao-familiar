# GC-ROD1 — Vision (Arquitetura) · Sessão 0007 · Orçamento Familiar MVP

**Leitura prévia:** nota `Briefing- Análise e Plano — orcamento-familiar-mvp`, nota `Sala de Confronto`,
`$OUT/briefing.md`, `$OUT/pauta.md`. Projeto nasce do zero — não há código na BASE para citar; as
únicas citações de arquivo são do protótipo de REFERÊNCIA (somente leitura,
`/home/jose-avell/Documentos/0001/orcamento-familiar-mvp`), usadas só como evidência de escopo.

---

## 1. POSICAO

Defendo **monolito modular com núcleo hexagonal puro**: `domain` e `application` em TypeScript puro
sem **nenhum** import de `@nestjs/*`, `better-sqlite3`/driver, decorator ou DTO de HTTP; NestJS entra
apenas como **adaptador de entrada** (controllers/guards/mappers) + **composition root** (a fiação de
DI do Nest existe só no `infrastructure`/`main`), e a persistência entra como **adaptador de saída**
implementando portas (interfaces) declaradas na camada de aplicação. Os contratos são: portas
`async` no application layer (repositórios por agregado, UnitOfWork/transação, Clock, Auth),
DTOs de fronteira HTTP mapeados 1:1 para comandos de domínio (nunca entidades vazando pela rota), e
dinheiro em **inteiros de centavos** com coluna `moeda` desde o dia 1. Essa estrutura é a que torna as
duas trocas prometidas — SQLite→PostgreSQL e single-user→multiusuário — mudança de adaptador, não
refactor de domínio; todo o resto da spec é detalhe desse desenho.

## 2. TRADE-OFFS

### T1 — Onde o desacopla­mento é OBRI­GADO (a pergunta que decide o custo de mudar depois)

**Opção A — pacote/workspace separado (`packages/domain`, `packages/application`) com `package.json`
sem dependência nenhuma do Nest.**
- Prós: o desacopla­mento é **mecânico** — se `domain/package.json` não tem `@nestjs/common`, é
  matematicamente impossível o domínio importar o framework; troca de framework = trocar um adaptador.
- Contras: tooling no dia 1 (workspaces pnpm, build entre pacotes), atrito para um MVP single-user;
  over-engineering se o time de engenharia for pequeno.

**Opção B — tudo em `src/` do app Nest, com fronteira imposta por regra de lint
(`eslint-plugin-import` / `no-restricted-paths` proibindo `src/domain/**` de importar `src/infrastructure/**`
e qualquer `@nestjs/*`).**
- Prós: custo inicial baixíssimo; a prova de desacopla­mento é um comando (`eslint` exit 1) — fitness
  function automatizável sem cobrir teste de negócio (Ford/Ford/Kua, *Building Evolutionary
  Architectures*); barato de mudar depois porque a fronteira já está escrita.
- Contras: convenção é frágil — alguém pode pôr `eslint-disable` no arquivo; enforcement por CI não
  pode entrar na spec (ver §5-D3), então no MVP o enforcement é local.

**Opção C — "Nest modular tradicional": service de domínio vira `@Injectable()`, entidade vira
entity TypeORM/Prisma, repositório é `Repository<T>` do framework.**
- Prós: zero atrito, scaffold `nest new` já entrega assim, IDE feliz.
- Contras: **o domínio passa a depender do framework** (decorator = import de `@nestjs/common`);
  trocar Nest ou o ORM daqui a 18 meses vira refactor de domínio — exatamente a dívida que a diretriz
  fixa 4 do briefing proíbe. **Recusada.**

**Minha posição: B agora, com A como evolução de um comando** (mover `src/domain` para pacote
separado quando — e só quando — aparecer um segundo consumidor). Barreira escrita hoje (B) torna a
migração para A trivial; ausência de barreira (C) torna qualquer migração cara.

### T2 — Porta do OFX: schema pronto ≠ interface órfã

O briefing manda "manter a porta de importação aberta (adaptador de entrada no hexagonal, campo de
proveniência, dedup)". Duas leituras:
- **A (schema + caso de uso):** campos `proveniencia`, `chave_dedup` na tabela de lançamentos + caso
  de uso `registrarLancamentosEmLote(cmds[])` idempotente desde o dia 1. O importador de fase 2 vira
  um adaptador de entrada novo que chama o MESMO caso de uso. Prós: nenhum código morto; a "porta" que
  fica aberta é o **caso de uso**, que já tem consumo (seed/migração/importação). Contras: nenhum
  real.
- **B (interface `ImportPort` vazia + stub):** prós: a spec "mostra" a porta; contras: interface sem
  nenhum segundo implementador é abstração que não paga o custo — YAGNI (Fowler, bliki *Yagni*); pior,
  quando o OFX chegar a interface real terá 18 meses de bit rot e será redesenhada de qualquer forma.
- **Recomendo A.** A prova de que a porta está "aberta" é: `registrarLancamentosEmLote` já existe e é
  usado, e o schema já tem proveniência/dedup — não um arquivo `ports/import.port.ts` vazio.

> **SUPERADA EM PARTE — rodada 2 §2.1; texto único fixado na rodada 3 (defesa do A1 de Lex).**
> O caso de uso de lote `registrarLancamentosEmLote` **NÃO nasce no P0** (sem consumidor = código
> morto, YAGNI). O que fica aberto no P0: (1) schema com proveniência/dedup + tabela `importacao`;
> (2) criação de lançamento que já aceita `fonte` opcional (default `'manual'`). Caso de uso de
> lote + adaptador OFX nascem **juntos na fase 2**. Não copiar a frase acima para a SPEC-TECH.

### T3 — Assinatura das portas: síncrona (SQLite) vs assín­crona (futuro Postgres)

- **Síncrona (melhor DX com `better-sqlite3`):** prós: código linear, sem `await` por toda parte;
  contras: **trava a migração Postgres** — aí todo o domínio ganha `await` num refactor transversal.
- **Assín­crona desde o dia 1 (recomendada):** prós: contrato idêntico em SQLite e Postgres; driver
  vira detalhe do adaptador (mudança de custo ~zero); é a assinatura que o application layer já teria
  se houvesse qualquer I/O futuro (cache, cloud). Contras: `async/await` propagado — custo
  irrisório num MVP de 6-8 casos de uso.
- **Decisão de ADR na SPEC-TECH**, não preferência implícita de implementador.

### T4 — Contrato front↔back: tipos compartilhados vs OpenAPI como fonte

- **A — `packages/api-contract` (DTOs + tipos TS compartilhados por workspace):** prós: tipo checado
  de ponta a ponta, refatorar um campo quebra build do front; contras: acopla builds (front precisa
  rebuildar quando a API muda) e cria um "terceiro dono" do contrato.
- **B — OpenAPI 3.1 gerado pela API, gerador de cliente no front:** prós: contrato versionado e
  independente, linguagem neutra (prepara migração cloud/serviço separado); contras: passo extra de
  geração no dev loop.
- **C — contrato duplicado manualmente nos dois lados:** recusado — divergência silenciosa, custo alto
  de manter (é o padrão do protótipo de referência, que tem `shared/const.ts` à moda de mano).
- Para MVP localhost, **A é o custo menor mantendo type-safety**; B é a porta de saída se front e
  back algum dia rodarem em repositórios separados. Registraria a escolha em ADR com a consequência
  explícita (Nygard, *Documenting Architecture Decisions*).

### T5 — Escopo do núcleo: 3 camadas (domain/application/infrastructure) vs 4 (com "core" extra)

- **4 camadas com `core/` ou `usecases/` adicionais:** prós: parece "mais arquitetura"; contras:
  cada camada a mais é uma fronteira para mapear, testar e explicar — sem segundo consumidor real é
  abstração que não paga (meu vies de simplicidade).
- **3 camadas (recomendada):** domínio (entidades, VOs, invariantes, linguagem ubíqua de Evans),
  aplicação (casos de uso + portas), infraestrutura (Nest + SQLite + auth + config). O hexágono de
  Cockburn é a **forma** dessas fronteiras (portas de entrada/saída), não uma quarta camada.

### T6 — Single-user hoje sem dívida de multiusuário amanhã

- **Dono em todas as entidades + todo repositório com escopo por `ownerId` desde o dia 1:**
  custo quase nulo agora (1 coluna + 1 parâmetro), migração futura vira backfill.
- **Sem owner, adicionar depois:** migração de dados sobre a tabela viva + refator de TODAS as
  consultas e da API — é a classe de mudança mais cara que existe.
- **Recomendo a primeira**, mas o CONCEITO de escopo mora no domínio/application (parâmetro de porta),
  não num guard global do Nest — senão o guard vira o `CompanyPolicy` de 75 linhas com zero chamadas
  que vi na sessão 0006 (`mestre-barbeiro`, `app/Policies/CompanyPolicy.php`, `grep authorize(` = 0):
  mecanismo órfão, implementado e não operado.

## 3. DUVIDAS AOS PARES (listar apenas — sem `maestri ask` nesta rodada)

1. **Stark (Backend):** ele aceita a **composition root única** — controllers/guards finos chamando
   casos de uso, com `@Injectable()` e tokens de DI **proibidos** fora de `infrastructure`? E na
   validação de fronteira: `class-validator`+`class-transformer` (idioma Nest) ou schema-first
   (Zod) mapeando para comando de domínio — quem é dono do DTO de entrada?
2. **Stark (Backend):** qual é o contrato dele comigo para a prova mecânica de desacopla­mento — ele
   topa a regra de lint (`@nestjs/*` e driver de BD proibidos em `src/domain/**` + `src/application/**`)
   como entregável da SPEC-TECH, mesmo com testes/CI fora do escopo?
3. **Strange (Dados):** ele aceita **portas 100% async** e driver atrás de adaptador (Kysely/Drizzle
   ou `better-sqlite3` embrulhado)? E as migrações versionadas desde a migração 1 — qual ferramenta,
   já que a ferramenta de migração NÃO pode vazar para o domínio?
4. **Strange (Dados):** `PRAGMA foreign_keys = ON` está no plano? SQLite tem FK **desligada por
   padrão, por conexão** (sqlite.org/foreignkeys.html) — se o adaptador esquecer, a integridade que o
   domínio assume simplesmente não existe no banco.
5. **Spidey (Frontend):** ele topa consumir o contrato do backend (opção T4-A: pacote de tipos
   compartilhado) em vez de duplicar interfaces TS no front? Quem roda a geração/sincronização no dev
   loop?
6. **Spidey (Frontend):** a camada de acesso à API dele isola tudo num único módulo
   (`src/api/client.ts`) — ele aceita que NENHUM componente Vue chame `fetch` direto, para que a
   fronteira HTTP tenha um único ponto trocável?
7. **Lex (Produto):** para os invariantes de fechamento mensal — "fechamento" é **agregado com
   estado próprio** (tranca o período, guarda totais) ou é **relatório derivado dos lançamentos**?
   A resposta decide se entra no núcleo do domínio ou só na camada de leitura; perguntar também se o
   MVP precisa de `ownerId` real nas entidades ou só do preparo conceitual (T6).
8. **Thor (SRE):** dev fora do container é permitido pela pauta — então o arquivo SQLite e as
   variáveis de ambiente (12-factor, *Config*) vivem onde em cada modalidade, para o mesmo código
   rodar nas duas sem `if` de ambiente?

## 4. FONTES DE MERCADO

- **Alistair Cockburn, *Hexagonal Architecture* (2005)** — https://alistair.cockburn.us/hexagonal-architecture
  — origem do padrão *ports & adapters*: a aplicação define as portas; adaptações (Nest, SQLite)
  são substituíveis. Base da posição em §1 e de T1/T3.
- **Eric Evans, *Domain-Driven Design* (2003)** — entidades, agregados, repositórios como fronteira do
  contexto delimitado e linguagem ubíqua; base da camada `domain` (§1) e da pergunta T7/Lex-7.
- **Martin Fowler, *Presentation Domain Data Layering* (bliki)** —
  https://martinfowler.com/bliki/PresentationDomainDataLayering.html — camadas lógicas, não tiers
  físicas; separação apresentação×domínio×dados. Base de §1.
- **Martin Fowler, *Yagni* (bliki)** — https://martinfowler.com/bliki/Yagni.html — não implementar
  capacidade presumida; base da recusa da interface órfã de OFX (T2-B).
- **Michael Nygard, *Documenting Architecture Decisions* (IEEE Software, 2007)** — decisões de
  arquitetura viram ADR com contexto/decisão/consequência; base de T3/T4 (a spec não fecha decisão
  por gosto).
- **Rebecca Ford, Neal Ford, Patrick Kua, *Building Evolutionary Architectures* (O'Reilly, 2017)** —
  fitness functions: arquitetura evolutiva é protegida por checagem automatizada; base da barreira de
  lint em T1-B e da §5-D3.
- **Twelve-Factor App — *Config* e *Port binding*** — configuração em ambiente, app sem assumir
  localhost embutido; base da pergunta Thor-8 e do caminho cloud futuro (diretriz fixa 3).
- **SQLite Documentation — *Foreign Key Support* / *PRAGMA foreign_keys*** —
  https://sqlite.org/foreignkeys.html — FK desligada por padrão, habilitar **por conexão**; base da
  dúvida Strange-4.
- **OpenAPI Specification 3.1 (OpenAPI Initiative)** — contrato de fronteira HTTP gerado como artefato
  (opção T4-B, caminho de saída).
- **NestJS Documentation — Modules/Providers/Dependency Injection** (docs.nestjs.com; samples
  `nestjs/nest` `sample/05-sql-typeorm`, `sample/19-auth-jwt`) — o DI do Nest como mecanismo de
  composição; base da composition root em §1/T1.
- **OWASP Cheat Sheet Series — *Password Storage* (argon2id/bcrypt)** — login local único (diretriz
  da entrevista) sem inventar criptografia própria.

## 5. DIVERGENCIAS COM O CONTEXTO HERDADO

- **D1 — O briefing trata "DDD + Clean/Hexagonal" como sinônimos** (`briefing.md:17`, espelho da nota
  do canvas, linha 13). São três coisas: DDD é **tático** (modelo de domínio — Evans), Hexagonal é
  **topologia de fronteiras** (Cockburn), Clean Architecture é **regra de dependência para dentro**
  (Uncle Bob). Sem fixar qual vale, Stark/Strange/Spidey podem entregar três leituras diferentes e a
  SPEC-TECH sai inconsistente — o que viola o critério de aceite `briefing.md:48`. **Proponho fixar:
  hexagonal (forma) + regra de dependência (enforcement) + DDD tático (conteúdo do núcleo).**
- **D2 — "Manter a porta de importação aberta (adaptador de entrada no hexagonal)"**
  (`briefing.md:30`) manda criar adaptador para coisa cortada. Sem segundo implementador isso é
  abstração morta (T2-B, YAGNI). **Contesto a palavra "adaptador": o que fica aberto é o caso de uso
  `registrarLancamentosEmLote` + schema com proveniência/dedup** — não um `ports/import` vazio.
- **D3 — "Testes/CI fora da spec" (`briefing.md:26`) colide com "não criar impedimento" para o
  desacopla­mento.** Se a prova de que o domínio não importa Nest não pode ser nomeada na spec, a
  diretriz fixa 4 vira **claim** e não **verificação** (é o mesmo desenho falhado da 0006: mecanismo
  sem teste/controle é afirmação). **Não peço testes de negócio; peço que a regra de lint/architecture
  test seja um ITEM da SPEC-TECH** para o time de engenharia ligar quando quiser.
- **D4 — "Prever evolução multiusuário sem criar dívida" (`briefing.md:19`) está ambíguo demais para
  virar spec.** Pode significar (a) `ownerId`+escopo de repositório desde o dia 1 (T6-A, custo
  irrisório) ou (b) só "não impedir" (T6-B, migração cara depois). O briefing não escolhe; **eu
  registro divergência aberta para Lex/usuário decidirem**, com minha recomendação: T6-A.
- **D5 — "SQLite inicialmente… troca futura por PostgreSQL sem mexer no domínio" (`briefing.md:24`)
  só é verdadeira com duas condições que o briefing não menciona:** portas **assíncronas** (T3) e
  driver isolado no adaptador. Além disso o briefing ignora que SQLite entrega FK **desligada por
  padrão** — a "troca" mais urgente não é de banco, é ligar a integridade no banco atual. Adiciono
  as duas condições ao texto da diretriz.
- **D6 — A ordem do fluxo esconde um dono único para a SPEC-TECH.** `briefing.md:39-43` dá
  SPEC-TECH a quatro assentos (Vision, Stark, Strange, Thor) sem dizer quem integra. Pela regra da
  mesa, **após a rodada 4 sou eu quem integra topologia + ADR + provisionamento** — se isso não
  constar da pauta, a "consistência entre specs" (`briefing.md:47`) não tem responsável.

## 6. NOVIDADE (o que vi que o resumo não cobre)

1. **A nota de canvas do briefing tem OFX contradizendo a si mesma:** linha 17 lista "importação de
   extrato (OFX)" dentro do "Escopo MVP: COMPLETO" e a linha 25 o adia para fase 2. O espelho
   `briefing.md:22` já resolveu ("OFX adiado, ver abaixo") — **a nota viva no canvas está desatualizada**
   e quem ler só o canvas sai com escopo errado.
2. **A nota "Sala de Confronto" ainda está em `STATUS: AGUARDANDO LIBERACAO DO USUARIO` e com
   "Ataques e vereditos: (vazio)"**, enquanto a pauta (`pauta.md:38`) registra "Conselho liberado para
   a Rodada 1". Status desatualizado na arena — o orquestrador deve atualizar antes do confronto para
   a ata valer.
3. **O protótipo de referência tem mais do que "uma tela":** além de `client/src/pages/Home.tsx`
   (171 linhas, 4 views) existe `client/src/pages/NotFound.tsx` (49 linhas) — há rota 404 no layout de
   referência que o briefing não menciona; e existem `server/index.ts` (Express), `shared/const.ts`
   (proto-hábito de contrato compartilhado front/back — reforça T4-A como continuidade de ideia, não
   de código) e um diretório `patches/` + `dist/` já buildado. Nada disso será reaproveitado
   (diretriz fixa 5), mas o `NotFound` é escopo de UI que a SPEC-UI precisa cobrir.
4. **Esta é a primeira sessão do projeto `orcamento-familiar`** (o diretório só tem `briefing.md` e
   `pauta.md`; nenhum `rodada1-*.md` anterior existe) — não há contexto herdado de rodadas anteriores
   deste conselho; tudo que se "herda" é o briefing da entrevista Orquestrador×usuário.
5. **`pauta.md:20-22` manda incorporar respostas de `maestri ask` na própria rodada**, mas meu pedido
   de rodada 1 é listar dúvidas sem enviar — ou seja, as dúvidas de §3 ficam **pendentes até a
   Rodada 2 (mesa redonda)**; registrei para não haver dúvida de que a lista não é falha de entrega.
