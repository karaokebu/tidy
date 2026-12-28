---
name: frontend-checklist
description: frontend の画面を実装・変更するときに確認する項目 (ブラウザの自動翻訳で壊れない JSX、アクセシビリティ、デザイントークン、既存 UI の踏襲、画面の英語の文言)。`apps/frontend` のコンポーネント・CSS・文言を追加・変更するとき、PR を出す前のセルフレビューで必ず使う。「翻訳すると壊れる」「エラー画面になる」と報告されたときにも使う。
---

# frontend のチェック項目

画面を触ったら、PR を出す前に上から順に確認する。コードの組み立て方 (FSD、`useEffect` など) は `implementation-principles` スキル、コマンドは `dev-workflow` スキルを見る。

## 1. 自動翻訳で壊れない

画面は英語と日本語にしか対応していないので、それ以外の言語の端末の Chrome は自動で翻訳する。翻訳は読めない人のための手段なので、`translate="no"` や `notranslate` でページ全体の翻訳を止めない。

翻訳はテキストノードを `<font>` 要素に置き換える。React がそのテキストノードを単独で管理していると、次の描画で `removeChild` / `insertBefore` が失敗して画面全体がエラー画面になるか、古い文言が残る。

- **変わる文字列は、要素のただ 1 つの子にする。** 同じ親の中に、ほかの文字列や要素と並べない
  - 複数の文字列をつなぐときは 1 つの文字列にまとめる: ``{`Time: ${m}m ${s}s`}``、`{[a && "…", b && "…"].filter(Boolean).join(" ")}`
  - アイコンや別の要素と並ぶときは `<span>` で包む: `<Icon /> <span>{label}</span>`
- 条件で出し入れする文字列 (`{cond && "…"}`、`{cond ? "…" : null}`) を、兄弟のいる場所に素のまま置かない。要素ごと出し入れする (`{cond && <span>…</span>}`)
- `children` をそのまま受け取るコンポーネントで、`children` の隣に別の要素を置くときは `children` を要素で包む (`Button` の `.label` が例)
- 翻訳されると困る固有の文字列 (アプリ名など) だけ `translate="no"` を付ける

確認: 流れを通す検証スクリプトで、翻訳を模した状態にして例外と古い文言がないことを見る (下の「翻訳を模した検証」)。

## 2. アクセシビリティ

- 画面ごとに `h1` を 1 つ持つ (`Screen` の `heading`)。見せない見出しは `VisuallyHidden` で残す
- 操作できるものは `button` / `a` (`Button`、`Link`) で作る。`div` に `onClick` を付けない
- アイコンだけのボタンには名前を付ける (`aria-label`、または `Button` の `tooltip`)。飾りのアイコンには `aria-hidden="true"` を付ける
- 画面の変化 (接続状態、開始、完成、エラー) は `LiveStatus` (`role="status"`) で読み上げる。見た目に出さない読み上げは、その中の `VisuallyHidden` に書く
- ダイアログは `GlassDialog` (`<dialog>`) を使う。確認を求めるものは `alert` を付ける。開く側のボタンに `aria-haspopup="dialog"` を付ける
- キーボードだけで全部の操作ができ、フォーカスの輪が見える (`--color-focus-ring` と `--shadow-focus-gap`)。`outline: none` だけを書かない
- 押せる領域は 44px (`2.75rem`) 以上にする。`Button` は `3rem`
- 色だけで状態を伝えない。アイコンか文言を添える (`ClayBadge` は色とアイコンの組)
- 動きを足したら `prefers-reduced-motion: reduce` で止めるか弱める
- 長さは `rem` で書き、文字を拡大しても重ならないことを見る
- 画像には内容を表す `alt` を付ける。飾りは `alt=""`

## 3. デザイントークン

値は `apps/frontend/src/shared/styles/tokens.css` の CSS 変数から選ぶ。

- 色は `var(--color-*)` / `var(--gradient-*)` だけ。トークン以外の場所に色の値を書くと Stylelint でエラーになる
- 文字の大きさは `--font-size-*`、角丸は `--radius-*`、影は `--shadow-*` から選ぶ
- 太さは `400` / `700` だけ。`rem` の小数は 1/8 刻みだけ
- 合う値がないときは、近いトークンで足りないかを先に考える。足すなら `tokens.css` に用途の分かる名前で足し、その場に値を直接書かない
- 1 か所のためだけのトークンを足さない

