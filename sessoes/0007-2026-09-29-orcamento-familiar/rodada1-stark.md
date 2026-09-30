# RODADA 1 — Stark (Conselho Backend · módulos NestJS, contratos de API, validação)

Sessão 0007 — Orçamento Familiar MVP · $OUT = `/home/jose-avell/Projetos/OGrandeConselho/orcamento-familiar/sessoes/0007-2026-09-29-orcamento-familiar/`

---

## 1. Posição

O NestJS neste projeto é o **adaptador de entrada HTTP + fiação de DI**, e nada mais: proponho três camadas internas — `src/domain` (entidades, value objects, invariantes; **zero imports de `@nestjs/*`, `class-validator` e `Date.now()` solto**), `src/application` (casos de uso + portas/interfaces), `src/adapters` (controllers Nest, repositório SQLite, guard de auth, clock/id) — com o fluxo sempre `controller → caso de uso → port → adapter`. A validação tem dois níveis não-negociáveis: **shape na fronteira** (ValidationPipe global com `whitelist` + `forbidNonWhitelisted` + `transform`, retornando 400) e **regra no domínio** (retornando 409/422), porque validação de entrada não é validação de regra de negócio. O contrato da API nasce como **OpenAPI 3 gerado dos schemas** compartilhados com o front, para SPEC-TECH não virar prosa: o arquivo `openapi.yaml` é o entregável que Spidey e o time futuro implementam.

## 2. Trade-offs

### 2.1 Estrutura do código (a decisão principal)

**A) Estrutura Nest clássica por feature module** (`lancamentos/lancamentos.controller.ts`, `lancamentos.service.ts` com repositório embutido)
- Prós: 100% idiomática, tutoriais abundantes, mais rápido de escrever.
- Contras: o "service" vira simultaneamente caso de uso + persistência + regras; trocar Nest ou SQLite exige reescrever o miolo — viola a diretriz fixa 4 (domínio desacoplado do Nest). É o caminho que o `server/index.ts` do protótipo tomaria se alguém o estendesse.

**B) Hexagonal dentro de um único package, fronteira imposta por ferramenta** (recomendada)
- `eslint-plugin-boundaries` / `import/no-restricted-paths` proibindo `domain/**` e `application/**` de importarem `adapters/**`, `@nestjs/*` e `class-validator`; regra rodando no CI desde o primeiro commit.
- Prós: desacoplamento real (a diretriz 4) com custo quase zero de tooling; o domínio vira pasta de TypeScript puro, testável e transportável; trocar `SqliteLancamentoRepositorio` por Postgres = trocar 1 arquivo.
- Contras: sem a regra de lint, degrada silenciosamente — disciplina precisa ser mecanizada, não lembrada (é a diferença entre "arquitetura no wiki" e "arquitetura no pipeline").

**C) Monorepo de workspaces** (`packages/domain`, `packages/app`, `packages/contracts` com `package.json` próprios)
- Prós: separação física — dependência proibida é erro de build, não de lint.
- Contras: para um MVP localhost single-user é instrumentação demais (builds, versões, tooling extra) — meu viés de sobre-engenheirar, marcado aqui para Vision segurar. Adotaria só se a SPEC-TECH prever times múltiplos trabalhando em paralelo.

**Recomendo B.** Se a mesa achar a regra de lint frágil demais, subo para C apenas `packages/contracts` (schemas compartilhados front/back) e mantenho domínio+app no mesmo package.

### 2.2 Plataforma HTTP dentro do Nest: Express (default) vs Fastify
- Express: ecossistema de middleware maduro, tudo dos docs Nest funciona out-of-the-box.
- Fastify: ~2x mais rápido em benchmark (docs NestJS de performance), mas "each recipe that relies on Express may no longer work".
- **Recomendo Express**: single-user em localhost, performance de HTTP é irrelevante comparada ao risco de incompatibilidade de middleware. Decisão barata de reverter (é só o adapter de bootstrap).

### 2.3 Validação de shape: class-validator vs Zod/Standard Schema
- **class-validator + DTOs**: caminho clássico dos docs Nest (`ValidationPipe`, decorators `@IsInt()` etc.). Prós: idiomático; Contras: regras vivem em decorators acoplados ao Nest, não servem para gerar OpenAPI nem para o front reusar.
- **Zod (Standard Schema)**: o docs NestJS atual traz `StandardSchemaValidationPipe` — "Use this approach when your schemas already live outside of class-based DTOs" e "The same schemas can drive your OpenAPI document". Prós: **uma fonte de verdade** para validação + OpenAPI + tipos TS no front; Contras: é fora do caminho decorado clássico (muitos exemplos da web ainda são class-validator).
- **Recomendo Zod em `src/contracts/`** (ou futuro `packages/contracts`), no adapter; invariantes de domínio continuam em código puro. O Nest aqui é só quem executa o schema na fronteira.

