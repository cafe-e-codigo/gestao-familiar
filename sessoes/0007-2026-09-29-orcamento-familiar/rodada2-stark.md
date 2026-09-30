# RODADA 2 — Stark (Conselho Backend) — Mesa Redonda — Sessão 0007

`$OUT/rodada2-stark.md` · Orçamento Familiar MVP · complementa `rodada1-stark.md`.

---

## 0. Status dos envios (maestri ask — uma pergunta por vez)

| Para | Assunto | Envio | Status |
|---|---|---|---|
| Vision | regra de fronteira como item da SPEC-TECH (dúvida 2 dele) | `maestri ask "Vision"` | **RESPONDIDA** — registrada por Vision em `rodada2-vision.md:15` e `:172` |
| Thor | pré-requisitos (a) PORT/HOST env (b) SIGTERM (c) `/healthz` (dúvida 2 dele) | 1º envio expirou; reenvio `maestri ask "Thor"` | **RESPONDIDA** — registrada por Thor em `rodada2-thor.md:15` |
| Spidey | contrato de corpo de erro + confirmações 5/6/8 (dúvida 7 dele) | `maestri ask "Spidey"` | **RESPONDIDA** — incorporada em `rodada2-spidey.md:64-78` |
| Lex | auth/endpoints/transferência (dúvida dele) + minha pergunta sobre edição de pago | `maestri ask "Lex"` | **RESPONDIDA por mensagem direta + `rodada2-lex.md:26-27`** |
| Strange | fatura: opção (a) sem tabela no P0 | resposta na mesa (registrada por ele) | **RESPONDIDA** — `rodada2-strange.md:47` |

**Nenhuma dúvida minha ficou ABERTA.** A mesa redonda fechou as 5 dúvidas da minha rodada 1 e as 6 perguntas recebidas.

---

## 1. Dúvidas resolvidas (com fonte)

1. **→ Vision (fronteira / dono do contrato — `rodada1-stark.md:65`) — RESPONDIDA.** Package único com regra de lint = T1-B do Vision, idêntica ao meu §2.1-B; workspaces só como evolução se houver segundo consumidor (`rodada2-vision.md:14`, `:51-61`). Divisão de donos fixada: **matriz de fronteiras (quem importa quem, nomes das pastas) = Vision; contrato HTTP (rotas, status, schemas Zod, `openapi.yaml`) = Stark** — com 2 restrições que aceito: DTO de fronteira nunca é entidade (mapeador na borda) e todo schema que vira endpoint vira linha do `openapi.yaml` (`rodada2-vision.md:61`). DDL/índices = Strange. Minha dúvida 2 do Vision (item explícito na SPEC-TECH) — **respondida: SIM, `eslint.config.mjs` + comando `pnpm arch:check`** (`rodada2-vision.md:15`).
2. **→ Strange (centavos / data / relatório — `rodada1-stark.md:66`) — RESPONDIDA.** `INTEGER` centavos; `data TEXT 'YYYY-MM-DD'` **sem fuso** (dia de calendário pt-BR; UTC só em `criado_em/atualizado_em`); orçamento×realizado = leitura pura com índice `(categoria_id, data)` + `EXPLAIN QUERY PLAN` — meu endpoint de relatório não dispara caso de uso (`rodada1-strange.md:71`, `rodada2-strange.md:16-23`). **Resolvo aqui a ressalva dele (`rodada2-strange.md:58`): ACEITO `data` sem fuso** — minha formulação "ISO-8601 com fuso explícito" da dúvida era pergunta, não exigência; o dia não pode depender do leitor. Não vai para a Sala de Confronto.
3. **→ Spidey (centavos / paginação — `rodada1-stark.md:67`) — RESPONDIDA.** `amountCents: integer` confirmado (formatação via `Intl.NumberFormat('pt-BR')`, zero `parseFloat`, `rodada2-spidey.md:66`); paginação offset com teto **desde já** no contrato, UI do MVP `pageSize=100` + "Carregar mais" sem scroll infinito (WCAG 2.4.3/3.2, `rodada2-spidey.md:68-69`).
4. **→ Lex (fechar o mês / edição de pago — `rodada1-stark.md:68`) — RESPONDIDA E FECHADA.** (a) Fechar o mês = **item aberto do usuário (R6)**; até lá `POST /meses/:ano-mes/fechar` fica **fora de P0 e P1**; fatura é ciclo próprio, não entra no fechamento (`rodada2-lex.md:26`). (b) **409 aceito pelas duas pontas**: `PUT`/`DELETE` em lançamento pago devolvem 409 exigindo `desfazer-pagamento` antes, com `detail` acionável em RFC 9457; após desfazer, edição normal com recálculo (R3); regra vira **R2-amend na SPEC-PROD** (`rodada2-lex.md:27`, mensagem direta do Lex).
5. **→ Thor (quem serve o quê — `rodada1-stark.md:69`) — RESPONDIDA.** Dev: Vite na 5173 com `server.proxy['/api']` → Nest (mesma origem, **zero CORS**); prod-like: nginx serve o build e faz proxy de `/api` → `api:3000` — opção C2 (`rodada1-thor.md:32`) confirmada (`rodada2-thor.md:43-51`), e o front trabalha com `baseURL` relativa (`rodada2-spidey.md:82`). Meu contrato de login (cookie, mesma origem) fecha sem ajuste.

