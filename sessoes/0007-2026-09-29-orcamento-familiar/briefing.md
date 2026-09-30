# BRIEFING — Orçamento Familiar MVP (Sessão 0007)

> Espelho da nota de canvas `Briefing- Análise e Plano — orcamento-familiar-mvp`.
> A nota no canvas é a fonte viva; este arquivo segue a convenção das sessões anteriores.

**STATUS: AGUARDANDO LIBERAÇÃO DO USUÁRIO. NÃO INICIAR NENHUMA TAREFA ATÉ O ORQUESTRADOR LIBERAR.**

## OBJETIVO

Analisar e planejar a implementação do software "Orçamento Familiar". O entregável desta fase é UMA OU MAIS ESPECIFICAÇÕES DE ENGENHARIA (não código). Um time de engenharia posterior vai desenvolver a partir dessas specs.

## DIRETRIZES FIXAS (decididas pelo usuário — não discutir, são premissas)

1. Stack: NestJS (API) + Vue.js + TypeScript + Tailwind CSS + HeroIcons (lib única de ícones — confirmado).
2. Containerização com Docker.
3. Ambiente de execução: localhost. Cloud fica para um momento futuro (mas não criar dívida que dificulte a migração).
4. Arquitetura em camadas (DDD + Clean/Hexagonal), com o domínio DESACOPLADO do NestJS — framework é detalhe de infraestrutura/adaptador.
5. Construir DO ZERO com essas diretrizes. O projeto existente em /home/jose-avell/Documentos/0001/orcamento-familiar-mvp é SOMENTE REFERÊNCIA de domínio/ideia (scaffold atual é React+Express e NÃO será aproveitado como base).

## DECISÕES DA ENTREVISTA (Orquestrador x usuário — 29/09/2026)

- Escopo MVP: COMPLETO — lançamentos, categorias, orçamento por categoria x realizado, contas, cartão de crédito, fechamento mensal, relatórios/gráficos (OFX adiado, ver abaixo).
- Acesso: com LOGIN, porém uso single-user no MVP (prever evolução multiusuário sem criar dívida).
- Banco de dados: SQLite inicialmente (arquitetura deve permitir troca futura por PostgreSQL sem mexer no domínio).
- Idioma/moeda: pt-BR, valores em R$.
- Testes/CI: NÃO entrar na spec — time de engenharia decide depois (só não criar impedimento).
- Projeto referência (/home/jose-avell/Documentos/0001/orcamento-familiar-mvp): protótipo estático React com UMA tela (client/src/pages/Home.tsx, 171 linhas) contendo 4 views: Visão geral, Lançamentos, Contas e cartões, Metas e limites. Dados mockados. Extrair dele: layout das telas, menus/navegação, paleta de cores e estilo — nada de código será reaproveitado.
- Login: SEM Google/redes sociais/e-mail de verificação — apenas usuário+senha local (evita escopo de IdP externo e mantém compatível com SQLite).
- Metas e limites: LIMITES por categoria ENTRAM (cobertos por orçamento x realizado). METAS DE POUPANÇA: CORTADAS para fase 2.
- Importação OFX: DEFERIDA para fase 2 (usuário trata direto com engenharia). OBRIGATÓRIO na spec: manter a porta de importação aberta (adaptador de entrada no hexagonal, campo de proveniência nas transações, dedup) para não retrabalhar o domínio depois.
- Formato da entrega: CONFIRMADO — 1 índice (nota de briefing) + SPEC-PROD (Lex) + SPEC-UI (Spidey) + SPEC-TECH (Vision, Stark, Strange, Thor).
- Ícones: CONFIRMADO pelo usuário (29/09) — HeroIcons como lib ÚNICA (FontAwesome descartado).
- Topologia do conselho: MALHA TOTAL entre os 6 assentos (15 conexões par-a-par) + nota "Sala de Confronto" ligada a todos.

## TAREFAS E DONOS (status: ⬜ pendente)

- ⬜ Levantamento do referência (Spidey + Lex): ler /home/jose-avell/Documentos/0001/orcamento-familiar-mvp (client/src/pages/Home.tsx) e extrair layout, menus, paleta e regras implícitas → base da SPEC-UI.
- ⬜ Produto (Lex): escopo do MVP — entidades, regras de negócio, fluxos do usuário, o que entra e o que fica de fora → SPEC-PROD.
- ⬜ Arquitetura (Vision): estrutura de camadas, fronteiras, mapeamento DDD/Hexagonal sobre NestJS, contratos entre camadas → SPEC-TECH.
- ⬜ Frontend (Spidey): estrutura Vue+TS+Tailwind+ícones, rotas/telas, estado, camada de acesso à API → SPEC-UI.
- ⬜ Backend (Stark): módulos NestJS, endpoints, padrão de adaptador (domínio desacoplado do Nest), validação → SPEC-TECH.
- ⬜ Dados (Strange): modelagem de entidades, schema SQLite, estratégia de migração/persistência → SPEC-TECH.
- ⬜ SRE (Thor): Docker/compose, ambiente localhost, scripts de dev, base para migração futura à cloud → SPEC-TECH.

## CRITÉRIOS DE ACEITE DA FASE

- Especificação(ões) escrita(s) cobrem todas as tarefas acima e são consistentes entre si.
- Toda decisão técnica remete a uma diretriz fixa ou está marcada como decisão/recomendação.
- Stack obrigatória respeitada em 100% das recomendações.
- Entrega final consolidada em nota de relatório para aprovação do usuário.

## FLUXO

1. Convocação (FEITO)
2. Entrevista do usuário com o Orquestrador (FEITO)
3. Ajuste deste briefing (FEITO)
4. Liberação do usuário (PENDENTE)
5. Rodada 1 — posição de cada assento (formato definido no role de cada um) → `rodada1-<assento>.md`
6. SESSÃO DE CONFRONTO — cada assento ataca a saída de outro (ataque cruzado, máx 2 rodadas; na 3ª escala ao usuário) → registro na nota "Sala de Confronto"
7. Verificação do Orquestrador (prova mecânica em toda entrega)
8. Consolidação das specs → relatório final para aprovação

## FORMATO DO CONFRONTO (rodada de ataque cruzado)

- Cada assento recebe a saída de um par e deve: achar fraqueza, contestar com fonte, propor corte ou alternativa.
- O alvo responde ponto a ponto (aceito / recusado com justificativa).
- Divergência não resolvida em 2 rodadas vira ITEM ABERTO no relatório final para o usuário decidir.