## 4. 既存 UI の踏襲

新しい見た目を作る前に、同じ役割の画面とコンポーネントを開いて合わせる。

- 部品は `shared/ui/` を使う (`Screen`、`Button`、`BackButton`、`HomeButton`、`GlassDialog`、`ClayBadge`、`LiveStatus`、`Ink`、`Spinner`、`Tooltip`)。足りなければ `shared/ui/` に足し、画面の中に似た部品を作らない
- 画面の枠は `Screen` に任せる (`heading` / `back` / `actions` / `status`)。戻るボタンと主要なボタンの位置を画面ごとに変えない
- 主要な操作は `variant="primary"` を 1 つだけ。ほかは既定のまま
- その用途で使われていない色・線種・装飾を持ち込まない (アクセント色のアイコン、破線の枠、カードの追加など)
- ボタンの角丸は `--radius-m`。円形 (`--radius-full`) にしてよいのは、テンキーのキー、閉じるボタン、映像の右上に重ねるボタン、ヘッダーのヘルプボタンだけ
- 流体の背景に直接置く文字には、小さな文字やリンクも含めてノイズグラデーションをかける。親に `FluidBackdrop.module.css` の `ink` を composes し、文字を `<Ink>` で囲む (両方要る)
- 後から現れる要素で、すでにある要素の位置を動かさない。場所を先に確保するか、空のときは詰めて置き、現れるときにアニメーションで動かす。要素の数を変えて位置が飛ばないことを実際に見る
- 押せないボタンは `disabled` にせず、押せるようになるまで出さない
- 完了の文言 (「Copied」「Ready」など) や事前の説明文を足さない。完了はアイコンの切り替えのような、その場で完結する表現にする。エラーは、その操作をした場所の中に出す
- 画面の切り替えは `Screen` の `step` と `document.documentElement.dataset.direction` (`Button` の `direction`) に任せる

## 5. 文言

画面に出す文言は英語と日本語の両方で書く (読み上げ用の文言、`aria-label`、`alt`、`title` も含む)。言語は URL のパスから決まり (`shared/lib/locale.ts`)、`<html lang>` に入る。日本語は `/…`、英語は `/en/…` で、`Accept-Language` と合わない側を開いたときは `root.tsx` の loader が合う側へリダイレクトする。`Accept-Language` を送らないクローラーには URL どおりの言語を返すので、OG も URL ごとに切り替わる。

- 文言は使う場所に `{ en: "…", ja: "…" }[locale]` と書く。コンポーネントでは `useLocale()`、`meta` とサーバーの loader では `localeOfPathname(pathname)`、ブラウザでしか動かない `model/` では `documentLocale()` で言語を得る
- 画面内のリンクとリダイレクトの行き先は `pathIn(locale, "/puzzles/…")` で言語つきのパスにする。`Button` の `to` は中で付けるのでそのまま渡す
- 2 行になる日本語の文は、行ごとの文字列に分けて `display: block` の `span` に入れる。iOS のブラウザは `word-break: auto-phrase` に対応しておらず、文節の途中で折り返すため
- 状態ごとの文言は `{ en: { open: "…" }, ja: { open: "…" } }[locale][status]` のように、言語ごとに同じ形の対応表を並べる
- 日本語は英語の直訳にせず、日本語のアプリで見慣れた言い回しにする。見出しとボタンは「配信方法を選択」「ルームを作成」のように体言止めにし、「〜しよう」「〜する」で終えない。処理中は「〜中…」、エラーは「〜できませんでした」と書く
- 日本語では欧文と和文の間に空白を入れず、括弧書きを使わない。呼び方をそろえる (room は「ルーム」、Room Code は「ルームコード」、phone は「端末」、signs は「記号」、端末に映るものは「映像」)。タブレットでも参加できるので「スマホ」とは書かず、映るのは動画・カメラ・画面なので「絵」とも書かない

以下は英語の文言の書き方。日本語も同じ考え方で、短く 1 行に収める。

