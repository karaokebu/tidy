# terraform

Worker が使う、Worker 以外の Cloudflare のリソースと、New Relic のダッシュボード・アラートを定義する。Worker そのもの (スクリプト、Durable Object、プレビュー、secret) は `apps/worker/cloudflare.config.ts` と `cf deploy` / `cf previews` が持つ。

```
terraform/
├── environments/          環境ごとのルート。state も環境ごとに分ける
│   ├── dev/
│   └── production/
├── modules/
│   └── newrelic/          Worker 1 つぶんのダッシュボードとアラート
└── scripts/
    └── bootstrap-state.sh  state を置く R2 バケットを cf CLI で作る (最初の 1 回だけ)
```

| 環境         | 作るもの                                                                           | 使う Worker                                    |
| ------------ | ---------------------------------------------------------------------------------- | ---------------------------------------------- |
| `dev`        | MoQ relay `karaokebu-dev`、New Relic のダッシュボードとアラート `karaokebu-dev`    | `karaokebu-dev` と、そのプレビュー `pr-<番号>` |
| `production` | MoQ relay `karaokebu-production`、New Relic のダッシュボードとアラート `karaokebu` | `karaokebu`                                    |

## 最初の 1 回

state は R2 のバケット `karaokebu-tfstate` に、S3 互換の backend で置く。バケットは Terraform では管理せず、cf CLI で作る。

```sh
pnpm --filter worker exec cf auth login   # karaokebu のアカウントで
CLOUDFLARE_ACCOUNT_ID=<アカウント ID> terraform/scripts/bootstrap-state.sh
```

`terraform/.env` (git の管理外) には、リポジトリの secret と同じ値を書く。

```sh
AWS_ACCESS_KEY_ID=<R2 のトークンの ID>
AWS_SECRET_ACCESS_KEY=<R2 のトークンの値の SHA-256>
AWS_ENDPOINT_URL_S3=https://<アカウント ID>.r2.cloudflarestorage.com
TF_VAR_cloudflare_account_id=<アカウント ID>
CLOUDFLARE_API_TOKEN=<Terraform を動かすトークン>
NEW_RELIC_API_KEY=<New Relic のユーザー API キー (NRAK- で始まる)>
NEW_RELIC_ACCOUNT_ID=<New Relic のアカウント ID>
TF_VAR_discord_webhook_url=<本番のアラートを流す Discord の Webhook の URL。空でもよい>
```

## 普段の使い方

```sh
set -a && source terraform/.env && set +a

cd terraform/environments/dev
terraform init
terraform plan
terraform apply
```

## GitHub Actions

`.github/workflows/terraform.yml` が、PR では `fmt` と `validate` だけを、`main` への push と手動実行では dev と production を順に `apply` する。secret はデプロイのワークフローと同じリポジトリの secret (`CLOUDFLARE_API_TOKEN` / `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` / `CLOUDFLARE_ACCOUNT_ID` / `NEW_RELIC_API_KEY` / `NEW_RELIC_ACCOUNT_ID` / `DISCORD_WEBHOOK_URL`) を読む。

## New Relic

Worker のログとトレースは OpenTelemetry で New Relic に届く (送り先の作り方は `dev-workflow` スキル)。`modules/newrelic` が、Worker の名前 (`service.name`) で絞ったダッシュボードとアラートを環境ごとに作る。

- ダッシュボード: `/api/*` のルートごとの所要時間・件数・ステータス (アクセスログの `route` / `durationMs` / `status` から)、Worker 全体の所要時間と異常終了 (トレースから)、オンラインの部屋と端末の数 (部屋が出入りのたびに出す `room_connections` のログから)、画面側の Core Web Vitals・表示時間・JavaScript のエラー・通信 (Browser monitoring から)、映像の受信と送信の状態 (タイルと管理画面が 10 秒ごとに送る PageAction の `streamHealth` / `publishHealth` と、映像のエラーから)
- 死活監視: Synthetics の ping が、利用者が開く URL (`https://tidy.stream` / `https://dev.tidy.stream`) を東京・シンガポール・米国西海岸から 1 分おきに開く。証明書の期限切れも失敗になる
- アラート: 利用者に影響が出ているときだけ開く。しきい値は固定で、いつもの値との比較 (ベースライン) は使わない。本番だけ Discord に通知する (Webhook の URL は secret `DISCORD_WEBHOOK_URL`。空なら通知しない)。dev は New Relic の画面に出るだけ

  | 条件                                  | 開くとき                                                                      |
  | ------------------------------------- | ----------------------------------------------------------------------------- |
  | 外から開けない                        | 2 か所以上の監視地点で ping が失敗し、それが 4 分続いた                       |
  | API が 5xx を返している               | `/api/*` の 5xx が 5 分間に 5 件以上                                          |
  | Worker が例外や資源の上限で落ちている | 例外・CPU 時間・メモリの上限で終わったリクエストが 5 分間に 5 件以上          |
  | エラーログが続けて出ている            | `console.error` が 5 分間に 5 件以上。存在しないパスへの 404 はログに出さない |

  所要時間とリクエスト数はアラートにせず、ダッシュボードで見る

