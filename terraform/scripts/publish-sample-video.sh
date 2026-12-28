#!/usr/bin/env bash
set -euo pipefail

: "${CLOUDFLARE_ACCOUNT_ID:?CLOUDFLARE_ACCOUNT_ID を karaokebu のアカウント ID にしてから実行する}"
file=${1:?アップロードする big-buck-bunny-1440p30.mp4 のパスを渡す}

bucket=karaokebu-assets
zone=tidy.stream
domain="assets.$zone"
key=big-buck-bunny-1440p30.mp4
root=$(cd "$(dirname "$0")/../.." && pwd)
file=$(cd "$(dirname "$file")" && pwd)/$(basename "$file")
cf() { pnpm --dir "$root" --filter worker exec cf "$@"; }

zone_id=$(cf zones list --name "$zone" | jq -er '.[0].id')

if ! cf r2 buckets get "$bucket" >/dev/null 2>&1; then
  cf r2 buckets create --name "$bucket" --location-hint apac
fi

cf r2 buckets cors replace "$bucket" --force \
  --rules '[{"allowed": {"methods": ["GET", "HEAD"], "origins": ["*"]}, "maxAgeSeconds": 86400}]'

cf r2 objects put "$key" --bucket-name "$bucket" --content-type video/mp4 --file "$file"

if ! cf r2 buckets domains custom get "$domain" --bucket-name "$bucket" >/dev/null 2>&1; then
  cf r2 buckets domains custom create "$bucket" --domain "$domain" --zone-id "$zone_id" --enabled --min-tls 1.2
fi

echo "https://$domain/$key で公開した" >&2
