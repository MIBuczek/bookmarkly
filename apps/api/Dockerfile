# syntax=docker/dockerfile:1

FROM node:24-alpine AS builder

WORKDIR /app

ENV NX_DAEMON=false

# Workspace manifests are copied first so npm and Nx can resolve the API build graph.
COPY package.json package-lock.json nx.json tsconfig.base.json ./
COPY apps/api/package.json apps/api/project.json apps/api/tsconfig.json ./apps/api/
COPY libs/shared/types/package.json libs/shared/types/project.json libs/shared/types/tsconfig.json libs/shared/types/tsconfig.lib.json libs/shared/types/tsconfig.spec.json ./libs/shared/types/

RUN npm ci --ignore-scripts --no-audit --no-fund \
  --workspace @bookmarkly/api \
  --workspace @bookmarkly/shared/types \
  --include-workspace-root

COPY apps/api/src ./apps/api/src
COPY libs/shared/types/src ./libs/shared/types/src

RUN npx nx build api

FROM node:24-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000

COPY package.json package-lock.json ./
COPY apps/api/package.json ./apps/api/
COPY libs/shared/types/package.json ./libs/shared/types/

RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund \
  --workspace @bookmarkly/api \
  --include-workspace-root=false \
  && npm cache clean --force

COPY --from=builder /app/apps/api/dist ./apps/api/dist

USER node

EXPOSE 3000

CMD ["node", "apps/api/dist/index.js"]