---

## 2. Respostas dadas aos pares

### → Lex (pergunta dele, `rodada1-lex.md:58`)
- **Auth = P0** (walking skeleton começa por login — `rodada1-lex.md:53`; guard desde a 1ª fatia). Endpoints `POST /auth/login`, `GET /auth/sessao`, `POST /auth/logout`, cookie HttpOnly server-side (alinhado à R8, `rodada1-lex.md:50`).
- **Endpoints P0**: `/auth/*` · `/categorias` CRUD · `/contas` CRUD + saldo inicial · `/lancamentos` CRUD + `POST /lancamentos/:id/pagar` e `/:id/desfazer-pagamento` (pagar é pré-requisito da R1-P0) · `GET /contas` devolve disponível+projetado · `GET /relatorios/resumo?mes=` para os 4 cards. **Ressalva do Lex aceita** (`rodada2-lex.md:11`): resumo no P0 = só os 4 números; gráficos/relatórios = P1.
- **Transferência**: `tipo ∈ {entrada, saida, transferência}` no contrato e no enum do OpenAPI desde o P0 (peso ~0 — schema já modelado por Strange, `rodada1-strange.md:31-33`); UI em P1. Confirmado por Lex (`rodada2-lex.md:11`).
- **Devolutiva de pergunta minha**: edição/exclusão de pago = 409 (ver §1.4).

### → Vision (perguntas dele, `rodada1-vision.md:115-121`)
- **SIM, composition root única**: `@Injectable()` e tokens de DI só fora do núcleo (`main.ts`/`app.module.ts`/adaptadores); controllers finos = parse do DTO → caso de uso → retorno. **Dono do DTO de entrada = meu, em Zod** (`src/contracts/` + `StandardSchemaValidationPipe` — `rodada1-stark.md:37-38`); invariantes continuam em código puro.
- **SIM, regra de fronteira como ITEM EXPLÍCITO da SPEC-TECH**: `eslint.config.mjs` (`eslint-plugin-boundaries` ou `import/no-restricted-paths`) proibindo `domain/` e `application/` de importar `adapters/`, `@nestjs/*`, `class-validator`, driver de BD + comando **`pnpm arch:check`** (`eslint --max-warnings 0`, exit 1 em violação). É artefato de spec, não infra — o time liga no CI quando quiser. **Isso responde a D8 do Vision** (`rodada2-vision.md:149-151`): não entra CI na spec, entram config nomeada + comando — e retiro a formulação infeliz do meu `rodada1-stark.md:20` ("regra rodando no CI desde o primeiro commit"), que contradizia `briefing.md:26`.

