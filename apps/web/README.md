# apps/web

SPA React + TypeScript + Vite do Orçamento Familiar (SPEC-UI — P0).

## Scripts

```bash
pnpm --filter web dev        # dev server (proxy /api e /healthz para API_PROXY_TARGET)
pnpm --filter web typecheck  # tsc -b
pnpm --filter web lint       # oxlint
pnpm --filter web test       # vitest run
pnpm --filter web build      # tsc -b && vite build
pnpm --filter web preview    # serve o dist localmente
```

## Produção

O `Dockerfile` compila o bundle e o entrega via
`nginxinc/nginx-unprivileged:1.27-alpine` (usuário não-root, porta 8080). O
`nginx.conf` escuta em `8080`, faz fallback SPA para `/index.html`, cache
imutável em `/assets/`, cache curto no HTML, aceita uploads de até 12 MB e faz
proxy de `/api/`, `/api.yaml` e `/healthz` para `http://api:3000`. O compose
publica o container em `8080:8080`.
