# syntax=docker/dockerfile:1
FROM node:24-slim AS base
WORKDIR /app
RUN npm install -g pnpm@12.5.1

FROM base AS dev
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY contracts/package.json contracts/
COPY web/package.json web/
RUN pnpm install --frozen-lockfile

FROM dev AS build
COPY . .
RUN pnpm build && pnpm --filter @orcamento-familiar/web build

FROM base AS prod
ARG USER_ID=1000
ARG GROUP_ID=1000
RUN chown ${USER_ID}:${GROUP_ID} /app
COPY --chown=${USER_ID}:${GROUP_ID} --from=build /app/package.json /app/pnpm-lock.yaml /app/pnpm-workspace.yaml ./
COPY --chown=${USER_ID}:${GROUP_ID} --from=build /app/node_modules ./node_modules
COPY --chown=${USER_ID}:${GROUP_ID} --from=build /app/contracts/package.json ./contracts/package.json
COPY --chown=${USER_ID}:${GROUP_ID} --from=build /app/web/package.json ./web/package.json
COPY --chown=${USER_ID}:${GROUP_ID} --from=build /app/contracts/dist ./contracts/dist
COPY --chown=${USER_ID}:${GROUP_ID} --from=build /app/dist ./dist
COPY --chown=${USER_ID}:${GROUP_ID} --from=build /app/migrations ./migrations
COPY --chown=${USER_ID}:${GROUP_ID} --from=build /app/scripts ./scripts
COPY --chown=${USER_ID}:${GROUP_ID} --from=build /app/src/infrastructure/runner-migracao.ts ./src/infrastructure/runner-migracao.ts
COPY --chown=${USER_ID}:${GROUP_ID} --from=build /app/src/adapters/persistence/conexao.ts ./src/adapters/persistence/conexao.ts
COPY --chown=${USER_ID}:${GROUP_ID} --from=build /app/openapi.yaml ./openapi.yaml
USER ${USER_ID}:${GROUP_ID}
EXPOSE 3000
CMD ["node", "dist/src/infrastructure/main.js"]

FROM nginxinc/nginx-unprivileged:alpine AS web
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/web/dist /usr/share/nginx/html
EXPOSE 8080
