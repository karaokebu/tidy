---
name: dev-workflow
description: karaokebu モノレポ (pnpm workspace / 1 つの Cloudflare Worker で Hono API と React Router (SSR) を配信) の構成、開発コマンド、ローカル起動、検証、CI/デプロイ、ブランチ・PR・マージの手順。セットアップ、ローカルでの動作確認、lint・型チェック・ビルド、パッケージ追加、コミットや PR 作成のときに使う。
---

# 開発ワークフロー

## 構成

1 つの Worker が `/api/*` を backend に、それ以外を frontend に振り分ける。

| パス             | 内容                                                                                                                                                                                                                                                                                                                                                             |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/worker/`   | Worker 本体。`src/worker.ts` (振り分けと、DO クラスの re-export・`ctx.exports` を backend の env として渡すことだけ。処理は持たない)、`cloudflare.config.ts`、`vite.config.ts` (`@cloudflare/vite-plugin` + `@react-router/dev/vite`)、`react-router.config.ts` (`appDirectory` は `../frontend/src/app`)。`cf` CLI で dev / build / deploy。wrangler は使わない |
| `apps/backend/`  | Hono アプリ (`basePath("/api")`) と Durable Object (`src/durable-objects/puzzle-room/`)。DO は env の `PUZZLE_ROOM` から呼ぶ。単体ではデプロイしない                                                                                                                                                                                                             |
| `apps/frontend/` | React Router (Framework モード) + Feature-Sliced Design。構成と規約は `apps/frontend/README.md`。単体ではビルドしない                                                                                                                                                                                                                                            |
| `apps/triage/`   | アラート調査用の別の Worker (`karaokebu-triage`)。New Relic のアラートを Discord に投稿し、スレッドごとの Durable Object がコンテナでコマンドを実行しながら調査して、結果をスレッドに流す。構成と最初の設定は `apps/triage/README.md`                                                                                                                            |
| `packages/*`     | 共有パッケージ置き場 (例: `packages/shared/`)。追加したら `"name"` を付けて `workspace:*` で参照                                                                                                                                                                                                                                                                 |

依存の向きは `worker → backend` と `worker → frontend` のみ。frontend → backend は `import type { AppType } from "backend"` だけ許可し、それ以外は Oxlint (`no-restricted-imports`) でエラーになる。

Lint は Oxlint (`.oxlintrc.json`, `--type-aware` で型情報も使う)、フォーマットは Oxfmt (`.oxfmtrc.json`, import と package.json もソート) でルートから一括管理。警告もエラー扱い (`--deny-warnings`)。CSS は Stylelint (`.stylelintrc.json`)。lint には Env 型と React Router の型が要るので、clone 直後は先に `pnpm --filter worker typecheck` を実行する。
関数は `const f = () => {}` (アロー関数) で書く。パッケージ内の import は subpath imports の `#/` を使い、相対パス (`./`, `../`) は使わない (Oxlint でエラー。React Router の `./+types/*` だけ例外)。`#/` は各パッケージの `src/*` を指す (各 `package.json` の `imports`)。React Router のルートモジュール (`src/app/root.tsx`, `src/app/routes/**`) は `loader` などを併せて export するため一部ルールを緩めている。

依存はバージョンを固定する (`saveExact`)。公開から 2 日未満のバージョンは入らない (`pnpm-workspace.yaml` の `minimumReleaseAge`)。

## コマンド (ルートで実行)

```sh
pnpm install
pnpm lint            # / pnpm lint:fix
pnpm lint:style      # Stylelint (CSS) / pnpm lint:style:fix
pnpm format          # チェックのみ / pnpm format:fix で書き換え
pnpm knip            # 未使用のファイル・export・依存を検出 (設定は knip.json)
pnpm --filter backend typecheck
pnpm --filter frontend typecheck
pnpm --filter worker typecheck     # .cloudflare/types (Env 型) も再生成
pnpm --filter worker build
```

パッケージ追加は対象を明示する: `pnpm --filter backend add zod`、ルートの開発ツールは `pnpm add -Dw <pkg>`。
zsh では `workspace:*` をクォートする (`pnpm add 'backend@workspace:*'`)。

## ローカル起動

```sh
pnpm --filter worker dev    # http://localhost:5173 (画面と /api/* の両方)
```

- dev サーバーを立てずに API だけ確かめるなら、`apps/backend` で `app.request` を呼ぶ (コマンドは `add-api-route` スキルの「確認」)。`npx hono request` は subpath imports (`#/...`) を解決できないので使えない
- sandbox 内ではローカルポートを開けないので、`pnpm --filter worker dev` は sandbox の外で実行する

## 変更後の検証

コミット前に以下がすべて通ることを確認する (CI と同じ内容)。

1. `pnpm lint` / `pnpm lint:style`
2. `pnpm format`
3. `pnpm knip`
4. backend / frontend / worker の `typecheck`
5. `pnpm --filter worker build`
6. API を変えたら `app.request` で叩いて確認し、画面を変えたら `pnpm --filter worker dev` で表示を確認する。画面に差分があれば、PR に Before / After のスクショを添付する (`AGENTS.md`)

## CI / デプロイ (GitHub Actions)

| 環境          | Worker / URL                               | 更新タイミング                                    |
| ------------- | ------------------------------------------ | ------------------------------------------------- |
| dev           | `karaokebu-dev` / https://dev.tidy.stream  | main へのマージ (`deploy-dev.yml`)。手動実行も可  |
| prod          | `karaokebu` / https://tidy.stream          | main へのマージ (`deploy-prod.yml`)。手動実行も可 |
| PR プレビュー | `karaokebu-dev` のプレビュー (`pr-<番号>`) | PR ごと (`preview.yml`)                           |

- `.github/workflows/ci.yml`: PR と main への push で lint・format・knip・typecheck・build・`cf deploy --prebuilt --dry-run`
- `.github/workflows/deploy-triage.yml`: `apps/triage/**` が変わった main へのマージで `karaokebu-triage` をデプロイする
- `.github/workflows/preview.yml`: `cf previews deploy --preview-name pr-<番号>` でプレビューを出し、URL を PR にコメントする (push のたびに更新)。マージした PR のプレビューは残し、マージせずに閉じたときだけ `cf previews delete` で削除する。フォークからの PR では動かない
- Worker 名は `apps/worker/cloudflare.config.ts` で環境変数 `KARAOKEBU_ENV` から決まる。`production` のときだけ本番 (`deploy-prod.yml` が設定)、未設定なら dev。`preview` (`preview.yml` が設定) は dev と同じ Worker のプレビューで、ログとトレースを取らない。`cf` は React Router を検出して `react-router build` に委譲し、この経路は `--mode` に対応していないため `--mode` は使わない。デプロイは手元からは行わず CI に任せる
- 本番リリース: main へのマージで dev と同時に更新される。やり直すときは Actions から `Deploy (prod)` を手動実行する
- 認証はリポジトリシークレットの `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID`
- MoQ relay は `terraform/` で作り、relay を作ると `terraform.yml` がトークンを発行して Worker のシークレット `MOQ_RELAY_PUBLISH_TOKEN` / `MOQ_RELAY_SUBSCRIBE_TOKEN` に入れる。トークンの期限は 1 年 (`terraform/README.md`)
- ログとトレースは OpenTelemetry で New Relic に送る。送り先 (`newrelic-logs` / `newrelic-traces`) はアカウントに 1 つずつ `cf o11y destinations create` で作ってあり、`cloudflare.config.ts` の `observability` が名前で参照する。プレビューは対象外。ヘッダー `api-key` に New Relic のライセンスキーを入れる。ダッシュボードからの作成は事前のテスト送信で失敗するので、`--skip-preflight-check true` を付ける。`/api/*` は `apps/backend/src/lib/access-log.ts` がルートごとの所要時間を JSON のログで出す
- 画面側は New Relic の Browser monitoring (`@newrelic/browser-agent`) で、表示時間・JavaScript のエラー・`fetch` を送る。設定はビルド時の環境変数 `NEW_RELIC_BROWSER_CONFIG` (GitHub の Environment `dev` / `production` の変数) から入り、空なら動かない。プレビューと手元は対象外。値の入れ方は `terraform/README.md`
- 共通セットアップは `.github/actions/setup` (pnpm は `package.json` の `packageManager`、Node.js は `devEngines.runtime` を参照)。`uses: $/.github/actions/setup` で参照する (`./` だと lockfile の対象外になる)
- Actions は完全なバージョンタグ (`@v7.0.1`) で指定し、SHA は `.github/workflows/actions.lock` で固定する。`uses:` を追加・変更したら `gh actions-lock` で lockfile を更新する (`gh extension install github/gh-actions-lock`)。CI の `actions-lock.yml` が `--verify` で検証する

## ブランチ・PR・マージ

- `main` に直接コミットしない。`feat/...` / `chore/...` / `fix/...` / `ci/...` ブランチを切る
- コミットメッセージは Conventional Commits (`feat(backend): ...`) で、型とスコープの後ろは日本語で書く (`AGENTS.md`)
- PR は `gh pr create --base main`。タイトルと本文は日本語で書き、本文に「概要」と「確認したこと」を書く
- リポジトリはマージコミット禁止。マージは `gh pr merge <番号> --squash --delete-branch`
- マージ後はローカルを `main` に戻して `git pull`
