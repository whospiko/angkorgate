#!/usr/bin/env bash
set -euo pipefail

usage() {
  cat <<'EOF'
AngkorGate IAM Single-Container CLI

Usage:
  docker run --pull always -p 127.0.0.1:8080:8080 ghcr.io/whospiko/angkorgate:latest start-dev [options]
  docker run --pull always -p 8080:8080 ghcr.io/whospiko/angkorgate:latest start [options]

Commands:
  start-dev   Start AngkorGate in zero-config local dev mode (SQLite, auto-generated
              secrets, seeded dev users/roles/Console OIDC client, Redis disabled by default).
  start       Start AngkorGate in production mode (boots into web /setup wizard if
              unconfigured, or starts from /data/config.json / explicit env vars).

Options (Keycloak-style flags or environment variables):
  --hostname=<url>     Public base URL (e.g. https://auth.example.com or http://localhost:8080).
                       Also configurable via AG_PUBLIC_URL.
  --http-port=<port>   Gateway listen port inside the container (default: 8080 or PORT).
  -h, --help           Show this help message.

Bootstrap Admin Environment Variables (start-dev):
  AG_BOOTSTRAP_ADMIN_EMAIL / ADMIN_EMAIL       Default: admin@angkorgate.local
  AG_BOOTSTRAP_ADMIN_PASSWORD / ADMIN_PASSWORD Default: admin1234
EOF
}

COMMAND="${1:-start-dev}"
case "$COMMAND" in
  -h|--help|help)
    usage
    exit 0
    ;;
  start-dev|start)
    shift || true
    ;;
  *)
    # Allow passing flags directly with implicit start-dev if first arg starts with -
    if [[ "$COMMAND" == -* ]]; then
      COMMAND="start-dev"
    else
      echo "[angkorgate] Unknown command: $COMMAND" >&2
      usage >&2
      exit 1
    fi
    ;;
esac

CLI_HOSTNAME=""
CLI_HTTP_PORT=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --hostname=*)
      CLI_HOSTNAME="${1#*=}"
      shift
      ;;
    --hostname)
      CLI_HOSTNAME="${2:-}"
      shift 2
      ;;
    --http-port=*)
      CLI_HTTP_PORT="${1#*=}"
      shift
      ;;
    --http-port)
      CLI_HTTP_PORT="${2:-}"
      shift 2
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "[angkorgate] Ignoring unrecognized option: $1" >&2
      shift
      ;;
  esac
done

GATEWAY_PORT="${CLI_HTTP_PORT:-${PORT:-8080}}"
CORE_PORT="${CORE_INTERNAL_PORT:-8081}"
CONSOLE_PORT="${CONSOLE_INTERNAL_PORT:-4000}"

