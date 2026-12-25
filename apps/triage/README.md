# triage

New Relic のアラートを Discord に投稿し、そのスレッドで調査を進める Worker (`karaokebu-triage`)。アプリ本体の Worker とは別にデプロイする。調査はすべて Cloudflare の中で動き、外に出るのはモデルの呼び出し (Claude API) だけ。API キーは使わず、Cloudflare の OIDC で認証する。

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

`build` はコンテナのイメージも組むので、Docker が要る。

デプロイ後は、New Relic の代わりに手でアラートを送って流れを確かめられる。

```sh
curl -X POST https://<Worker の URL>/newrelic \
  -H "Authorization: Bearer $ALERT_WEBHOOK_TOKEN" -H "Content-Type: application/json" \
  -d '{"issueId":"test-1","issueUrl":"https://one.newrelic.com/","state":"ACTIVATED","title":"テストのアラート","priority":"Critical","conditionName":"API が 5xx を返している","worker":"karaokebu"}'
```
