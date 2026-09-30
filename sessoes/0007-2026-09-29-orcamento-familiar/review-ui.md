# review-ui.md — Verificação da SPEC-UI (sessão 0007)

**Revisor:** Lex Luthor (Produto/Negócio) · alvo: `/home/jose-avell/Projetos/OGrandeConselho/orcamento-familiar/specs/SPEC-UI.md` (arquivo lido por inteiro, 429 linhas, versão de 29/09 04:23).
**Base de comparação:** `specs/SPEC-PROD.md` (dono Lex), `specs/SPEC-TECH.md` (dono Vision/Stark/Strange/Thor), nota "Sala de Confronto", `briefing.md`, referencial `Home.tsx`/`index.css`.

## VEREDICTO: APROVADO COM CORRECOES

A spec é boa: cobre as 4 views do referencial, honra os 4 vereditos recebidos por mim, preserva paleta/estilo com citação linha a linha e mantém HeroIcons como lib única. As 3 correções abaixo são de **consistência entre specs** (critério `briefing.md:47`) e de **cobertura do P1** — nenhuma mexe no P0.

---

## 1. Checklist

### (1) Mapa de telas/menus — ✅ PASSA (com ressalva na correção C1)

- 4 views do referencial cobertas: Visão geral → `/visao-geral` (`SPEC-UI.md:67`, `Home.tsx:143-145`); Lançamentos → `/lancamentos` (`SPEC-UI.md:68`, `Home.tsx:151-161`); Contas e cartões → `/contas` (`SPEC-UI.md:69`, `Home.tsx:163`); Metas e limites → `/limites` **redesenhada, P1** (`SPEC-UI.md:71`, `Home.tsx:165`).
- Rotas P0/P1/P2 que defini em SPEC-PROD §4 todas presentes (`SPEC-UI.md:66-74`): `/login`, `/visao-geral`, `/lancamentos`, `/contas`, `/categorias` (P0); `/limites`, `/relatorios` (P1); `/fechamentos` (P2).
- **`/limites` fora do P0:** correção pós-confronto explícita e cita o veredito Vision→Lex A2 (`SPEC-UI.md:79`); critério de aceite 1 repete (`SPEC-UI.md:401`); menu P0 = só 4 itens (`SPEC-UI.md:95-98`).
- **Sem metas:** corte registrado (`SPEC-UI.md:200`, `briefing.md:29`); `target→flag` com justificativa (`SPEC-UI.md:245`); `/limites` "sem metas, sem aporte automático, sem Limite inteligente parcial" (`SPEC-UI.md:142`).
- Ressalva: há **uma rota a mais** que eu não defini — `/configuracoes` (`SPEC-UI.md:73,101,144`) → **correção C1**.

### (2) HeroIcons como lib única — ✅ PASSA

- Único "lucide" do documento é a **tabela de tradução** lucide → HeroIcons (`SPEC-UI.md:241-246`), cuja fonte é o referencial React (não é dependência da spec).
- Regra explícita: `@heroicons/vue/24/outline` via `icons.ts`, "zero registro global, zero lib de ícone adicional" (`SPEC-UI.md:56,239`); premissa herdada `briefing.md:32` (`SPEC-UI.md:18`); critério de aceite de tree-shaking (`SPEC-UI.md:358`).
- **Nenhum rastro de FontAwesome** (grep negativo no arquivo) e nenhuma outra lib de ícone; lib de chart também zero (`SPEC-UI.md:234`).

### (3) Vereditos da Sala incorporados — ✅ PASSA (com ressalva na correção C2)

