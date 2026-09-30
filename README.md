# Orçamento Familiar MVP — convenção do projeto

## Diretórios de topo (permitidos)

```
orcamento-familiar/
├── specs/     REGISTRO PERMANENTE — fonte única para a engenharia
└── sessoes/   PROCESSO efêmero das sessões — auditoria, nunca fonte
```

Qualquer outro diretório de topo novo precisa de aprovação do dono do projeto.

## `specs/` — fonte única

| Arquivo | Conteúdo | Autor |
|---|---|---|
| `SPEC-PROD.md` | Escopo P0→P2, regras de negócio, fluxos, itens abertos | Lex (conselho de produto) |
| `SPEC-UI.md` | Telas, paleta do referencial, componentes, estados de erro | Spidey (conselho de frontend) |
| `SPEC-TECH.md` | Arquitetura, contratos, schema, infra/Docker | Vision (integrando Stark/Strange/Thor) |
| `diagrams/` | C4 nível 1 e nível 3 em `.drawio` | Vision |

**Regra de precedência:** em qualquer divergência, **a spec integrada ganha** dos drafts,
das rodadas e de qualquer arquivo dentro de `sessoes/` (ver SPEC-TECH §0 "Composição e
regra de precedência").

## `sessoes/` — processo (não seguir)

Cada sessão tem sua pasta `NNNN-<data>-<slug>/` com rodadas, reviews, drafts e pauta.
Serve para responder *"por que a spec diz isso?"* — não para ser construído a partir dela.

## Regra de ouro para sessões futuras

**Sessão nova nunca cria spec nova.** Se uma sessão alterar uma decisão, altera em
`specs/` e grava a evidência na pasta da própria sessão, com rodapé de revisão
(`Revisão N (data) — sessão NNNN — o quê mudou`). Assim `specs/` é sempre a verdade
atual e `sessoes/` é sempre o histórico.

## Escopo desta entrega

Sessão 0007 (29/09/2026): conselho de 6 assentos analisou o projeto do zero e entregou
as 3 specs + diagramas. Itens abertos registrados no relatório da sessão: R6 (fechamento
mensal) e testes/CI (decisão do time de engenharia).