### 2.4 Estilo dos endpoints: REST puro vs comandos explícitos
- REST puro (PUT/PATCH no recurso para tudo): uniforme, mas transições de estado (`pagar lançamento`, `fechar mês`, `pagar fatura`) viram "PUT de status cheio" — o cliente decide a transição, a regra some do servidor.
- RPC/verbos tudo: intenção clara, regra no servidor; Contras: desrespeita a semântica REST e confunde Spidey.
- **Recomendo híbrido**: CRUD normal nos recursos (`GET/POST/PUT/DELETE /lancamentos`, `/categorias`, `/contas`) + **comandos de transição** nos estados: `POST /lancamentos/:id/pagar`, `POST /lancamentos/:id/desfazer-pagamento`, `POST /meses/:ano-mes/fechar`, `POST /faturas/:id/pagar`. Cada verbo = um caso de uso no application.

### 2.5 Dinheiro no contrato JSON
- Centavos inteiros (`amountCents: 123456`): **precisão exata** (inteiro não sofre float do IEEE 754), comparação/agregação trivial; front formata pt-BR.
- Decimal string (`"1234.56"`): legível no log/JSON; exige parsing e regra de arredondamento em cada consumidor.
- Float (`94.8`): **recusado** — o protótipo usa `amount: number` com valores como `94.8` (`client/src/pages/Home.tsx:11`, `:24`), que é exatamente a classe de erro que soma R$ errado a longo prazo.
- **Recomendo `amountCents: integer` no contrato + `Money` value object (centavos + moeda fixa BRL) no domínio.** Preciso do aval de Strange (coluna INTEGER) e Spidey (formatação) — ver dúvidas.

### 2.6 Login: cookie de sessão vs JWT
- JWT em localStorage/memória + header `Authorization`: stateless, fácil de encaixar no fetch; Contras: token roubado por XSS vive até expirar, revogação é dor, e o OWASP desaconselha armazenar credenciais acessíveis a JS.
- Cookie `HttpOnly` + `SameSite` com sessão server-side (tabela `session` no SQLite): XSS não lê o cookie, revogação = apagar linha, evolução multiusuário = coluna `userId` na sessão; Contras: mitigar CSRF nas mutações (`SameSite=Strict/Lax` + header customizado em POSTs).
- Token único fixo no `.env` (mais puro single-user): mínima dívida agora, dívida garantida depois ("prever multiusuário").
- **Recomendo cookie HttpOnly** (ver §5.2, é onde eu contesto o briefing).

### 2.7 Listagens: paginação e limites
- `page/pageSize` offset com teto (`pageSize` máx. 100, ordenação determinística `date DESC, id DESC`) — simples, cobre "usuário não sabe que existe", e é tudo que localhost pede.
- Cursor: certo para feeds infinitos/altíssima carga — aqui é YAGNI.
- Sem paginação nenhuma: recusado — payload ilimitado é o API4 do OWASP API Security Top 10 e é o trabalho ilimitado que o Google SRE Book chama de "handling overload".
- **Recomendo offset com teto + `limit` global; registro como ADR** para o dia que virar cloud.

## 3. Duvidas aos pares (listar; `maestri ask` só na mesa redonda)

1. **→ Vision**: A fronteira hexagonal fica num package único com regra de lint, ou você defende workspaces separados? E quem é o dono do "contrato entre camadas": o seu diagrama de fronteiras ou os meus contratos HTTP — para eu não desenhar fronteira em duplicata com você.
2. **→ Strange**: O schema guarda valor em **centavos (INTEGER)** e data em TEXT ISO-8601 com fuso explícito? E "orçamento × realizado" é consulta pronta em tempo de leitura ou agregação pré-computada no fechamento? Isso decide se meu endpoint de relatório é leitura pura ou dispara caso de uso.
3. **→ Spidey**: Confirma `amountCents: integer` no JSON (front formata "R$ 1.234,56") ou vocês pedem decimal string? E as listas precisam de paginação desde o dia 1, ou o GET completo resolve as 4 views do protótipo?
4. **→ Lex**: O que exatamente é "fechar o mês" — congela lançamentos do período, recalcula limites, ou só fecha a fatura do cartão? E lançamento já pago pode ser editado/excluído depois (isso define se meu `PUT /lancamentos/:id` é permitido ou devolve 409)?
5. **→ Thor**: No compose de dev, quem serve o quê — Vite na 5173 com proxy para a API na 3000, ou o Nest serve o build estático do Vue também em prod? Isso fixa origem, cookies e CORS do contrato de login que desenhei acima.