- **Tabela `code` → ação / RFC 9457:** §7 integral (`SPEC-UI.md:318-338`) — enum fechado no Zod compartilhado, `code` opcional com default por `type`, nunca parse de `detail`, `lancamento-pago` → botão "Desfazer pagamento" (`SPEC-UI.md:329`), `ja-configurado` (`:331`), `mes-fechado` condicionado a R6 (`:332`), 422 na mesma tabela (`:334`). Espelha SPEC-TECH:581,588 e Sala:26.
- **Parâmetro `?m=`:** §5.4 (`SPEC-UI.md:281-286`) — regex `^(20\d{2})-(0[1-9]|1[0-2])$` do veredito (`:284`), `/contas` e `/login` imunes (`:283`), **P0: lista de `/lancamentos` sem `?m=`**, m escopa só os cards, pacote filtro+salto+seletor = P1 (`:286`) — idêntico ao meu SPEC-PROD §2.4 e batido com SPEC-TECH:547.
- **Invalidação das 3 leituras:** INV-UI-1 nomeada (`SPEC-UI.md:273-279`) — escopo {lista, resumo, contas} (`:275`), re-fetch nunca replay (`:276`), rollback por snapshot (`:277`), 401 com form aberto sem redirect (`:278`), gatilho >4 superfícies → ADR (`:279`). Sala:28.
- **`/auth/status`:** fluxo de setup (`SPEC-UI.md:108,116`), store `session` (`:263`), 409 `ja-configurado` (`:331`) — Sala:24, bate com SPEC-TECH:601-602,654.
- Também verificados: alerta global de atrasados com `atrasadoCents`/`atrasadoDesde` (`:121` = Sala:17), `chave_dedup` fora do input (`:293` = Sala:23), contrato de tipos `contracts/` com `import type` (`:53,291` = Sala:19), G1 do card "Próximos vencimentos" com fallback (`:389` = Sala:22,25).

### (4) Paleta/estilo preservados — ✅ PASSA

- Tokens porte literal de `index.css:6-27` com linha por linha (`SPEC-UI.md:156-165`).
- Cores semânticas das views: `Home.tsx:56,57,69,144,160,163` (`SPEC-UI.md:167`); cores de categoria `Home.tsx:38-42` (`:167`).
- Neobrutalismo: `.nb-panel/.nb-button/.nb-chip/.paper-grid/.grain/.animate-rise/prefers-reduced-motion` = `index.css:67-79` (`SPEC-UI.md:173-179`).
- Tipografia Space Grotesk/DM Sans/IBM Plex Mono = `Home.tsx:59,51,144,148,160,163` + `index.css:51,64-66` (`SPEC-UI.md:183-186`); grid `Home.tsx:144,160,163,126` (`:190`).
- Únicos desvios de token são **justificados com evidência de a11y**: `muted-foreground → zinc-600` (A4, contraste `index.css:15` 4,49:1, `SPEC-UI.md:161,308`) e `ring → emerald-700` (A1, `index.css:60` 1,5:1, `SPEC-UI.md:164,305`) — **aceitos** (déficits do mock documentados, `SPEC-UI.md:301`).

### (5) Contradições com SPEC-PROD / SPEC-TECH — 3 achados (C1–C3)

---

## 2. CORRECOES OBJETIVAS (APROVADO COM CORRECOES)

### C1 — `/configuracoes` existe na SPEC-UI, mas foi cortada da SPEC-PROD e não tem endpoint no contrato

- **Evidência:** rota P1 "preferências, sessão, trocar senha" `SPEC-UI.md:73`; item de menu P1 `SPEC-UI.md:101`; página na estrutura `SPEC-UI.md:38`; descrição `SPEC-UI.md:144`.
- **Conflito:** `SPEC-PROD.md` §6.1 (cortes definitivos): "Tela de Configurações — não listada no escopo do briefing (`briefing.md:22`); **não entra no menu do MVP**". E "trocar senha" **não existe no contrato**: SPEC-TECH:515 (`AuthModule` = primeiro-acesso, login, sessão, logout) e SPEC-TECH:601-602 (POST `/auth/primeiro-acesso`, GET `/auth/status`) — nenhum endpoint de troca de senha.
- **Correção (Spidey):** remover `/configuracoes` de `SPEC-UI.md:38,73,101,144` (rota, menu e estrutura), **ou** abrir item de escopo novo para aprovação do usuário com o endpoint correspondente — na dúvida, vale o corte já gravado na SPEC-PROD.

### C2 — G2 aberta na SPEC-UI, ratificada na SPEC-PROD e revertida na SPEC-TECH: três estados para a mesma decisão

