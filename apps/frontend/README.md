# frontend

React Router (Framework モード, SSR) の画面。[Feature-Sliced Design](https://feature-sliced.design/) でディレクトリを分ける。単体ではビルド・デプロイせず、`apps/worker/` の Vite (`@react-router/dev/vite` + `@cloudflare/vite-plugin`) が `src/app/` をビルドして配信する。React Router の設定 (`react-router.config.ts`) と typegen の出力 (`.react-router/`) は `apps/worker/` 側にある。

## レイヤー

上から順に並べている。**下のレイヤーから上のレイヤーは import できない** (Oxlint の `no-restricted-imports` でエラー)。

| レイヤー        | 役割                                                                                                                     |
| --------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `src/app/`      | React Router の `appDirectory`。`root.tsx` / `routes.ts` / `entry.*.tsx` / グローバル CSS / ルートモジュール (`routes/`) |
| `src/pages/`    | 画面単位のスライス (`pages/home/` など)                                                                                  |
| `src/widgets/`  | 複数の feature / entity を組み合わせた大きめの UI ブロック                                                               |
| `src/features/` | ユーザー操作 (検索、予約など) 単位のスライス                                                                             |
| `src/entities/` | ドメインの実体 (曲、部員など) 単位のスライス                                                                             |
| `src/shared/`   | ドメインに依存しない共通部品 (`shared/api/`, `shared/ui/` など)                                                          |

`widgets` / `features` / `entities` は必要になったら作る。

いまあるスライス:

| スライス                | 内容                                                                                                                  |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `pages/home`            | トップ画面 (`/`)                                                                                                      |
| `pages/puzzle-join`     | 参加コードの入力と QR の読み取り (`/puzzles/join`)                                                                    |
| `pages/puzzle-tile`     | 参加者の画面 (`/puzzles/:roomId`)。端末サイズの判定、描画、ピンチの検出                                               |
| `pages/puzzle-admin`    | 管理者の画面 (`/puzzles/:roomId/admin`)。部屋の操作、絵・動画・カメラの映像の配信                                     |
| `widgets/how-to-play`   | 遊び方の図と、それを開くヘルプボタン (参加ページ・管理者の画面)                                                       |
| `widgets/reload-prompt` | ホーム画面のアプリで、画面の端から内側へスワイプしたときに出す再読み込みボタン (全画面)                               |
| `entities/puzzle`       | 参加者と管理者の両方が使う、部屋の API の URL とサンプル画像                                                          |
| `shared/lib`            | `store.ts` (`useSyncExternalStore` で読むストア)、`realtime.ts` (WebSocket と時刻合わせ)、`moq/` (映像の送受信の形式) |

- スライスは `ui/` / `api/` / `model/` / `lib/` などのセグメントに分け、スライス直下の `index.ts` を公開 API とする。スライスの外からは `#/pages/home/index.ts` のように `index.ts` 経由で import する
- ルートモジュール (`src/app/routes/*.tsx`) は loader / action / meta を持ち、表示は `pages` のコンポーネントに渡すだけにする (`./+types/*` の型はルートモジュールでしか使えないため)
- backend の API 呼び出しは loader / action で `context.get(apiContext)` (`#/shared/api/index.ts`)。クライアントは worker が `RouterContextProvider` に入れる

## コンポーネント

- **1 ファイル 1 コンポーネント** (Oxlint の `react/no-multi-comp`。React Router の API で複数 export が必要な `root.tsx` とルートモジュールのみ例外)
- コンポーネントごとにディレクトリを切り、`index.ts` から export する。**ディレクトリ名とファイル名は PascalCase** (`HomePage/HomePage.tsx`)。それ以外 (スライス・セグメント・ts ファイル) は kebab-case
- スタイルは **CSS Modules** (`*.module.css`) をコンポーネントと同じディレクトリに置く。全体に効かせるものだけ `src/app/styles/global.css`
- CSS は Stylelint (`.stylelintrc.json`, `stylelint-config-standard` + `stylelint-config-recess-order`) でチェックする
  - クラス名は camelCase (`styles.pageTitle` で参照する)
  - プロパティの並び順は recess-order に従う (`pnpm lint:style:fix` で自動整列)
  - `font-weight` は `400` / `700` のみ
  - `rem` の小数は 1/8 刻み (`.125` / `.25` / `.375` / `.5` / `.625` / `.75` / `.875`) のみ。`0.3rem` や `1.1rem` はエラー
  - 色は `src/shared/styles/tokens.css` に CSS 変数 (`--color-*`) として定義し、各 CSS では `var(--color-*)` で参照する。それ以外のファイルで `#fff` や `rgb()` などを書くとエラー
- ボタン・画面の枠など、複数の画面で使う UI は `src/shared/ui/` のコンポーネント (`Button` (`to` を渡すとリンクになる) / `Screen` など) を使う。足りなければ feature 内で作らず `shared/ui/` に追加する

```
src/pages/home/
├── index.ts                  # export { HomePage } from "#/pages/home/ui/HomePage/index.ts";
└── ui/
    └── HomePage/
        ├── index.ts
        ├── HomePage.tsx
        └── HomePage.module.css
```

## テスト

DOM に依存しないロジック (物理演算、受け渡し、座標変換など) は [Vitest](https://vitest.dev/) でテストする。テストファイルは対象と同じディレクトリに `*.test.ts` として置く。

```sh
pnpm --filter frontend test
```