ダッシュボードの URL は `terraform output newrelic_dashboard_url` で出る。

### Browser monitoring

`modules/newrelic` は、Worker と同じ名前のブラウザアプリ (`newrelic_browser_application`) も環境ごとに作る。画面側は `@newrelic/browser-agent` を `apps/frontend/src/app/entry.client.tsx` で起動し、ページの表示時間、JavaScript のエラー、`fetch` の所要時間を送る。セッションリプレイは送らない。

エージェントの設定 (`info` / `init` / `loader_config`。ライセンスキーやアプリの ID など、ページに埋め込まれる公開の値) は、ビルドのときに環境変数 `NEW_RELIC_BROWSER_CONFIG` から読む。デプロイのワークフローは GitHub の Environment (`dev` / `production`) の変数から渡すので、ブラウザアプリを作った・作り直したときに一度だけ入れる。

```sh
cd terraform/environments/dev
terraform output -raw newrelic_browser_config | gh variable set NEW_RELIC_BROWSER_CONFIG --env dev

cd ../production
terraform output -raw newrelic_browser_config | gh variable set NEW_RELIC_BROWSER_CONFIG --env production
```

変数が空のビルド (手元、PR プレビュー) ではエージェントは動かない。変数を入れたあとの次のデプロイから届き始める。

## relay のトークン

relay のトークンは Terraform の外で、`scripts/issue-relay-tokens.sh` が Cloudflare API で発行する。値は発行したときのレスポンスにしか出ないので、state には残さず、そのまま Worker の secret に入れる。

- `MOQ_RELAY_PUBLISH_TOKEN`: publish と subscribe ができるトークン
- `MOQ_RELAY_SUBSCRIBE_TOKEN`: subscribe だけのトークン
- `MOQ_RELAY_ID`: relay の ID。CAT の `aud` に入れる

dev では、同じ値を Worker Previews の Base 設定 (これから作られる Preview が受け継ぐ) と、動いている Preview にも入れる。Preview は Worker 本体の secret を受け継がないので、relay を作り直したときにここを入れ直さないと、Preview だけ古い relay につなぎ続ける。CAT の署名鍵 `MOQ_CAT_SIGNING_KEY` はこのスクリプトでは入れないので、Base 設定にも手で入れておく。

## CAT 認可

draft-18 の relay では、relay のトークンに加えて CAT (Common Access Token) でアクセスできる名前空間を絞る。PuzzleRoom が部屋ごとに publish 用 (配信する管理画面) と subscribe 用 (タイル) の 2 つを [moqt-cat](https://github.com/mono0218/moqt-cat-ts) で ES256 で署名して発行し、WebSocket で配る。範囲は `karaokebu/<部屋の番号>` の名前空間で、有効期限は 24 時間 (12 時間ごとに作り直す)。

draft-18 の relay 専用。CAT は SETUP の認可トークン (種類 1) で送る。`moqt` クレーム (327) の形は `cat-token 0.3.0-alpha.2` (Cloudflare の relay が検証に使う版) に合わせている。relay の draft を上げるときは、CAT の送り方とクレームの形も確かめ直す。

CAT の設定は Terraform のプロバイダにまだないので、ダッシュボードの relay の画面で環境ごとに一度だけ設定する。

1. 鍵を作る

   ```sh
   openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256 -out cat.key
   openssl pkey -in cat.key -pubout -out cat.pub.pem
   ```

2. 秘密鍵を Worker の secret `MOQ_CAT_SIGNING_KEY` に入れる (PKCS#8 の PEM をそのまま)
3. ダッシュボードの relay の「CAT 認可」で、発行者に `https://tidy.stream`、検証キーに `cat.pub.pem` の中身を登録する
4. タイルと管理画面でライブがつながることを確かめてから、「CAT 認可が必要」をオンにする

`MOQ_CAT_SIGNING_KEY` か `MOQ_RELAY_ID` がない Worker は CAT を送らない。鍵を替えるときは、新しい公開鍵を今の鍵の横に足し、反映されてから secret を入れ替え、古い公開鍵を消す。relay を作り直したときは CAT の設定もやり直す。

`apply` で relay が作られた・作り直されたときは、ワークフローが続けてこのスクリプトを動かす。トークンの期限は 1 年なので、それより前に Actions から Terraform を `issue_relay_tokens` を付けて手動実行し、発行し直す。発行し直すと、同じ Worker 向けに前に発行したトークンは消える。
