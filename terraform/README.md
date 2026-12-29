# terraform

Worker が使う、Worker 以外の Cloudflare のリソースと、New Relic のダッシュボード・アラートを定義する。Worker そのもの (スクリプト、Durable Object、プレビュー、secret) は `apps/worker/cloudflare.config.ts` と `cf deploy` / `cf previews` が持つ。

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

アラートは、利用者に影響が出ているときだけ開く。しきい値は固定で、いつもの値との比較は使わない。所要時間とリクエスト数はアラートにせず、ダッシュボードで見る。Discord に通知するのは本番だけで、dev は New Relic の画面に出るだけ。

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

遊ばれ方は `PageAction` で送る。送信は `apps/frontend/src/shared/lib/monitoring.ts` の `track()` に、送る条件は `apps/frontend/src/entities/puzzle/model/play-events.ts` にまとめてある。

| `actionName`    | 送る端末       | 送るとき                                                                             |
| --------------- | -------------- | ------------------------------------------------------------------------------------ |
| `room_created`  | ホスト         | 部屋を作った                                                                         |
| `device_joined` | 参加したスマホ | 部屋に入れた (端末ごとに 1 回)                                                       |
| `setup_step`    | 参加したスマホ | 準備の画面 (`step`) に初めて着いた (タブと部屋ごとに 1 回ずつ)                       |
| `game_started`  | ホスト         | ロビーか完成の状態から遊び始めた (途中のシャッフルは含めない)                        |
| `game_finished` | ホスト         | 完成した。`playSec` は画面に出る秒数で、途中のシャッフルや参加があると数え直しになる |

`step` は `fullscreen` / `prepare` / `calibrate` / `guide` / `ready` で、端末に要らない画面は飛ばされる。どこで止まったかは `clientId` ごとの最後の `step` で見る。`daysSinceFirst` は、そのブラウザが最初にイベントを送った日からの日数 (初日は 0)。ブラウザを見分ける ID は送らない。

`source` は流入元 (`invite` / `utm_source` / リファラーのホスト名 / `unknown`)、`deviceCount` はホストの画面も含めた台数。

`roomKey` はサーバーのログの `room` と同じ値。4 桁の部屋番号は使い回されるので、部屋ごとの集計には、開くたびに変わる `roomSession` を使う。部屋番号はエージェントの `obfuscate` で伏せてから送る。

ホストの画面は操作用 (`admin`) と配信用 (`publisher`) の 2 本の WebSocket を張るので、`room_connections` の `sockets` はホストだけで 2 になる。台数は `devices` で見る。ダッシュボードの「部屋」ページの端末の数も `devices` の合計で、ホストの画面を 1 台と数える。

これらのイベントはダッシュボードの「ゲーム」ページにまとめてある (作成から完走までのファネル、流入元、プレイ時間、準備で止まった画面、再訪の割合)。

## relay のトークン

relay のトークンは Terraform の外で、`scripts/issue-relay-tokens.sh` が Cloudflare API で発行する。値は発行したときのレスポンスにしか出ないので、state には残さず、そのまま Worker の secret に入れる。

- `MOQ_RELAY_PUBLISH_TOKEN`: publish と subscribe ができるトークン
- `MOQ_RELAY_SUBSCRIBE_TOKEN`: subscribe だけのトークン
- `MOQ_RELAY_ID`: relay の ID。CAT の `aud` に入れる

dev では、同じ値を Worker Previews の Base 設定 (これから作られる Preview が受け継ぐ) と、動いている Preview にも入れる。Preview は Worker 本体の secret を受け継がないので、relay を作り直したときにここを入れ直さないと、Preview だけ古い relay につなぎ続ける。CAT の署名鍵 `MOQ_CAT_SIGNING_KEY` はこのスクリプトでは入れないので、Base 設定にも手で入れておく。

`apply` で relay が作られた・作り直されたときは、ワークフローが続けてこのスクリプトを動かす。トークンの期限は 1 年なので、それより前に Actions から Terraform を `issue_relay_tokens` を付けて手動実行し、発行し直す。発行し直すと、同じ Worker 向けに前に発行したトークンは消える。

## フィードバックの Webhook

画面のフィードバックフォームは `/api/feedback` に送られ、Worker が secret `FEEDBACK_DISCORD_WEBHOOK_URL` の Webhook で Discord のチャンネルに投稿する。secret がない Worker は投稿せず、内容をログに出す。

Discord のチャンネルの設定で Webhook を作り、「ウェブフック URL をコピー」を押してから、次を実行する。

```sh
terraform/scripts/set-feedback-webhook.sh
```

クリップボードの URL をリポジトリの secret `FEEDBACK_DISCORD_WEBHOOK_URL` に入れ、`.github/workflows/feedback-webhook.yml` を起動する。ワークフローは `scripts/put-feedback-webhook.sh` で、`karaokebu` と `karaokebu-dev`、Worker Previews の Base 設定、動いている Preview に同じ値を入れる。チャンネルを替えるときも同じコマンドを使う。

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