### → Spidey (perguntas dele 5-8, `rodada1-spidey.md:147-150`)
- **(5) SIM, `/api/docs`** com `openapi.yaml` versionado gerado na build do backend (dono: Stark — `rodada2-spidey.md:58`); client gerado é o caminho, fallback `http.ts` tipado se o gerador não fechar.
- **(6) Cookie HttpOnly server-side, `SameSite=Lax`** — converge com a T7 dele; `credentials:'include'`; `401` → `/login`.
- **(7) Corpo de erro = RFC 9457 `application/problem+json`** em todo não-2xx, `ExceptionFilter` global: `{type, title (fixa pt-BR), status, detail (pt-BR), instance, errors?: [{field, message}]}`; branch **só por `status` + `type`** — `400 /problems/validation-error` (render campo-a-campo), `401 /problems/unauthenticated`, `404 /problems/not-found`, `409 /problems/conflict`, `422 /problems/domain-rule`, `5xx /problems/internal-error` (detail genérico, nunca stacktrace — OWASP); sucesso = JSON de recurso puro. Recusei o corpo default do Nest (formato interno, `message: string|string[]` instável, acopla o front ao framework). Incorporado por Spidey em `rodada2-spidey.md:71-78`. **Paginação**: offset `?page&pageSize` (máx 100) + `{itens, total, page, pageSize}`, ordem `data DESC, id DESC`.
- **(8) Formatos**: `amountCents: integer` · `data: "YYYY-MM-DD"` sem fuso · `criado_em/atualizado_em` ISO-8601 UTC `...Z` (formatado com `timeZone:'UTC'`, nunca usados como filtro de competência — `rodada2-spidey.md:86-89`).

### → Strange (pergunta dele, `rodada2-strange.md:47`)
- **Opção (a): sem tabela `fatura` no P0.** Pagamento de fatura no P0 = `POST /lancamentos` com `tipo=transferência` (R5, `rodada1-lex.md:47`); idempotência por `chave_dedup = 'fatura:{conta_id}:{competência}'` sobre o índice parcial único dele (`rodada1-strange.md:64`); tabela entra em P1 via expand–migrate–contract sem mudar a URL do comando futuro.
- **Retiro do meu contrato** `POST /faturas/:id/pagar` da `rodada1-stark.md:43` — versão atual: **`POST /contas/:id/faturas/:competencia/pagar`, P1**, junto com a UI de faturas (Lex põe cartão em P1, `rodada1-lex.md:22`). Atenção: Lex ainda cita a URL antiga em `rodada2-lex.md:26` — divergência só de forma, não de regra.

### → Thor (pergunta dele, `rodada1-thor.md:48`)
- **(a) SIM** — `PORT`/`HOST` só de env (`process.env.PORT ?? 3000`, `HOST ?? '0.0.0.0'` para o healthcheck alcançar dentro do container), defaults no `.env.example` (12-factor III/VII).
- **(b) SIM** — `enableShutdownHooks()`; SIGTERM → `app.close()` fecha adapter e conexões, `exit 0` dentro do `stop_grace_period` (12-factor IX).
- **(c) SIM** — `GET /healthz` sem auth, fora do prefixo `/api`, fora de caso de uso (adaptador de infra — restrição do Vision, `rodada2-vision.md:106`); `SELECT 1` **pela porta do repositório** (driver nunca importado no controller); 200 `{status:'ok',db:'up'}` / 503 `{status:'degraded',db:'down'}`. **Entra no `openapi.yaml`** com `security: []` e tag `infra`. **Aceito o delta do Thor** (`rodada2-thor.md:63-65`): readiness passa a rodar também `PRAGMA foreign_keys` (reaproveita o assert do adaptador do Strange) — custo ~0, captura conexão sem FK ativa.

---

## 3. Contratos fechados nesta rodada (delta da SPEC-TECH)

