#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="$SCRIPT_DIR/.env"
ENV_EXAMPLE="$SCRIPT_DIR/.env.example"
TMP_ENV_FILE="$ENV_FILE.tmp.$$"
WITH_TUNNEL=false

cleanup() {
  rm -f "$TMP_ENV_FILE"
}
trap cleanup EXIT

if [[ ! -f "$ENV_EXAMPLE" ]]; then
  echo 'The .env.example file is missing. Run this script from the project root.' >&2
  exit 1
fi

if [[ $# -gt 0 ]]; then
  if [[ $# -eq 1 && "$1" == "--with-tunnel" ]]; then
    WITH_TUNNEL=true
  else
    echo 'Usage: ./setup-local.sh [--with-tunnel]' >&2
    exit 1
  fi
fi

if command -v docker.exe >/dev/null 2>&1; then
  DOCKER=docker.exe
else
  DOCKER=docker
fi

if ! "$DOCKER" info >/dev/null 2>&1; then
  echo 'Docker Desktop or Docker Engine is not running. Start it and run this script again.' >&2
  exit 1
fi

if [[ ! -f "$ENV_FILE" ]]; then
  cp "$ENV_EXAMPLE" "$ENV_FILE"
fi

get_env_value() {
  local key="$1"
  local value
  value="$(grep -E "^${key}=" "$ENV_FILE" | tail -n 1 | cut -d '=' -f 2- || true)"
  value="$(printf '%s' "$value" | sed 's/^[[:space:]]*//;s/[[:space:]]*$//')"
  printf '%s' "$value"
}

set_env_value() {
  local key="$1"
  local value="$2"

  awk -v key="$key" -v value="$value" '
    BEGIN { FS=OFS="="; found=0 }
    $1 == key {
      print key "=" value
      found=1
      next
    }
    { print }
    END {
      if (!found) {
        print key "=" value
      }
    }
  ' "$ENV_FILE" > "$TMP_ENV_FILE"

  mv "$TMP_ENV_FILE" "$ENV_FILE"
}

is_placeholder() {
  local value="$1"
  [[ -z "$value" || "$value" == your-* || "$value" == replace-* ]]
}

random_secret() {
  "$DOCKER" run --rm node:22-bookworm-slim node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
}

ensure_secret() {
  local key="$1"
  local current
  current="$(get_env_value "$key")"

  if is_placeholder "$current"; then
    local generated
    generated="$(random_secret)"
    set_env_value "$key" "$generated"
  fi
}

read_oauth_value() {
  local prompt="$1"
  local current="$2"
  local secret="$3"
  local value

  if ! is_placeholder "$current"; then
    printf '%s' "$current"
    return
  fi

  if [[ "$secret" == true ]]; then
    printf '%s: ' "$prompt" >&2
    read -rs value
    printf '\n' >&2
  else
    printf '%s: ' "$prompt" >&2
    read -r value
  fi

  if is_placeholder "$value"; then
    echo 'A valid GitHub OAuth value is required.' >&2
    exit 1
  fi

  printf '%s' "$value"
}

ensure_secret SESSION_SECRET
ensure_secret TOKEN_ENCRYPTION_KEY
ensure_secret GITHUB_WEBHOOK_SECRET

client_id="$(read_oauth_value 'Enter your GitHub OAuth Client ID' "$(get_env_value GITHUB_CLIENT_ID)" false)"
set_env_value GITHUB_CLIENT_ID "$client_id"

client_secret="$(read_oauth_value 'Enter your GitHub OAuth Client Secret' "$(get_env_value GITHUB_CLIENT_SECRET)" true)"
set_env_value GITHUB_CLIENT_SECRET "$client_secret"

compose_args=(compose)
if [[ "$WITH_TUNNEL" == true ]]; then
  compose_args+=(--profile tunnel)
fi
compose_args+=(up --build -d)

if ! "$DOCKER" "${compose_args[@]}"; then
  echo 'Docker Compose could not start the application. Check the service logs.' >&2
  exit 1
fi

"$DOCKER" compose ps

printf '\nLocal services are ready:\n'
printf 'Angular:       http://localhost:4200\n'
printf 'API health:    http://localhost:3000/api/health\n'
printf 'Swagger UI:    http://localhost:3000/api-docs\n'
printf 'Mongo Express: http://localhost:8081\n'

if [[ "$WITH_TUNNEL" == true ]]; then
  printf '\nCloudflare tunnel logs:\n'
  printf 'Run: %s compose logs -f tunnel\n' "$DOCKER"
fi

printf '\nExisting secrets in .env were preserved and were not printed.\n'
