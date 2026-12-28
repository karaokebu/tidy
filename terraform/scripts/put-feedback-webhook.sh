#!/usr/bin/env bash
set -euo pipefail

: "${CLOUDFLARE_API_TOKEN:?}"
: "${TF_VAR_cloudflare_account_id:?}"
: "${FEEDBACK_DISCORD_WEBHOOK_URL:?}"
worker=${1:?Worker の名前を渡す}
previews=${2:-false}

if [[ "$FEEDBACK_DISCORD_WEBHOOK_URL" != https://discord.com/api/webhooks/* ]]; then
  echo "FEEDBACK_DISCORD_WEBHOOK_URL が Discord の Webhook の URL ではない" >&2
  exit 1
fi

api="https://api.cloudflare.com/client/v4/accounts/$TF_VAR_cloudflare_account_id"

call() {
  curl -fsS -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" "$@"
}

jq -nc --arg text "$FEEDBACK_DISCORD_WEBHOOK_URL" \
  '{name: "FEEDBACK_DISCORD_WEBHOOK_URL", text: $text, type: "secret_text"}' \
  | call -X PUT -H "Content-Type: application/json" "$api/workers/scripts/$worker/secrets" --data @- >/dev/null

if [[ "$previews" == "true" ]]; then
  env=$(jq -nc --arg text "$FEEDBACK_DISCORD_WEBHOOK_URL" \
    '{FEEDBACK_DISCORD_WEBHOOK_URL: {type: "secret_text", text: $text}}')
  merge_patch() {
    call -X PATCH -H "Content-Type: application/merge-patch+json" "$@"
  }
  jq -nc --argjson env "$env" '{previews_base_config: {env: $env}}' \
    | merge_patch "$api/workers/workers/$worker" --data @- >/dev/null
  if names=$(call "$api/workers/workers/$worker/previews" | jq -r '.result[]?.name // empty'); then
    for preview in $names; do
      jq -nc --argjson env "$env" '{env: $env}' \
        | merge_patch "$api/workers/workers/$worker/previews/$preview/deployments/latest" --data @- >/dev/null \
        || echo "::warning::Preview $preview の secret を入れられなかった" >&2
    done
  else
    echo "::warning::Preview の一覧を取れなかった。動いている Preview には入れていない" >&2
  fi
fi

echo "Worker $worker の secret に Discord の Webhook の URL を入れた" >&2