## 4. Fontes de mercado

- **NestJS Docs — Validation** (https://docs.nestjs.com/techniques/validation): `ValidationPipe` com `whitelist` / `forbidNonWhitelisted` / `transform`; e o `StandardSchemaValidationPipe` ("schemas already live outside of class-based DTOs"; "The same schemas can drive your OpenAPI document" no capítulo OpenAPI) — base da recomendação §2.3.
- **NestJS Docs — Pipes** (https://docs.nestjs.com/main/pipes): "when an exception is thrown in a Pipe, no controller method is subsequently executed … best-practice technique for validating data coming into the application from external sources at the system boundary" — a validação acontece antes do handler, na fronteira.
- **NestJS Docs — HTTP adapter / Performance** (https://docs.nestjs.com/faq/http-adapter e https://docs.nestjs.com/http/performance): "Nest provides a level of abstraction above these common Node.js frameworks (Express/Fastify)"; o próprio Nest é construído sobre adapter — prova de que tratar framework como detalhe de infraestrutura é o projeto do framework, não excêntrica minha.
- **OWASP Input Validation Cheat Sheet** (https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html): validar na fronteira, allowlist de formatos — base do 400-vs-409.
- **OWASP API Security Top 10 (2023)** — API4 *Unrestricted Resource Consumption* (limites/paginação) e API3 *Broken Object Level Authorization* (objeto pertence ao usuário? — vira guard pronto quando multiusuário chegar).
- **OWASP Session Management Cheat Sheet + Password Storage Cheat Sheet** (https://cheatsheetseries.owasp.org/cheatsheets/session/ e /password_storage/): cookie de sessão e senha com Argon2id — contrato do `POST /auth/login`.
- **Eric Evans, *Domain-Driven Design* (2003)**: camada de aplicação orquestra, o domínio não conhece o meio — camadas `domain/application/adapters` da §1.
- **Alistair Cockburn, *Hexagonal Architecture / Ports & Adapters* (2005)**: a aplicação fala com o mundo só por portas — base da §2.1-B (minha leitura, Vision é o dono da fronteira).
- **Martin Fowler, bliki *AnemicDomainModel* (2003)** (https://martinfowler.com/bliki/AnemicDomainModel.html): service com dados e lógica separados é anti-padrão — é exatamente o que evito ao não deixar regra no `*Service` do Nest.
- **12-factor, III Config e VII Backing Services** (https://12factor.net/en/backing-services): SQLite é backing service endereçável por config — troca para Postgres por variável de ambiente, sem tocar domínio.
- **Nygard/Cunningham, *Documenting Architecture Decisions* (2011)**: ADR para cada decisão de contrato desta rodada (dinheiro em centavos, cookie vs JWT, offset pagination, Express vs Fastify).
- **Google SRE Book — *Handling Overload*** (https://sre.google/sre-book/handling-overload/): limitar trabalho por requisição — teto de `pageSize` e timeouts na fronteira.
- **ThoughtWorks Technology Radar** — Vue.js no ring *Adopt* (maio de 2020, https://www.thoughtworks.com/radar): apoio histórico ao stack de front já fixo pelo usuário (nota: entry de 2020, o Radar atual pode não reafirmá-lo — apoio, não âncora).

## 5. Divergências com o contexto herdado (briefing)

1. **Texto contraditório sobre OFX na nota canvas.** A nota `Briefing- Análise e Plano` (canvas) ainda diz, no bloco "DECISÕES DA ENTREVISTA": *"Escopo MVP: COMPLETO — … e importação de extrato (OFX)"*, enquanto no mesmo corpo determina *"Importação OFX: DEFERIDA para fase 2 … OBRIGATÓRIO na spec: manter a porta de importação aberta"*. O espelho `$OUT/briefing.md` já corrigiu ("OFX adiado, ver abaixo"). **Peço correção da nota viva** para a consolidação não herdar a frase "COMPLETO". Não estou reabrindo o corte — reforço: OFX fora, porta (adaptador de entrada + `proveniencia` + dedup) dentro.
2. **"Prever evolução multiusuário sem criar dívida" vs. "single-user" (briefing, linha 23) é uma contradição prática.** Sem um ator de autenticação no contexto dos casos de uso desde o dia 1, migrar para multiusuário obriga a mexer em todo caso de uso, query e agregação — dívida sim. Minha conta: pagar 1 bit agora (guard autentica sessão e injeta um `Actor` na fronteira do application, hoje sempre o mesmo usuário fixo) custa uma linha por fluxo; depois custa todas. Se a mesa recusar, exijo que entre como **dívida consciente em ADR**, não como "sem dívida".
3. **A pauta acopla minhas entregas ao que ainda não existe.** Meus contratos dependem das regras do Lex (SPEC-PROD) e do modelo do Strange — se SPEC-TECH for escrita em paralelo, eu entrego endpoint inventado que depois muda. Proponho ordem na rodada 4: regras (Lex) → modelo (Strange) → contratos (eu), com meu esqueleto de módulos e política de validação entregues **como restrições** já na rodada 1 (este arquivo) para os dois montarem em cima.
4. **"Testes/CI fora da spec" — aceito o corte de testes, mas não o de artefato verificável.** Diz o briefing que "só não criar impedimento"; impedimento criado é spec de API em prosa, porque o front e o time futuro integram por chute. Exijo na SPEC-TECH um **`openapi.yaml` gerado** como entrega (é contrato, não é teste — não reabre nada). A prova mecânica do Orquestrador na etapa 7 inclusive fica impossível sem ele: não se verifica comando sem saída esperada.

## 6. Novidade (o que eu vi que o resumo não cobre)

- **Não existe backend de referência.** `server/index.ts` tem 33 linhas e só serve arquivos estáticos (`server/index.ts:9-33` — Express + `express.static` + fallback SPA, nenhuma rota de API); `shared/const.ts` tem 2 linhas. Zero contrato herdado: a API é 100% nova — bom (sem dívida), ruim (o único "contrato de domínio" do protótipo é um type de front).
- **Esse type de front é mais rico que o briefing.** `client/src/pages/Home.tsx:11` declara `status: "paid" | "pending" | "late"`, `recurring?: boolean` e `type: "income" | "expense"`. Três consequências não listadas no briefing: (a) **recorrência de lançamentos** existe no protótipo e aparece em 5 dos 10 mockados (`Home.tsx:22,24,26,28`) — é pergunta de escopo para Lex (instância? série? preview?) e decisão de contrato cara de mudar depois; (b) status `late` é **derivado de data vs. "hoje"** — o domínio precisa de uma porta `Clock`, `new Date()` solto no serviço quebra testabilidade e fechamento de mês (detalhe de hexagonal que ninguém cotou); (c) os mocks usam `amount: number` com `94.8` (`Home.tsx:24`) — float, reforça a recusa da §2.5.
- **Cartão de crédito tem ciclo de vida próprio que o briefing não nomeia.** O protótipo mostra "Faturas em aberto … 2 ativas" (`Home.tsx:163`), distinto do "fechamento mensal" da pauta: fatura aberta/fechada/paga é outro agregado com transições (`POST /faturas/:id/pagar`). Se ninguém nomear isso, o "fechamento mensal" vai absorver a fatura por acidente e a API vira um endpoint gigante.
- **A view "Metas e limites" do protótipo traz junto o corte.** `Home.tsx:10` e `:17` misturam "metas" (cortadas) e "limites" (dentro, via orçamento × realizado) na mesma tela e até o mock tem `goals` (`Home.tsx:45`, `:165`). Não estou reabrindo o corte: só sinalizo que a SPEC-UI vai herdar uma tela com metade removida — no backend, garantir que **nenhum endpoint `/metas` sobreviva** à especificação.
- **Os agregados do protótipo são recalculados no cliente** (`useMemo` somando lançamentos em `Home.tsx:93`). O back não pode copiar isso: relatório/gráfico tem que ser agregação pronta do servidor (`GET /relatorios/resumo?mes=`), senão o front volta a somar R$ em float no navegador e todo gráfico herda o erro da §2.5.
- **O modal de novo lançamento** (`Home.tsx:170`) digita valor como texto "0,00" com `inputMode="decimal"` e prefixo "R$" — confirma: a **digitação** pt-BR é responsabilidade do front (parse "1.234,56"), o **contrato** aceita inteiro. Isso já responde de passagem uma das dúvidas que eu teria para Spidey.
