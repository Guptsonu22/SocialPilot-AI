# syntax=docker/dockerfile:1
FROM node:24-alpine AS base
WORKDIR /app

ARG NEXT_PUBLIC_API_URL=http://localhost:4000/api/v1
ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL}

COPY package.json package-lock.json* tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/tsconfig.json ./packages/shared/
COPY apps/web/package.json apps/web/tsconfig.json ./apps/web/
COPY apps/api/package.json ./apps/api/
COPY apps/worker/package.json ./apps/worker/

RUN npm ci --workspace=@socialpilot/shared --workspace=@socialpilot/web --include-workspace-root

COPY packages/shared ./packages/shared/
COPY apps/web ./apps/web/

RUN npm run build -w @socialpilot/shared
RUN npm run build -w @socialpilot/web

EXPOSE 3000
HEALTHCHECK --interval=20s --timeout=5s --start-period=25s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/login || exit 1

CMD ["npm", "run", "start", "-w", "@socialpilot/web"]