# Normalize optional hostname/public URL
RAW_PUBLIC_URL="${CLI_HOSTNAME:-${AG_PUBLIC_URL:-}}"
if [[ -n "$RAW_PUBLIC_URL" ]]; then
  if [[ "$RAW_PUBLIC_URL" != http://* && "$RAW_PUBLIC_URL" != https://* ]]; then
    RAW_PUBLIC_URL="http://${RAW_PUBLIC_URL}"
  fi
  RAW_PUBLIC_URL="${RAW_PUBLIC_URL%/}"
fi

DEFAULT_PUBLIC_URL="http://localhost:${GATEWAY_PORT}"
EFFECTIVE_PUBLIC_URL="${RAW_PUBLIC_URL:-$DEFAULT_PUBLIC_URL}"

# Persist/load auto-generated secrets so container restarts with /data keep valid tokens
generate_hex_secret() {
  node -e "process.stdout.write(require('crypto').randomBytes(32).toString('hex'))"
}

ensure_secrets() {
  local secrets_file="$1"
  local env_access="${JWT_ACCESS_SECRET:-}"
  local env_refresh="${JWT_REFRESH_SECRET:-}"
  local env_mfa="${MFA_ENCRYPTION_KEY:-}"

  if [[ -f "$secrets_file" ]]; then
    set -a
    # shellcheck disable=SC1090
    source "$secrets_file"
    set +a
  fi

  # Explicit environment variables always take precedence over persisted file values
  [[ -n "$env_access" ]] && export JWT_ACCESS_SECRET="$env_access"
  [[ -n "$env_refresh" ]] && export JWT_REFRESH_SECRET="$env_refresh"
  [[ -n "$env_mfa" ]] && export MFA_ENCRYPTION_KEY="$env_mfa"

  local updated=0
  if [[ -z "${JWT_ACCESS_SECRET:-}" ]]; then
    export JWT_ACCESS_SECRET="$(generate_hex_secret)"
    updated=1
  fi
  if [[ -z "${JWT_REFRESH_SECRET:-}" ]]; then
    export JWT_REFRESH_SECRET="$(generate_hex_secret)"
    updated=1
  fi
  if [[ -z "${MFA_ENCRYPTION_KEY:-}" ]]; then
    export MFA_ENCRYPTION_KEY="$(generate_hex_secret)"
    updated=1
  fi

  if [[ "$updated" -eq 1 ]] && [[ -w "$(dirname "$secrets_file")" ]]; then
    (
      umask 077
      cat > "${secrets_file}.tmp" <<EOF
JWT_ACCESS_SECRET=${JWT_ACCESS_SECRET}
JWT_REFRESH_SECRET=${JWT_REFRESH_SECRET}
MFA_ENCRYPTION_KEY=${MFA_ENCRYPTION_KEY}
EOF
      mv "${secrets_file}.tmp" "$secrets_file"
    )
  fi
}

export AG_DATA_DIR="${AG_DATA_DIR:-/data}"
mkdir -p "$AG_DATA_DIR" "${AG_DATA_DIR}/oidc-keys"

# Symlink Core's oidc-keys directory into ${AG_DATA_DIR}/oidc-keys for persistence when /data is mounted
if [[ ! -L /app/angkorgate-core/oidc-keys ]]; then
  rm -rf /app/angkorgate-core/oidc-keys
  ln -s "${AG_DATA_DIR}/oidc-keys" /app/angkorgate-core/oidc-keys
fi

CONFIG_FILE="${AG_DATA_DIR}/config.json"
CONFIG_DB_TYPE=""

if [[ "$COMMAND" == "start-dev" ]]; then
  ensure_secrets "${AG_DATA_DIR}/.angkorgate-dev-secrets.env"

  export CORE_NODE_ENV="${CORE_NODE_ENV:-development}"
  export DB_TYPE="${DB_TYPE:-sqlite}"
  export DB_SQLITE_DATABASE="${DB_SQLITE_DATABASE:-${AG_DATA_DIR}/angkorgate.sqlite}"
  export REDIS_ENABLED="${REDIS_ENABLED:-false}"
  export CREATE_DEV_ADMIN="${CREATE_DEV_ADMIN:-true}"

  # Map optional Keycloak-style bootstrap admin env vars
  export ADMIN_EMAIL="${AG_BOOTSTRAP_ADMIN_EMAIL:-${ADMIN_EMAIL:-admin@angkorgate.local}}"
  export ADMIN_PASSWORD="${AG_BOOTSTRAP_ADMIN_PASSWORD:-${ADMIN_PASSWORD:-admin1234}}"

  if [[ -z "${COOKIE_SECURE:-}" ]]; then
    if [[ "$EFFECTIVE_PUBLIC_URL" == https://* ]]; then
      export COOKIE_SECURE="true"
    else
      export COOKIE_SECURE="false"
    fi
  fi
else
  # Production mode (`start`)
  ensure_secrets "${AG_DATA_DIR}/.angkorgate-secrets.env"

  export CORE_NODE_ENV="${CORE_NODE_ENV:-production}"
  export CREATE_DEV_ADMIN="${CREATE_DEV_ADMIN:-false}"

  if [[ -f "$CONFIG_FILE" ]]; then
    CONFIG_DB_TYPE="$(node -e 'try{const c=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));process.stdout.write(c?.database?.type||"")}catch{}' "$CONFIG_FILE" 2>/dev/null || true)"
  else
    export REDIS_ENABLED="${REDIS_ENABLED:-false}"
  fi

  # Preserve existing -e DB_HOST=... deployments while allowing zero-env Setup Mode
  if [[ -z "${DB_TYPE:-}" ]]; then
    if [[ -n "${DB_HOST:-}" ]]; then
      export DB_TYPE="postgres"
    elif [[ -n "$CONFIG_DB_TYPE" ]]; then
      export DB_TYPE="$CONFIG_DB_TYPE"
    fi
  fi

  if [[ -z "${COOKIE_SECURE:-}" ]]; then
    export AG_COOKIE_SECURE_AUTO="true"
    if [[ "$EFFECTIVE_PUBLIC_URL" == https://* ]]; then
      export COOKIE_SECURE="true"
    else
      export COOKIE_SECURE="false"
    fi
  fi
fi

# Common URL & proxy defaults
export OIDC_ISSUER="${OIDC_ISSUER:-${EFFECTIVE_PUBLIC_URL}/oidc}"
export APP_WEB_URL="${APP_WEB_URL:-${EFFECTIVE_PUBLIC_URL}}"
export CONSOLE_URL="${CONSOLE_URL:-${EFFECTIVE_PUBLIC_URL}}"
export SIGNIN_URL="${SIGNIN_URL:-${CONSOLE_URL}}"
export PROFILE_URL="${PROFILE_URL:-${CONSOLE_URL}}"
export TRUST_PROXY="${TRUST_PROXY:-1}"

if [[ -n "$RAW_PUBLIC_URL" ]]; then
  export PUBLIC_CORE_URL="${PUBLIC_CORE_URL:-${RAW_PUBLIC_URL}}"
  export AG_PUBLIC_URL="${RAW_PUBLIC_URL}"
fi
if [[ -n "${COOKIE_DOMAIN:-}" ]]; then
  export COOKIE_DOMAIN="${COOKIE_DOMAIN}"
fi

# WebAuthn defaults covering localhost, 127.0.0.1, --hostname, and any multi-subdomain origins
PUBLIC_HOST_PORT="${EFFECTIVE_PUBLIC_URL#http://}"
PUBLIC_HOST_PORT="${PUBLIC_HOST_PORT#https://}"
PUBLIC_HOST="${PUBLIC_HOST_PORT%%:*}"
PUBLIC_HOST="${PUBLIC_HOST%%/*}"

export WEBAUTHN_RP_ID="${WEBAUTHN_RP_ID:-${PUBLIC_HOST:-localhost}}"
if [[ -z "${WEBAUTHN_ORIGINS:-}" ]]; then
  DEFAULT_WEBAUTHN_ORIGINS="http://localhost:${GATEWAY_PORT},http://127.0.0.1:${GATEWAY_PORT},${EFFECTIVE_PUBLIC_URL}"
  for extra_origin in "${CONSOLE_URL:-}" "${SIGNIN_URL:-}" "${PROFILE_URL:-}" "${PUBLIC_CORE_URL:-}"; do
    extra_origin="${extra_origin%/}"
    if [[ -n "$extra_origin" && ",$DEFAULT_WEBAUTHN_ORIGINS," != *",$extra_origin,"* ]]; then
      DEFAULT_WEBAUTHN_ORIGINS="${DEFAULT_WEBAUTHN_ORIGINS},${extra_origin}"
    fi
  done
  export WEBAUTHN_ORIGINS="$DEFAULT_WEBAUTHN_ORIGINS"
fi

# Match production defaults on first boot: disable Passkey and Passwordless sign-in unless explicitly enabled
export WEBAUTHN_ENABLED="${WEBAUTHN_ENABLED:-false}"
export PASSWORDLESS_MAGIC_LINK_ENABLED="${PASSWORDLESS_MAGIC_LINK_ENABLED:-false}"
export PASSWORDLESS_EMAIL_OTP_ENABLED="${PASSWORDLESS_EMAIL_OTP_ENABLED:-false}"
export PASSWORDLESS_SMS_OTP_ENABLED="${PASSWORDLESS_SMS_OTP_ENABLED:-false}"

# Render Nginx gateway config
sed \
  -e "s|__GATEWAY_PORT__|${GATEWAY_PORT}|g" \
  -e "s|__CORE_PORT__|${CORE_PORT}|g" \
  -e "s|__CONSOLE_PORT__|${CONSOLE_PORT}|g" \
  /etc/nginx/angkorgate.conf.template > /tmp/nginx-angkorgate.conf

nginx -t -c /tmp/nginx-angkorgate.conf >/dev/null

# Run PostgreSQL migrations in production mode only when PostgreSQL is already configured
SHOULD_RUN_PG_MIGRATIONS=0
if [[ "$COMMAND" == "start" ]] && [[ "${AG_SKIP_MIGRATIONS:-false}" != "true" ]]; then
  if [[ ( "${DB_TYPE:-}" == "postgres" || "${DB_TYPE:-}" == "postgresql" ) && -n "${DB_HOST:-}" ]]; then
    SHOULD_RUN_PG_MIGRATIONS=1
  elif [[ ( "$CONFIG_DB_TYPE" == "postgres" || "$CONFIG_DB_TYPE" == "postgresql" ) && ( -z "${DB_TYPE:-}" || "${DB_TYPE:-}" == "postgres" || "${DB_TYPE:-}" == "postgresql" ) ]]; then
    SHOULD_RUN_PG_MIGRATIONS=1
  fi
fi

if [[ "$SHOULD_RUN_PG_MIGRATIONS" -eq 1 ]]; then
  echo "[angkorgate] Running PostgreSQL migrations..."
  (
    cd /app/angkorgate-core
    NODE_ENV="$CORE_NODE_ENV" ./node_modules/.bin/typeorm migration:run -d dist/database/data-source.js
  )
fi

CORE_PID=""
CONSOLE_PID=""
NGINX_PID=""

shutdown() {
  local exit_code="${1:-0}"
  echo "[angkorgate] Shutting down..."
  for pid in "$NGINX_PID" "$CONSOLE_PID" "$CORE_PID"; do
    if [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null; then
      kill -TERM "$pid" 2>/dev/null || true
    fi
  done
  wait || true
  exit "$exit_code"
}

trap 'shutdown 0' SIGTERM SIGINT

echo "[angkorgate] Starting AngkorGate (${COMMAND}) on port ${GATEWAY_PORT}..."
echo "[angkorgate] OIDC Issuer: ${OIDC_ISSUER}"

# 1. Start Core (NestJS) on internal loopback
(
  cd /app/angkorgate-core
  export NODE_ENV="$CORE_NODE_ENV"
  export PORT="$CORE_PORT"
  exec node dist/main
) &
CORE_PID=$!

# Wait for Core to accept requests before starting Console & Nginx
for _ in $(seq 1 60); do
  if ! kill -0 "$CORE_PID" 2>/dev/null; then
    echo "[angkorgate] Core process exited unexpectedly during startup." >&2
    wait "$CORE_PID" || exit 1
  fi
  if curl -fsS "http://127.0.0.1:${CORE_PORT}/" >/dev/null 2>&1; then
    break
  fi
  sleep 0.5
done

if ! curl -fsS "http://127.0.0.1:${CORE_PORT}/" >/dev/null 2>&1; then
  echo "[angkorgate] Timed out waiting for Core on port ${CORE_PORT}." >&2
  shutdown 1
fi

# 2. Start Console (Next.js standalone) on internal loopback
(
  cd /app/angkorgate-console
  export NODE_ENV=production
  export HOSTNAME="127.0.0.1"
  export PORT="$CONSOLE_PORT"
  export CORE_API_URL="http://127.0.0.1:${CORE_PORT}"
  exec node server.js
) &
CONSOLE_PID=$!

for _ in $(seq 1 40); do
  if ! kill -0 "$CONSOLE_PID" 2>/dev/null; then
    echo "[angkorgate] Console process exited unexpectedly during startup." >&2
    wait "$CONSOLE_PID" || exit 1
  fi
  if curl -fsS -o /dev/null "http://127.0.0.1:${CONSOLE_PORT}/login" 2>/dev/null; then
    break
  fi
  sleep 0.5
done

# 3. Start Nginx gateway on public port
nginx -c /tmp/nginx-angkorgate.conf -g "daemon off;" &
NGINX_PID=$!

echo "[angkorgate] Ready on http://127.0.0.1:${GATEWAY_PORT} (and ${EFFECTIVE_PUBLIC_URL})"

# Exit if any critical process terminates unexpectedly
wait -n "$CORE_PID" "$CONSOLE_PID" "$NGINX_PID"
EXIT_CODE=$?
echo "[angkorgate] A managed process exited with status ${EXIT_CODE}; stopping container." >&2
shutdown "$EXIT_CODE"
