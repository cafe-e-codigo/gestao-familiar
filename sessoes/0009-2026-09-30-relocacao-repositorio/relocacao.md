# Relocação do repositório — 30/09/2026

## Decisão
O usuário apontou que o projeto foi criado no diretório errado. O repositório saiu de
`/home/jose-avell/Projetos/OGrandeConselho/orcamento-familiar/` e passou para
`/home/jose-avell/Projetos/gestao-familiar/orcamento-familiar/` (subpasta do workspace
`gestao-familiar`, decisão do usuário entre duas opções). O canvas do Maestri e os assets de
design continuam em `gestao-familiar/`, fora do git.

## O que foi feito
1. Rede de segurança: `git bundle create /tmp/opencode/pre-move.bundle --all` antes de mover
   (`git bundle verify` → "O pacote registra um histórico completo", 607.994 bytes, HEAD 1b11c50).
2. `mv` entre diretórios da MESMA partição (`/dev/nvme0n1p2`) — renomeação atômica, sem cópia.
3. `.git` íntegro: `git fsck` exit 0, 20 commits preservados, `git log --oneline | wc -l` = 20.
4. `.env` (ignorado pelo git) apontado para o novo caminho — `DATABASE_URL` é ABSOLUTO por
   decisão D14 (o boot recusa caminho relativo); sem isso a API subiria apontando para o
   diretório morto.
5. `.env.example` (versionado) com o mesmo ajuste.
6. Papéis do time no canvas (`.maestri/roles/*/CLAUDE.md` e `AGENTS.md`, 5 recrutas) com o
   caminho do projeto atualizado — eles injetam o path em cada sessão.
7. Este arquivo: registro da relocação (aSpecs NÃO muda — nenhuma regra de produto ou
   arquitetura foi alterada; D1 segue válida: o código continua na raiz, ao lado de `specs/`
   e `sessoes/`).

## O que NÃO foi tocado (decisão do Orquestrador)
- `sessoes/0007-2026-09-29-orcamento-familiar/*` (11 arquivos) citam o caminho antigo. São o
  REGISTRO da sessão 0007 — reescrever evidência histórica seria falsificar a auditoria.
  Ficaram como estavam; a leitura correta é "naquele momento, o arquivo estava em ...".
- Nada de `src/`, `specs/`, `migrations/`, `web/`, `contracts/`, `tests/`.
- Os outros projetos que moravam ao lado em `OGrandeConselho/` (artigos, conselho, docs,
  lce-hub, mestre-barbeiro) — intocados.

## Prova mecânica
- `git -C <novo> rev-parse --show-toplevel` → novo caminho; `git log --oneline | wc -l` → 20.
- `git fsck --no-progress` → exit 0 (nenhum output de erro).
- `git bundle verify` → histórico completo, HEAD 1b11c50.
- `git status --short` → limpo (só o commit desta relocação).
- Piso completo reexecutado no novo diretório: `pnpm install --frozen-lockfile` 0 ·
  `pnpm arch:check` 0 · `pnpm build` 0 · `pnpm test` 21/21 · web typecheck 0 ·
  `eslint web` 0 · web build 0 · `git diff --exit-code -- openapi.yaml` 0.
- `grep` do caminho antigo no repo: só restam as referências históricas em `sessoes/0007`.

## Efeito colateral esperado
Qualquer referência ao caminho antigo em mensagens antigas do canvas (notas, Terminal) é
histórico e permanece válida como registro. A partir de 30/09/2026 o caminho canônico é
`/home/jose-avell/Projetos/gestao-familiar/orcamento-familiar`.
