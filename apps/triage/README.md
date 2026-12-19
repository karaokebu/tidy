# triage

New Relic のアラートを Discord に投稿し、そのスレッドで調査を進める Worker (`karaokebu-triage`)。アプリ本体の Worker とは別にデプロイする。

```
New Relic ──POST /newrelic──▶ triage ──▶ Discord にアラートを投稿し、スレッドを作る
                                └──▶ Anthropic の Managed Agents で調査のセッションを始める
Anthropic ──POST /anthropic/webhook──▶ triage ──▶ エージェントの報告をスレッドに投稿する
Discord ──POST /discord/interactions (/ask)──▶ triage ──▶ 同じセッションに質問を送る
```

| 場所                      | 置くもの                                                                                    |
| ------------------------- | ------------------------------------------------------------------------------------------- |
| `src/app.ts`              | 3 つのエンドポイント                                                                        |
| `src/alert.ts`            | New Relic から受け取る JSON の形、Discord の埋め込み、調査の最初の依頼文                    |
| `src/discord.ts`          | Discord の署名の検証と REST の呼び出し                                                      |
| `src/investigation.ts`    | セッションの開始・質問の送信・報告の読み出し。1 件の調査の費用の上限もここ (`BUDGET_CENTS`) |
| `src/directory.ts`        | Durable Object。問題・スレッド・セッションの対応と、投稿済みの発言を覚える                  |
| `agent/system-prompt.md`  | エージェントへの指示                                                                        |
| `src/managed-agents.json` | Anthropic 側のエージェント・環境・保管庫の ID。`pnpm --filter triage provision` が書き込む  |

エージェントは Anthropic 側のサンドボックスで動き、New Relic (NerdGraph)、Cloudflare (`cf` CLI)、このリポジトリを読む。New Relic のキーと Cloudflare のトークンは Anthropic の保管庫に置き、サンドボックスには実物を渡さない (それぞれ `api.newrelic.com` と `api.cloudflare.com` 宛てのリクエストのヘッダーにだけ差し込まれる)。届く先はこの 2 つと `github.com`、それに `cf` を入れるためのパッケージの配布元に絞ってある。

## 最初の 1 回

1. Discord の Developer Portal でアプリを作り、bot をサーバーに入れる。権限は「メッセージを送る」「公開スレッドを作る」「スレッドでメッセージを送る」と、スコープ `applications.commands`
2. Anthropic の Console で API キーを作る。調査用に、New Relic のユーザー API キーと、Cloudflare の読み取り専用の API トークン (Workers のスクリプトと observability の読み取り) を、デプロイや Terraform 用とは別に作る。キーの権限でできることはエージェントにもできるので、書き込みのできるキーは渡さない
3. Anthropic 側のリソースを作り、書き換わった `src/managed-agents.json` をコミットする

   ```sh
   ANTHROPIC_API_KEY=... TRIAGE_NEW_RELIC_API_KEY=... TRIAGE_CLOUDFLARE_API_TOKEN=... \
     NEW_RELIC_ACCOUNT_ID=... CLOUDFLARE_ACCOUNT_ID=... pnpm --filter triage provision
   ```

4. main にマージして Worker をデプロイし、シークレットを入れる

   | 名前                            | 値                                                          |
   | ------------------------------- | ----------------------------------------------------------- |
   | `ANTHROPIC_API_KEY`             | Anthropic の API キー                                       |
   | `ANTHROPIC_WEBHOOK_SIGNING_KEY` | 手順 5 で出る `whsec_...`                                   |
   | `DISCORD_APPLICATION_ID`        | アプリの ID                                                 |
   | `DISCORD_PUBLIC_KEY`            | アプリの公開鍵                                              |
   | `DISCORD_BOT_TOKEN`             | bot のトークン                                              |
   | `DISCORD_GUILD_ID`              | `/ask` を使えるサーバーの ID                                |
   | `DISCORD_CHANNEL_ID`            | アラートを投稿するチャンネルの ID                           |
   | `ALERT_WEBHOOK_TOKEN`           | New Relic が `Authorization: Bearer` で送る、自分で決めた値 |

5. Anthropic の Console の Webhooks に `https://<Worker の URL>/anthropic/webhook` を登録し、`session.status_idled` と `session.status_terminated` を購読する
6. Discord の Developer Portal の Interactions Endpoint URL に `https://<Worker の URL>/discord/interactions` を入れる
7. `/ask` を登録する

   ```sh
   DISCORD_APPLICATION_ID=... DISCORD_GUILD_ID=... DISCORD_BOT_TOKEN=... pnpm --filter triage register-commands
   ```

指示文 (`agent/system-prompt.md`) や環境の設定を変えたら、手順 3 のコマンドをもう一度実行する。エージェントが新しい版になり、次の調査から使われる。調査用のキーの名前を `TRIAGE_` で始めているのは、デプロイ用の `CLOUDFLARE_API_TOKEN` をうっかり渡さないため。保管庫にすでにあるキーは作り直さない。

## 確かめ方

```sh
pnpm --filter triage typecheck
pnpm --filter triage test
```

デプロイ後は、New Relic の代わりに手でアラートを送って流れを確かめられる。

```sh
curl -X POST https://<Worker の URL>/newrelic \
  -H "Authorization: Bearer $ALERT_WEBHOOK_TOKEN" -H "Content-Type: application/json" \
  -d '{"issueId":"test-1","issueUrl":"https://one.newrelic.com/","state":"ACTIVATED","title":"テストのアラート","priority":"Critical","conditionName":"API の 5xx がいつもより多い","worker":"karaokebu"}'
```
