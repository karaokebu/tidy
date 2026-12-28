#!/usr/bin/env bash
set -euo pipefail

url=${FEEDBACK_DISCORD_WEBHOOK_URL:-$(pbpaste)}
url=${url//[[:space:]]/}

if [[ "$url" != https://discord.com/api/webhooks/* ]]; then
  echo "Discord で Webhook の URL をコピーしてから実行する" >&2
  exit 1
fi

printf '%s' "$url" | gh secret set FEEDBACK_DISCORD_WEBHOOK_URL
gh workflow run feedback-webhook.yml --ref main
echo "リポジトリの secret に入れ、Worker へ配るワークフローを起動した" >&2
