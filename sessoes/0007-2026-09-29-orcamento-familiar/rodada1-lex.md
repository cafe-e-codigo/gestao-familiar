# Rodada 1 — Lex Luthor (Produto/Negócio)
Sessão 0007 — Orçamento Familiar MVP. Escopo, regras de negócio, corte P0/P1 (vertical) e custo do que entra.

## 1. Posição

Escopo completo do usuário fica — mas **corto por fatia vertical, não por feature achatada**: o P0 é o walking skeleton login → categoria → conta → lançamento → saldo rodando ponta a ponta (tela que o usuário real usa no dia 1), e orçamento/estados/cartão/relatórios entram depois em P1, fechamento mensal e recorrência automática em P2. "Lanço metade?": **sim, o P0 já é um produto usável** — registra o mês inteiro e mostra saldo —; o resto paga depois, quando o uso provar. Os dois maiores buracos de custo hoje não são features, são **regras não decididas**: (a) saldo x lançamentos pendentes, (b) o que significa "fechamento mensal" — ambiguidade custa mais que feature; sem decidir, a spec obriga retrabalho. **LACUNA declarada**: não existem números medidos (baseline de time, volume de lançamentos, contagem final de telas) — todo custo abaixo é tamanho relativo, não dias.

### Custo do que entra (tamanho relativo; número absoluto = LACUNA)

| Item | Tamanho | Por que custa | Fatiamento |
|---|---|---|---|
| Auth local (usuário+senha, sessão) | **M** | hash de senha, ciclo de sessão, guard no front (single-user ainda exige porta fechada) | P0 |
| CRUD Categoria + seed inicial | **S** | dado base; seed barato e alto valor (protótipo já modela categorias fixas — `Home.tsx:37-43`) | P0 |
| CRUD Conta + saldo inicial | **S** | sem conta, saldo mente | P0 |
| CRUD Lançamento (com **data editável**) | **M** | modal do referencial grava data fixa (`Home.tsx:110`) — regra nova, campo novo | P0 |
| Saldo derivado por conta + total | **M** | exige UMA fórmula única (ver R1) e consulta transacional; barato se decidido antes, caro se remendado | P0 |
| Visão geral sem gráfico (cards entradas/saídas/saldo) | **M** | referencial calcula total de transações (`Home.tsx:93`), saldo é hardcoded (`Home.tsx:144`) | P0 |
| Estados pago/pendente/atrasado + "a vencer" | **M** | máquina de estados + regra de atraso (relógio de domínio) | P1 |
| Orçamento por categoria × realizado (limite) | **M** | agregação mensal por categoria + alerta de estouro; sem bloqueio | P1 |
| Busca e filtros | **S** | já esboçados no referencial (`Home.tsx:87-91`) | P1 |
| Gráficos/relatórios (mapa de gastos, evolução) | **M–L** | componente de gráfico + séries por mês; só depois que dados reais existem | P1 |
| Cartão de crédito + fatura | **L** | regra de fatura (fecha/abre, pagamento de fatura ≠ despesa) — a feature mais cara do escopo | P1 |
| Fechamento mensal | **L** | congelamento de mês, regra de reabertura, auditabilidade — **significado não decidido (ver §5)** | P2 |
| Recorrência automática (gerar lançamentos) | **L** | backfill, idempotência, "por que pula mês" — protótipo só tem flag visual (`Home.tsx:11`, `:22`) | P2 (candidato a corte honesto na fase 2) |
| Transferência entre contas | **M** | **tipar já no P0** (entrada/saída/transferência): retroagir tipo depois é retrabalho de dado | P0 (regra), P1 (UI) |

ROI: P0 é o único fatiamento que gera uso real imediato; P1 paga o "por que eu abro o app"; P2 é mantido porque o usuário pediu, mas entra por último — se o prazo apertar, P2 é o que eu escalono, nunca o P0.

## 2. Trade-offs

| Opção | Pros | Contras |
|---|---|---|
| **A. Big-bang: tudo do escopo completo de uma vez** | Entrega "completa" numa única data; spec única sem prioridade | Sem feedback até o fim; erro de regra (saldo/fatura) retrabalha tudo; risco concentrado; prazo imprevisível sem baseline |
| **B. Corte vertical P0→P1→P2 (walking skeleton)** | Cada fatia é usável e testável de ponta a ponta; regras duras (saldo, tipo de lançamento) decididas cedo e barato; escopo total preservado, só ordenado | Data final do "completo" escorrega para a direita; disciplina de não pular para P1 antes do P0 fechar |
| **C. Corte horizontal (só telas de lançamento, sem conta/saldo)** | Aparece rápido a UI do referencial | Saldo e "entradas/saídas" viram número decorativo (ex.: `money(7850)` em `Home.tsx:144`); produto não resolve o problema central — rejeito |
| **D. Enxugar escopo (cortar fechamento mensal e/ou cartão)** | Corte real de 2 itens L; prazo cai visivelmente | Reabre decisão do usuário ("escopo COMPLETO", metas e OFX já são os cortes) — **só levo ao usuário se o confronto mostrar custo desproporcional** |
| **E. Recorrência automática desde o P0** | Conforto do usuário | Backfill/idempotência no coração do P0 atrasa a primeira fatia; rejeito — P2 |

