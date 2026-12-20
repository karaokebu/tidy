---
name: thumbnail
description: Tidy のサムネ画像 (Topa'z のプロジェクトページなどに載せる 1600×1000 の PNG) を、アプリの流体背景・ロゴ・端末フレーム・お題の写真から作る手順。「サムネを作って」「サムネの写真を変えて」「サムネを撮り直して」と頼まれたとき、アプリの見た目を変えたあとにサムネを合わせるときに使う。
---

# サムネ画像

`thumbnail.html` を `render.mjs` がヘッドレス Chrome で開き、1600×1000 の PNG に撮る。色・影・粒子はアプリの `tokens.css` を、流体は `fluid.ts` のシェーダーを、写真は `entities/puzzle/assets` のお題をそのまま読むので、アプリ側を変えれば撮り直すだけでサムネも合う。

## 手順

1. リポジトリの外に作業用のフォルダを作り、`playwright-core` とフォントを入れる。リポジトリの依存には足さない

   ```sh
   mkdir -p "$TMPDIR/thumbnail" && cd "$TMPDIR/thumbnail"
   echo '{"private":true,"type":"module"}' > package.json
   npm install playwright-core @fontsource/space-grotesk @fontsource/noto-sans-jp --cache "$TMPDIR/npm-cache"
   ```

2. そのフォルダで撮る。出力は `out/thumbnail.png`

   ```sh
   node <リポジトリ>/.claude/skills/thumbnail/render.mjs
   ```

3. 画像を開いて目で確かめる。リポジトリにはコミットしない

## 環境変数

| 変数          | 既定値                   | 用途                                                                                    |
| ------------- | ------------------------ | --------------------------------------------------------------------------------------- |
| `IMG`         | `beach`                  | 画面に映すお題の写真。`lake` `beach` `stars` `aurora` `forest` `peaks`                  |
| `PHOTO`       | (なし)                   | お題の代わりに映す手元の写真のパス。指定すると `IMG` より優先する                       |
| `ALIGN`       | `0.5`                    | 写真を横のどこで切るか。0 で左端、1 で右端                                              |
| `PHOTO_Y`     | `0`                      | 写真を縦のどこで切るか。0 で上端、1 で下端                                              |
| `LAYOUT`      | `stack`                  | 端末の並べ方。`stack` は左に寄せて積む、`scatter` は斜めに散らす                        |
| `BRAND`       | 並べ方ごと               | ロゴとキャッチコピーの位置。`top` は右上、`bottom` は右下                               |
| `K` `OX` `OY` | 並べ方ごと               | 端末の倍率と、全体を横・縦にずらす量 (px)。余白を微調整するときに使う                   |
| `T`           | `37`                     | 流体の時刻。値を変えると模様が変わる                                                    |
| `SCALE`       | `1`                      | 解像度の倍率。2 で 3200×2000                                                            |
| `OUT`         | `out/thumbnail.png`      | 出力先                                                                                  |
| `CHROME_PATH` | (playwright-core の既定) | 使う Chrome。未指定で起動に失敗したら `npx playwright-core install chromium` を実行する |

## 見た目の決まりごと

りおちんさんとのやり取りで決めたこと。変えるときは理由を添えて相談する。

- 背景はアプリの流体をそのまま描き、粒子を重ねる。単色やぼかしすぎは避け、流体らしさを残す
- ロゴは Space Grotesk 700・字間 -0.06em・粒子 + `color-dodge` で、アプリのロゴと同じく流体の色を拾って光らせる。大きすぎると感じられたので 190px
- 端末は iPad / iPhone 17 / iPhone SE / Pixel を実寸の比率 (mm) で描き、写真を全部の画面にまたがらせる。寸法と色はデモ動画のフレームと同じ (本体 `#05070d`、縁 `#3a4a80`)
- 矢印はアプリの遊び方の画面の手描き矢印 (`DrawnArrow`) と同じ線で、色は白。黄色 (`--color-accent`) はアプリでは選択や目印の色なので矢印には使わない
- つながった印は `ClayBadge` の成功バッジ (`--gradient-clay-success`、`--shadow-clay-status`) と同じ見た目
- 空いた枠とキャッチコピーの間は詰めない (およそ 110px 空ける)
- 手元の写真で撮るときは `LAYOUT=scatter` にする。端末を横一列に並べると整いすぎるので、高さをずらして散らし、ロゴは右下に置く。左の余白が狭く見えたので、全体を右上に寄せている (`OX=150` `OY=-25`)

  ```sh
  LAYOUT=scatter PHOTO=~/Downloads/photo.jpg PHOTO_Y=0.5 node <リポジトリ>/.claude/skills/thumbnail/render.mjs
  ```

## つまずく点

- ロゴは `color-dodge` なので、背景を透過にして撮ると色が出ない。流体と同じページで撮る。`.brand` に `transform` を付けても色が出なくなるので、位置は `top` / `bottom` で動かす
- WebGL は SwiftShader (ソフトウェア描画) で描くので、GPU のないヘッドレス環境でも撮れる
- `thumbnail.html` は `file://` で開き、リポジトリの CSS と写真を相対パスで読む。ファイルを動かすとパスが切れる
