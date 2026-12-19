# A single always-on Node process. PGlite keeps the database on disk, so the
# host must give it a persistent volume (see fly.toml, mounted at /data).
FROM node:22-bookworm-slim

WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

# Dependencies first, so a code change does not reinstall them.
COPY package.json package-lock.json ./
RUN npm ci --include=dev

COPY . .

# Baked in at build time: next start reads the Server Action allowlist from
# the build output, so the public host must be known before the build.
ARG PUBLIC_BASE_URL=https://again-loyalty.fly.dev
ENV PUBLIC_BASE_URL=$PUBLIC_BASE_URL

RUN npm run build

ENV NODE_ENV=production
RUN mkdir -p /data/pg /data/certs

EXPOSE 3000
CMD ["npm", "run", "start"]