Recomendo **B**, com R1–R6 (abaixo) fechadas **antes** de qualquer tela. Não sacrifico qualidade do domínio por prazo: o que aceito sacrificar é **data do "completo" (P2 escorrega)**, não a correção do saldo — saldo errado destrói a confiança no produto e não tem conserto barato.

### Regras de negócio do MVP (P0 = obrigatórias, as demais marcadas)

- **R1 — Saldo (P0):** saldo de conta = saldo inicial + Σ entradas **pago** − Σ saídas **pago**; pendentes aparecem só em "a vencer"/saldo projetado. **Recomendo dois números** (disponível × projetado): custa pouco a mais e mata a ambiguidade que o próprio referencial tem — o protótipo soma pago e pendente junto em `Home.tsx:93`.
- **R2 — Lançamento (P0):** valor > 0; tipo ∈ {entrada, saída, transferência}; conta obrigatória; categoria obrigatória com default "Outros" (`Home.tsx:84`); data obrigatória e editável; não existe lançamento "sem conta".
- **R3 — Exclusão (P0):** excluir lançamento recalcula saldo (saldo é derivado, nunca coluna espelho de duas fontes — evita dual-write).
- **R4 — Orçamento × realizado (P1):** limite por categoria no mês corrente; realizado = Σ despesas da categoria no mês; estouro **alerta, não bloqueia**; limite opcional (sem limite = fora do orçamento, não erro).
- **R5 — Cartão de crédito (P1):** conta-cartão com fatura mensal; compra é lançamento na data da compra; **pagamento de fatura é transferência, não despesa** (senão contabiliza em dobro no orçamento); parcelamento **fora do MVP** (não está no briefing — corte, não reabrir).
- **R6 — Fechamento mensal (P2, regra a fechar):** recomendo = **congelamento opcional** do mês (edit/create bloqueados, com reabertura explícita) + relatório do mês fechado. Se for só "relatório mensal", custo cai de L para M. Depende da resposta do usuário (ver §5).
- **R7 — Recorrência (P2):** no MVP, flag visual/marcador (`Home.tsx:11`), geração manual; automática é fase 2.
- **R8 — Login (P0):** single-user, primeira execução cria o usuário local; sessão com expiração curta (o referencial usa cookie de 1 ano — `shared/const.ts:2`; não replico).
- **R9 — Multiusuário futuro:** entidade "dono" prevista no modelo desde o P0, sem UI de troca de usuário (sem dívida, sem escopo).

Fluxos P0 (mínimos, em ordem): **setup** (criar usuário → criar 1ª conta → ver seed de categorias) · **registrar** (novo lançamento → aparece na lista → saldo muda) · **acompanhar** (visão geral: entradas, saídas, saldo por conta) · **revisar** (buscar/filtrar lançamentos do mês).

## 3. Dúvidas aos pares (listadas; `maestri ask` na rodada 2)

- **Vision (arquitetura):** para o P0, quantos adaptadores/portas mínimos fecham o círculo (HTTP + SQLite) sem abrir a porta de importação OFX — o adaptador de entrada fica como stub vazio ou como contrato sem implementação?
- **Stark (backend):** o P0 fecha com quais endpoints (CRUD cat/conta/lanc + saldo) e auth no P0 ou P1? A tipagem de lançamento (entrada/saída/transferência) desde o dia 1 pesa onde?
- **Spidey (frontend):** a view "Metas e limites" do referencial (`Home.tsx:17`, `:45-49`) vira "Orçamento por categoria" no P1 ou some do menu até lá? E a Visão geral do P0 fica só com os 4 cards sem gráfico?
- **Strange (dados):** saldo é consulta derivada (minha recomendação em R1) ou coluna cacheada? Existe coluna de dono desde o dia 1 no schema para o multiusuário futuro?
- **Thor (SRE):** quantos serviços no compose do P0 (api + web + db)? Dev fora do container facilita ou quebra a prova do "dá para subir com um comando"?
- **Nick Fury (orquestrador):** "escopo COMPLETO" é sequência (P0/P1/P2 como proponho) ou o usuário espera tudo na mesma data de entrega? E R6 (fechamento mensal) posso levar ao usuário como decisão pendente no relatório?

## 4. Fontes de mercado