- **Evidência:** `SPEC-UI.md:390` — G2 ainda lista como condição "Lex aceitar a ampliação … para incluir `porStatus`", efeito "3 resumos + % saem da tela de Lançamentos no P0" (também marcada em `SPEC-UI.md:128,372`).
- **Realidade:** **eu ratifiquei** em `SPEC-PROD.md` §8 (linha do veredito Spidey→Stark A1: "ratificado pelo assento de produto: serve os cards de status E o alerta R1a") — o fallback "se Lex recusar" (Sala:21) **não se aplica**, os 3 cards + % **ficam** no P0. Porém `SPEC-TECH.md:627` diz o oposto: "sem aval de produto, corte acordado: os 3 cards + % saem da tela de Lançamentos no P0".
- **Correção (Spidey + Vision):** `SPEC-UI.md:390` → G2 marcada **FECHADA/ACEITA** (referência: `SPEC-PROD.md` §8); `SPEC-TECH.md:627` → remover "sem aval de produto … saem" e registrar a ratificação. O `porStatus` no resumo continua obrigatório nos dois (`SPEC-UI.md:128`; SPEC-TECH:618) — o que muda é só o veredito do gatilho.

### C3 — Superfícies P1 de fatura e transferência não dimensionadas na SPEC-UI

- **Evidência:** a SPEC-UI só adia — "transferência na UI só P1" (`SPEC-UI.md:132`), "faturas … só P1 com cartão" (`SPEC-UI.md:137`) — sem rota, componente nem fluxo em §2.1/§2.5.
- **Conflito:** `SPEC-PROD.md` §3 fluxos P1: "tela de fatura própria, ciclo separado do fechamento mensal" (fluxo 11) e "Transferência (UI): mesmo fluxo de lançamento com tipo transferência" (fluxo 12); `SPEC-PROD.md` §1.4 lista "Cartão de crédito + fatura | L | P1". A SPEC-TECH também espera: SPEC-TECH:636 "leitura do ciclo de fatura a especificar **junto com a UI**"; SPEC-TECH:638 "UI de transferência" = fora do P0.
- **Correção (Spidey):** acrescentar em §2.5 as superfícies P1 — (a) fatura: onde vive (recomendo dentro de `/contas`, detalhe da conta-cartão: ciclo, competência, pagar = transferência), (b) transferência: modal de lançamento com 3º tipo + campo `conta_destino`. Pode ficar marcada como "dimencionar na fatia P1", mas precisa **existir no mapa** para a SPEC-TECH fechar o contrato junto.

### Menor (não bloqueia, registrar na consolidação)

- **G3 ambígua** (`SPEC-UI.md:391`): "R6 decidida → /fechamentos (P2) fica fora" — o texto não diz o que entra na **opção B**. Alinhar ao `SPEC-PROD.md` §5: decidida **A** → `/fechamentos` com Fechar/Reabrir + `code: mes-fechado` + guard; decidida **B** → `/fechamentos` como relatório derivado puro, **sem** código novo; não decidida → fora (P2 aguarda a escolha).

---

## 3. Itens verificados sem achado

- Guardrails de produto (nada hardcoded, sem `toast("em breve")`, sem CTA morto, empty states honestos): `SPEC-UI.md:120,125,137,196-202,411`.
- `GET /lancamentos?status=pendente&order=data_asc&pageSize=3` e `LancamentoListaDTO`: `SPEC-UI.md:123,373` = Sala:22/25 = SPEC-TECH:629,956.
- Paginação `pageSize=100`, centavos, `Intl.NumberFormat('pt-BR')`: `SPEC-UI.md:250,292` = Sala:21.
- Cookie HttpOnly, sem localStorage, baseURL relativa (zero CORS): `SPEC-UI.md:54,290,424` = SPEC-TECH:651.
- Referencial: nenhum código reaproveitado, apenas citação `Home.tsx:N`/`index.css:N` (`SPEC-UI.md:9-10`) = `briefing.md:27`.

**Veredito final: APROVADO COM CORRECOES** — C1, C2, C3 objetivas acima (G3 como registro menor). Após as 3 correções, a SPEC-UI fecha com SPEC-PROD e SPEC-TECH sem divergência conhecida.
