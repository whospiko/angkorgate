# syntax=docker/dockerfile:1.7

# ==============================================================================
# Stage 1a: Compile angkorgate-core TypeScript once on host ($BUILDPLATFORM)
# ==============================================================================
FROM --platform=$BUILDPLATFORM node:24-trixie-slim AS core-ts-builder

WORKDIR /build/angkorgate-core

COPY angkorgate-core/package.json angkorgate-core/package-lock.json ./
RUN --mount=type=cache,id=npm-core-ts,target=/root/.npm \
    npm ci --ignore-scripts --no-audit --no-fund --maxsockets=4 --fetch-retries=5

COPY angkorgate-core/ ./
ENV NODE_OPTIONS="--max-old-space-size=1536"
RUN npm run build

# ==============================================================================
# Stage 1b: Install Core production deps per $TARGETPLATFORM (bcrypt, sqlite)
# ==============================================================================
FROM node:24-trixie-slim AS core-prod-deps
ARG TARGETARCH

RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 \
    make \
    g++ \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /build/angkorgate-core

COPY angkorgate-core/package.json angkorgate-core/package-lock.json ./
RUN --mount=type=cache,id=npm-core-prod-${TARGETARCH},target=/root/.npm \
    npm ci --omit=dev --no-audit --no-fund --maxsockets=4 --fetch-retries=5

# ==============================================================================
# Stage 2: Build angkorgate-console once on host ($BUILDPLATFORM)
# ==============================================================================
FROM --platform=$BUILDPLATFORM node:24-trixie-slim AS console-builder

WORKDIR /build/angkorgate-console

COPY angkorgate-console/package.json angkorgate-console/package-lock.json ./
RUN --mount=type=cache,id=npm-console,target=/root/.npm \
    npm ci --no-audit --no-fund --maxsockets=4 --fetch-retries=5

COPY angkorgate-console/ ./

# Build with same-origin sentinels so one image works across localhost, 127.0.0.1,
# custom host ports, and --hostname / reverse-proxy deployments without rebuilds.
ENV NEXT_TELEMETRY_DISABLED=1 \
    NODE_OPTIONS="--max-old-space-size=1536" \
    NEXT_PUBLIC_CORE_API_URL=__SAME_ORIGIN__ \
    NEXT_PUBLIC_CONSOLE_URL=__SAME_ORIGIN__

RUN npm run build

# ==============================================================================
# Stage 3: Single-Container Production/Dev Runtime
# ==============================================================================
FROM node:24-trixie-slim AS runtime

RUN apt-get update && apt-get upgrade -y --no-install-recommends \
    && apt-get install -y --no-install-recommends \
    nginx-light \
    tini \
    curl \
    ca-certificates \
    && rm -rf \
    /var/lib/apt/lists/* \
    /usr/local/lib/node_modules/npm \
    /usr/local/lib/node_modules/corepack \
    /opt/yarn* \
    /usr/local/bin/npm \
    /usr/local/bin/npx \
    /usr/local/bin/corepack \
    /usr/local/bin/yarn \
    /usr/local/bin/yarnpkg

WORKDIR /app

# 1. Core runtime artifacts + target-arch production dependencies
COPY --from=core-ts-builder /build/angkorgate-core/package.json /app/angkorgate-core/package.json
COPY --from=core-prod-deps /build/angkorgate-core/node_modules /app/angkorgate-core/node_modules
COPY --from=core-ts-builder /build/angkorgate-core/dist /app/angkorgate-core/dist

# 2. Console standalone server + static assets
COPY --from=console-builder /build/angkorgate-console/.next/standalone /app/angkorgate-console
COPY --from=console-builder /build/angkorgate-console/.next/static /app/angkorgate-console/.next/static
COPY --from=console-builder /build/angkorgate-console/public /app/angkorgate-console/public

# 3. Gateway config and Keycloak-style CLI entrypoint
COPY docker/nginx.conf.template /etc/nginx/angkorgate.conf.template
COPY docker/entrypoint.sh /usr/local/bin/angkorgate-entrypoint.sh
RUN chmod +x /usr/local/bin/angkorgate-entrypoint.sh && mkdir -p /data

ENV PORT=8080 \
    NEXT_TELEMETRY_DISABLED=1

EXPOSE 8080
VOLUME ["/data"]

HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=5 \
  CMD status="$(curl -fsS "http://127.0.0.1:${PORT:-8080}/system/setup-status")" \
   && curl -fsS -o /dev/null "http://127.0.0.1:${PORT:-8080}/login" \
   && (printf '%s' "$status" | grep -Eq '"setupMode"[[:space:]]*:[[:space:]]*true' \
       || curl -fsS "http://127.0.0.1:${PORT:-8080}/oidc/.well-known/openid-configuration" >/dev/null)

# nosemgrep: dockerfile.security.missing-user-entrypoint, dockerfile.security.missing-user -- Single-container entrypoint initializes /data and nginx.conf before Nginx drops workers to www-data
ENTRYPOINT ["/usr/bin/tini", "--", "/usr/local/bin/angkorgate-entrypoint.sh"]
# nosemgrep: dockerfile.security.missing-user
CMD ["start-dev"]
