# syntax=docker/dockerfile:1
# astridcore.dev — one image for the website + private side.
# Built for linux/amd64 (your PC) and linux/arm64 (the Pi). See docs/BACKEND.md.

# 1) deps: install exactly what package-lock.json says.
FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
# --ignore-scripts: no package needs an install script here. better-sqlite3 ships
# prebuilt binaries (incl. linux-arm64 for the Pi), so nothing gets compiled.
RUN npm ci --ignore-scripts

# 2) build: compile Next into a standalone server (.next/standalone).
FROM deps AS build
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

# 3) tools: full node_modules + scripts, for `docker compose run --rm setup`.
FROM deps AS tools
COPY tsconfig.json ./
COPY src ./src
COPY scripts ./scripts
# Same user and data folder as the server, so the database file it creates
# belongs to `node` and the server can write to it.
RUN mkdir /data && chown node:node /data
USER node
ENV NPM_CONFIG_UPDATE_NOTIFIER=false
CMD ["npm", "run", "core:setup"]

# 4) run: only the standalone server. No compilers, no dev dependencies, no source.
FROM node:22-bookworm-slim AS run
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    CORE_DB_PATH=/data/core.db
# App files stay owned by root: the server (user `node`) can read them but not change them.
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
# The only place the server may write: the SQLite database.
RUN mkdir /data && chown node:node /data
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD node -e "fetch('http://127.0.0.1:3000/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