- 簡単な単語と短い文にする。原則 1 行に収める (スマホの縦向きで折り返さない)
- 見出しは「何をする画面か」を動詞から書く (`Choose a video`、`Invite phones`)。ボタンは押すと起きることを書く (`Join`、`Let's play!`)
- 専門用語、内部の用語、略語を出さない (relay、publish、tile、WebSocket など)
- 同じものは同じ単語で呼ぶ。すでにある呼び方に合わせる (参加する端末は `phone`、部屋は `room`、記号は `signs`)
- 文頭だけ大文字にする。見出しとボタンに句点を付けない。処理中は `…` で終える (`Connecting…`)
- エラーは起きたことと次にすることを短く書く (`Couldn't start the stream`)。原因の内部情報やコードは出さない
- 単数と複数を出し分ける (`1 phone` / `2 phones`)
- 文言を変えたら、その文言で要素を探しているスクリプト (`flow-video/record.mjs`、`translate-check.mjs`) も直す

## 6. 確認

- `dev-workflow` スキルの検証コマンドをすべて通す
- 触った画面を、スマホの縦向き (幅 375px 前後) と PC の幅で表示して見る
- 画面に差分があれば、PR に Before / After のスクリーンショットを添付する (`AGENTS.md`)

### 翻訳を模した検証

`translate-check.mjs` は、ホストと参加者 2 台をヘッドレス Chrome で動かし、部屋の作成から完成・やり直し・端末の取り外しまでを通す。全画面でテキストノードを `<font>` に置き換え続け (Google 翻訳と同じ書き換え)、場面ごとに次を調べる。

- 例外 (`removeChild` / `insertBefore`) とエラー画面
- 古い文言の取り残し (React が更新したのに、翻訳後の表示に反映されていない文字列)

```sh
mkdir -p "$TMPDIR/translate-check" && cd "$TMPDIR/translate-check"
echo '{"private":true,"type":"module"}' > package.json
npm install playwright-core --cache "$TMPDIR/npm-cache"
BASE_URL=https://<PR のプレビュー> node <リポジトリ>/.claude/skills/frontend-checklist/translate-check.mjs
```

| 変数          | 既定値                   | 用途                                                                   |
| ------------- | ------------------------ | ---------------------------------------------------------------------- |
| `BASE_URL`    | `http://localhost:5173`  | 調べる先                                                               |
| `MODE`        | `video`                  | 見せるもの。`video` / `camera`                                         |
| `TRANSLATE`   | `1`                      | `0` にすると翻訳を模さない。流れそのものが通るかの切り分けに使う       |
| `CHROME_PATH` | (playwright-core の既定) | 使う Chrome。`~/Library/Caches/ms-playwright/chromium-*/` にあれば指す |

- 最後に `RESULT: no problems` が出れば通過。問題は場面と画面の名前付きで並ぶ。場面ごとのスクリーンショットは `out/` に出る
- **開始 (`Let's play!`) 以降は、映像の中継先 (MoQ relay) がある環境でしか通らない。** ローカルの dev サーバーには設定がないので、PR のプレビューか dev (`https://dev.tidy.stream`) を `BASE_URL` に指定する。ローカルでは見せるものを選ぶ画面までしか確かめられない
- sandbox の外で実行する。mise で Node を入れている場合は `mise x node@<版> -- node …` のように版を指定する (`flow-video` スキルの「つまずく点」と同じ)
- 模しているのは DOM の書き換え方だけで、訳文は `訳:` を前に付けた元の文言。実際の訳文での動きと見た目 (折り返しなど) は、下の「Google 翻訳での検証」で見る

### Google 翻訳での検証

`google-translate-check.mjs` は、インストール済みの Google Chrome を日本語の設定で起動し、Chrome 自身の自動翻訳 (英語 → 日本語) をかけた状態で同じ流れ (動画のみ) を通す。調べる内容と結果の読み方は上と同じで、加えて翻訳が外れた画面を `NOT TRANSLATED` として出す。

```sh
BASE_URL=https://<PR のプレビュー> node <リポジトリ>/.claude/skills/frontend-checklist/google-translate-check.mjs
```

- 文言が訳されるので、要素は文言ではなく `href` やクラス名で探している。画面の構造を変えたらスクリプトの探し方も合わせる
- 自動翻訳は playwright-core が同梱する Chromium では動かない。`channel: "chrome"` で Google Chrome を使い、プロファイルの `translate_whitelists` に `en → ja` を入れて「常に翻訳」にしている
- Google の翻訳サーバーに画面の文言を送るので、ネットワークにつながる環境で実行する。翻訳側のスクリプトが例外 (`pageerror Ma` など) を出して英語に戻ることがある。そのときはアプリの不具合ではないので流し直す
- 場面ごとのスクリーンショットは `out-google/` に出る。訳文での折り返しやはみ出しはここで見る
