# Devolução da convocação 0007 ao conselho — 30/09/2026

## Decisão (usuário)
"Coisas do conselho ficam no diretório do conselho; o quedevelopemos fica com o projeto."
Material do conselho devolvido; as specs consolidadas permanecem no projeto.

## O que saiu do repositório
`sessoes/0007-2026-09-29-orcamento-familiar/` — 31 arquivos, 548 KB, a convocação inteira:
`briefing.md`, `pauta.md`, `lex-fix-final.md`, os reviews (`review-prod*.md`, `review-tech*.md`,
`review-ui*.md`), as rodadas 1–3 dos seis assentos (Vision, Spidey, Stark, Strange, Thor, Lex) e
os quatro rascunhos `spec-tech-{vision,thor,stark,strange}.md`.

Destino: `/home/jose-avell/Projetos/OGrandeConselho/conselho/sessoes/0007-2026-09-29-orcamento-familiar/`
— junto das sessões legadas `0001`, `0002`, `0003` que o conselho guarda centralmente.

## O que fica no projeto
`specs/` (SPEC-PROD, SPEC-UI, SPEC-TECH e os 2 diagramas C4 — consolidados pelo conselho com
"Integração: Vision", mas com rodapés de revisão da sessão 0008), `sessoes/0008` (decisões D1–D6),
`sessoes/0009` (relocação), `sessoes/0010` (este registro) e todo o código (`src/`, `contracts/`,
`web/`, `migrations/`, `tests/`, `scripts/`, `docker/`, `openapi.yaml`, configs, `README.md`).

## Impacto: as referências cruzadas das specs
As 3 specs citam arquivos da convocação **por nome de arquivo, sem caminho** — 269 ocorrências:

| Spec | Referências |
|---|---|
| SPEC-PROD.md | 63 |
| SPEC-TECH.md | 154 |
| SPEC-UI.md | 52 |

Formatos: `briefing.md:18`, `rodada1-lex.md:34`, `rodada2-stark.md §2.3`, `review-prod.md`,
`spec-tech-vision.md`. Antes, esses nomes resolviam dentro do próprio repo (a pasta da sessão era
vizinha das specs). **A partir de 30/09/2026 a base de resolução é:**

```
/home/jose-avell/Projetos/OGrandeConselho/conselho/sessoes/0007-2026-09-29-orcamento-familiar/
```

As specs NÃO foram alteradas — o conteúdo e as decisões são os mesmos; mudou apenas onde os
arquivos citados moram. Por isso não há rodapé de revisão novo: revisão de spec é para mudança de
decisão, e aqui não houve nenhuma (confirmar em `git show --stat` do commit: só remoções em
`sessoes/0007-*/` + este arquivo novo).

Se no futuro o conselho quiser o footer de proveniência dentro de cada spec (uma linha dizendo
onde a convocação reside), isso passa a ser edição de spec e aí sim exige rodapé de revisão +
evidência nesta pasta.

## Nota de governança (para o conselho decidir depois)
`GOVERNANCA.md:32-36` diz que "tudo de uma convocação vive na pasta da sessão" dentro do diretório
principal do projeto (precedente `lce-hub/sessoes/0004-2026-09-26-lce-hub/`), e que
`conselho/sessoes/` concentra sessões anteriores. A separação feita aqui é **decisão do dono do
projeto**, aplicada por sobre essa convenção: o conselho archivou a convocação na casa dele e o
projeto ficou com o artefato que vai produzir. Se a governança quiser formalizar isso (ou
reverter), é pauta de sessão do conselho — não decisão de projeto.

## Prova mecânica
- Antes: `find sessoes/0007-2026-09-29-orcamento-familiar -type f | wc -l` → 31; `du -sh` → 548K.
- Backup: `tar czf /tmp/opencode/convocacao-0007.tar.gz` (184.613 bytes, 32 entradas — 31 arquivos
  + o diretório).
- `mv` na mesma partição (`/dev/nvme0n1p2`): renomeação atômica.
- Destino: `find <dst> -type f | wc -l` → 31; `du -sh` → 548K.
- O histórico do repositório **mantém** os 31 arquivos em `07f60a0` (primeiro commit) — a remoção
  da árvore atual não apaga nada do histórico.
- `git status` no projeto: exatamente 31 remoções em `sessoes/0007-*/` + este arquivo.
- Specs intactas: `git diff --stat -- specs/` vazio.
