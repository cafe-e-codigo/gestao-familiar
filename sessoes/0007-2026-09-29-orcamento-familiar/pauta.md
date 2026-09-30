# PAUTA — Sessão 0007 — Orçamento Familiar MVP

$OUT = `/home/jose-avell/Projetos/OGrandeConselho/orcamento-familiar/sessoes/0007-2026-09-29-orcamento-familiar/`

Assentos: Lex (Produto) · Vision (Arquitetura) · Stark (Backend) · Spidey (Frontend) · Strange (Dados) · Thor (SRE)

Entregável da sessão: SPEC-PROD, SPEC-UI, SPEC-TECH + índice (nota de briefing).

## Rodada 1 — Posição (por assento)

Gravar `$OUT/rodada1-<assento>.md` no formato do role de cada um e responder OK.

- **Lex**: escopo do MVP, regras de negócio, corte P0/P1 (corte vertical: lançamento+categoria+saldo rodando ponta a ponta primeiro).
- **Vision**: arquitetura em camadas, fronteiras hexagonais, adaptação DDD sobre NestJS.
- **Stark**: módulos e contratos da API, caminho para desacoplar domínio do Nest.
- **Spidey**: levantamento do referência (Home.tsx: 4 views, menu, paleta) + estrutura Vue/Tailwind/ícones.
- **Strange**: modelo de dados SQLite, entidades, proveniência para OFX futuro.
- **Thor**: Docker/compose dev + prod-like, dev fora do container permitido, caminho cloud futura.

## Rodada 2 — Mesa redonda

Dúvidas cruzadas diretas entre pares (`maestri ask`), resposta incorporada na própria rodada.

## Rodada 3 — Sessão de Confronto (ataque cruzado)

Cada assento ataca a saída de outro par. Registro na nota "Sala de Confronto" do canvas:
ataque → veredito ACEITO/RECUSADO com justificativa. Máx 2 rodadas de confronto; na 3ª, DIVERGENCIA → usuário.

## Rodada 4 — Consolidação

- Cada dono redige seu pedaço da spec (SPEC-PROD / SPEC-UI / SPEC-TECH).
- Orquestrador verifica com prova mecânica (comando + saída / citação de fonte).
- Relatório final na nota de briefing para aprovação do usuário.

## Decisões finais do usuário (29/09)

- HeroIcons como lib ÚNICA de ícones — FontAwesome descartado.
- Conselho liberado para a Rodada 1.