- **Fonte única do contrato (fecha a fricção T4-A × T4-B):** os **schemas Zod em `src/contracts/`** são a fonte; `openapi.yaml` é **artefato gerado** na build do backend (nunca escrito à mão, versionado); o front importa **só tipos** (`import type`, `z.infer`) do pacote compartilhado `contracts/` no loop de dev — é a exceção "só `packages/contracts`" que eu pré-autorizei em `rodada1-stark.md:28`. Gerar client do `openapi.yaml` é a porta de saída quando front/back se separarem (ADR). **Proibido: tipos escritos à mão dos dois lados** (opção C recusada por Vision `rodada2-vision.md:18` e Spidey `rodada2-spidey.md:101`). Onde a frase do Vision "OpenAPI como fonte única" (`rodada2-vision.md:18`) se lê ao pé da letra, corrijo: fonte = Zod, OpenAPI = projeção gerada — artefato gerado não pode ser fonte.
- **Escopo do resumo P0** (ressalva do Lex, `rodada2-lex.md:11`): `GET /relatorios/resumo?mes=AAAA-MM` → `{saldo: {disponivel, projetado}, entradas, saidas, margem}` — base **R1 (pago)** para saldo, base **comprometido (pago+pendente)** para entradas/saídas do mês (R4 fixada pelo Lex, `rodada2-strange.md:48`), subtotal pago devolvido via `FILTER (WHERE pago_em IS NOT NULL)`.
- **409 com `detail` acionável** (`/problems/conflict`): mensagem padrão "Lançamento pago não pode ser editado — desfaça o pagamento primeiro"; o front transforma em botão (fluxo desfazer → editar → pagar), não toast morto. `POST /meses/:ano-mes/fechar` fica documentado mas **fora de P0/P1** até a decisão de R6.
- **`pnpm arch:check`** e **`GET /healthz` + `/healthz/ready`** entram na SPEC-TECH como itens com config nomeada e comando de verificação — mesmo com testes/CI fora da spec (`briefing.md:26`).

---

## 4. Divergências mantidas (com o contexto herdado)

1. **Nota viva do canvas desatualizada sobre OFX — MANTIDA (`rodada1-stark.md:89`).** Linha 17 do canvas ainda lista "importação de extrato (OFX)" no "Escopo MVP: COMPLETO", contradizendo o adiamento. Endossada por Vision (`rodada2-vision.md:147`), Strange (`rodada1-strange.md:93`) e Lex (`rodada2-lex.md:46`): correção é do orquestrador, antes da consolidação. Não reabre o corte — reforça: OFX fora, colunas/índice de dedup dentro (P0).
2. **"Prever evolução multiusuário sem criar dívida" — ENCERRADA a ambiguidade (`rodada1-stark.md:90`).** A mesa escolheu: `usuario_id NOT NULL` desde a migração 1 (`rodada1-strange.md:24`), dono como parâmetro de porta (Vision T6, D4 fechada em `rodada2-vision.md`) + Lex R9. Do meu lado permanece como item de spec: **`Actor` injetado na fronteira do application pelo guard** — o que a torna decisão paga, não dívida consciente. Nada a escalar ao usuário.
3. **Ordem da SPEC-TECH (regras → modelo → contratos) — MANTIDA (`rodada1-stark.md:91`), parcialmente satisfeita.** A mesa redonda entregou exatamente essa ordem de fato (regras do Lex fechadas antes dos meus endpoints finais). Sigo exigindo que meus contratos finais sejam escritos depois do congelamento da SPEC-PROD, e registro quem integra: **SPEC-TECH é do Vision** (D6 corrigida por ele, `rodada2-thor.md:14` — "endpoints/DTO/openapi.yaml = Stark; DDL = Strange; fronteiras e ADRs = Vision; infra = Thor").
4. **`openapi.yaml` como artefato verificável — MANTIDA E REFORÇADA (`rodada1-stark.md:92`).** Endossada por Lex (`rodada2-lex.md:45`), Vision (2 restrições, `rodada2-vision.md:61`), Spidey (geração no backend, `rodada2-spidey.md:58`) e Thor (`/healthz` documentado dentro do yaml). Sem ele, a prova mecânica da etapa 7 do briefing não se faz.
5. **NOVA — fonte única do contrato x duas leituras em circulação.** Vision escreveu "OpenAPI como fonte única, front consome tipos gerados" (`rodada2-vision.md:18`); Spidey planeja "tipos importados do pacote compartilhado, sem geração no front" (`rodada2-spidey.md:56-59`). Minha síntese na §3 resolve sem duplicidade de fonte (Zod = fonte; yaml = artefato; tipos = `z.infer`). **Se algum dos dois recusar a síntese, vira item para a Sala de Confronto** — é a única fronteira de contrato ainda não assinada pelos dois lados.