- **Eric Evans — Domain-Driven Design (Addison-Wesley, 2003):** modelo de domínio e linguagem ubíqua antes de tela/endpoint; regras (saldo, fatura) vivem no domínio, não em service anêmico.
- **Jeff Patton, David Hussman — User Story Mapping (O'Reilly, 2014):** mapa de releases e walking skeleton — base do corte vertical P0/P1/P2 aqui.
- **Martin Fowler — bliki "YAGNI" (martinfowler.com/bliki/Yagni.html):** recorrência automática e parcelamento não entram sem demanda comprovada.
- **Martin Fowler — bliki "AnemicDomainModel" (martinfowler.com/bliki/AnemicDomainModel.html):** saldo/orçamento como regra do modelo, não como cálulo espalhado em controller (alinha com o hexagonal do briefing).
- **Eric Ries — The Lean Startup (Crown Business, 2011):** MVP é instrumento de medição, não versão barata — o P0 precisa ser usado para valer.
- **OWASP Password Storage Cheat Sheet (cheatsheetseries.owasp.org):** login local com Argon2id/bcrypt e sem senha em log — custo da R8, sem inventar IdP.
- **Steve McConnell — Software Estimation: Demystifying the Black Art (Microsoft Press, 2006):** sem baseline e sem escopo detalhado, estimativa numérica é ficção — sustenta minha LACUNA de número absoluto.

## 5. Divergências com o contexto herdado (briefing)

1. **"Escopo MVP: COMPLETO" sem definir fechamento mensal** (`briefing.md:22`): congelar mês (regra de bloqueio + reabertura = custo L) ou só relatório mensal (custo M)? Contesto a redação, não a decisão — sem fechar essa palavra, SPEC-PROD e SPEC-TECH divergem e o confronto cobra depois.
2. **Saldo não aparece como regra em lugar nenhum do briefing**, só como métrica no referencial (`Home.tsx:144`) — e o próprio protótipo é inconsistente (soma pago+pendente em `Home.tsx:93`, saldo fixo em `money(7850)`). Sem R1 decidida, o P0 não fecha ponta a ponta.
3. **Briefing manda "extrair regras implícitas do referencial" sem lista negra** (`briefing.md:37`): o referencial tem "Insight do mês 18%" (`Home.tsx:121`) e "última sincronização Hoje, 09:12" (`Home.tsx:163`) — ficções de mock. Se SPEC-UI puxar isso como regra implícita, entra escopo de analytics/integração que não existe e já foi cortado (OFX). Divisão proposta: **regras de negócio do referencial = Lex; visual/layout = Spidey**.
4. **Referencial tem estados de lançamento e recorrência (`Home.tsx:11`), briefing não menciona** (`briefing.md:22`): escopo listado × "regras implícitas" se contradizem. Classifico: estados = P1 (entra), recorrência automática = P2/candidata a corte (flag visual fica).
5. **"Testes/CI fora da spec — só não criar impedimento"** (`briefing.md:26`): aceito a decisão, mas registro o risco em cima da minha mesa: sem ao menos exigir domínio puro sem dependência de framework (já pedido pela diretriz 4), regressão de saldo vira retrabalho caro. Não é pedido para reabrir CI; é pedido para a spec não proibir o piso mínimo.

## 6. Novidade (fora do resumo do briefing)

- **Modal do referencial não tem campo de data** — o lançamento nasce com data fixa `"28/08/2026"` (`Home.tsx:110`): se SPEC-UI copiar o layout sem notar, cai bug de produto (lançar mês anterior impossível). Custo S, mas é obrigatório no P0.
- **Seletor de mês é mock** (Agosto/Julho/Setembro fixos, `Home.tsx:127`) e **saldo/meses hardcoded** — "selecionar mês" é funcionalidade real (escopo P1, muda a Visão geral), não decoração.
- **"Conectar conta" e "Faturas em aberto" com sync** (`Home.tsx:163`): sem OFX/bank integration, isso é botão-mentira — SPEC-UI deve esconder ou desabilitar, não prometer conexão.
- **Cookie de sessão de 1 ano** no referencial (`shared/const.ts:2`): decisão de produto — em localhost single-user eu corto para sessão curta com renovação (R8).
- **Seed de categorias e 1ª conta** não estão em nenhum documento: o protótipo já nasce com dados (`Home.tsx:20-43`); o produto real precisa de onboarding mínimo (setup do usuário → 1ª conta → seed) — é fluxo P0, senão o usuário abre o app vazio.
- **Nav "Metas e limites"** (`Home.tsx:17`) sobrevive às metas cortadas: a view "goals" (`Home.tsx:45-49`) precisa de destino (renomear para limites/orçamento no P1 ou sair do menu) — decisão de produto para a SPEC-UI.
