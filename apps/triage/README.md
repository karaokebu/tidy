# triage

New Relic のアラートを Discord に投稿し、そのスレッドで調査を進める Worker (`karaokebu-triage`)。アプリ本体の Worker とは別にデプロイする。調査はすべて Cloudflare の中で動き、外に出るのはモデルの呼び出し (Claude API) だけ。API キーは使わず、Cloudflare の OIDC で認証する。

```
New Relic ──POST /newrelic──▶ triage ──▶ Discord にアラートを投稿し、スレッドを作る
Discord ──POST /discord/interactions (/ask)──┐
                                             ▼
                          Investigation (スレッドごとの Durable Object)
                            ├─ Claude を呼び、bash の実行を繰り返す
                            ├─ 会話の履歴を保存する
                            ├─ コンテナでコマンドを実行する (curl / git / cf / jq)
                            │    └─ 外への通信は Egress が中継し、読み取りだけ通してキーを付ける
                            └─ まとまった報告を Discord のスレッドに投稿する
```

| 場所                          | 置くもの                                                                                                      |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `src/worker.ts`               | Worker の入口。Durable Object と `Egress` の re-export と、`ctx.exports` を env として渡すことだけ            |
| `src/index.ts`                | Hono アプリ。2 つのルートをつなぐ                                                                             |
| `src/routes/newrelic/`        | `POST /newrelic`。New Relic から受け取る JSON の形、Discord の埋め込み、調査の最初の依頼文 (`alert.ts`)       |
| `src/routes/discord/`         | `POST /discord/interactions` (`/ask`)。署名の検証と interaction の形 (`interaction.ts`)                       |
| `src/server/investigation.ts` | 調査を動かす Durable Object。モデルの呼び出しとコマンドの実行のループ、履歴、費用の上限 (`BUDGET_USD`) を持つ |
| `src/server/system-prompt.ts` | エージェントへの指示                                                                                          |
| `src/server/egress.ts`        | コンテナから外に出る通信の中継。通す宛先と操作 (`egressRule`) を決め、New Relic と Cloudflare のキーを付ける  |
| `src/server/directory.ts`     | Durable Object。New Relic の問題と Discord のスレッドの対応を覚える                                           |
| `src/lib/`                    | ルートと Durable Object の両方から使うもの。Discord の REST の呼び出し (`discord.ts`) など                    |
| `src/test/`                   | テスト。`cloudflare-workers.ts` は `cloudflare:workers` の代わりに読み込むスタブ                              |
| `container/Dockerfile`        | コマンドを実行するコンテナのイメージ                                                                          |

## 守り

- コンテナはインターネット無しで起動する。外に出られるのは `api.newrelic.com`・`api.cloudflare.com`・`github.com` だけで、どれも `Egress` を通る
- `Egress` は読み取りだけを通す。New Relic は GraphQL の問い合わせ (mutation は止める)、Cloudflare は GET とログの問い合わせ、GitHub は GET と clone
- New Relic のキーと Cloudflare のトークンは Worker のシークレットにあり、`Egress` が通信に付ける。コンテナの中の環境変数は仮の値で、エージェントがコンテナの中をどう探しても実物は出てこない
- Claude の API キーは持たない。Cloudflare が Worker の OIDC トークンを Anthropic の短命なトークンに交換して付ける (`CLAUDE` バインディング)。Anthropic 側のルールは、この Cloudflare のアカウントでデプロイ済みの Worker だけを通し、できるのは Messages API の呼び出しだけ
- 調査 1 件の費用が上限に達したら止まる。調査は 10 分ごとにアラームで区切って続ける
- コンテナは 10 分使わないと止まり、中のファイルは消える。履歴は Durable Object に残るので、`/ask` で続きを聞ける

## 最初の 1 回

コンテナを使うので、Cloudflare のアカウントは Workers の有料プランにしておく。

Claude の呼び出しは Workload ID フェデレーションで認証する。Anthropic の Console の「ワークロード ID」に、発行者 `https://oidc.cloudflare.com/accounts/<Cloudflare のアカウント ID>/federated`、サービスアカウント、ルール (スコープは `workspace:inference`) を登録してあり、その ID を `cloudflare.config.ts` の `CLAUDE` に書いている。作り直したら ID を書き換える。

1. Discord の Developer Portal でアプリを作り、bot をサーバーに入れる。権限は「メッセージを送る」「公開スレッドを作る」「スレッドでメッセージを送る」と、スコープ `applications.commands`
2. 調査用に、New Relic のユーザー API キーと、Cloudflare の読み取り専用の API トークン (Workers のスクリプトと observability の読み取り) を、デプロイや Terraform 用とは別に作る
3. シークレットを入れて Worker をデプロイする。新しい Worker にはデプロイと同時にシークレットを渡す必要があるので、最初の 1 回だけは手元から `cf deploy --secrets-file <ファイル>` でデプロイする。2 回目からは main へのマージで CI がデプロイする

   | 名前                    | 値                                                          |
   | ----------------------- | ----------------------------------------------------------- |
   | `NEW_RELIC_API_KEY`     | 調査用の New Relic のユーザー API キー                      |
   | `NEW_RELIC_ACCOUNT_ID`  | New Relic のアカウント ID                                   |
   | `CLOUDFLARE_READ_TOKEN` | 調査用の、読み取り専用の Cloudflare の API トークン         |
   | `CLOUDFLARE_ACCOUNT_ID` | Cloudflare のアカウント ID                                  |
   | `DISCORD_PUBLIC_KEY`    | アプリの公開鍵                                              |
   | `DISCORD_BOT_TOKEN`     | bot のトークン                                              |
   | `DISCORD_GUILD_ID`      | `/ask` を使えるサーバーの ID                                |
   | `DISCORD_CHANNEL_ID`    | アラートを投稿するチャンネルの ID                           |
   | `ALERT_WEBHOOK_TOKEN`   | New Relic が `Authorization: Bearer` で送る、自分で決めた値 |

4. Discord の Developer Portal の Interactions Endpoint URL に `https://<Worker の URL>/discord/interactions` を入れる
5. `/ask` を登録する

   ```sh
   DISCORD_APPLICATION_ID=... DISCORD_GUILD_ID=... DISCORD_BOT_TOKEN=... pnpm --filter triage register-commands
   ```

## 確かめ方

```sh
pnpm --filter triage typecheck
pnpm --filter triage test
pnpm --filter triage build   # コンテナのイメージも組むので Docker が要る
```

デプロイ後は、New Relic の代わりに手でアラートを送って流れを確かめられる。

```sh
curl -X POST https://<Worker の URL>/newrelic \
  -H "Authorization: Bearer $ALERT_WEBHOOK_TOKEN" -H "Content-Type: application/json" \
  -d '{"issueId":"test-1","issueUrl":"https://one.newrelic.com/","state":"ACTIVATED","title":"テストのアラート","priority":"Critical","conditionName":"API の 5xx がいつもより多い","worker":"karaokebu"}'
```
