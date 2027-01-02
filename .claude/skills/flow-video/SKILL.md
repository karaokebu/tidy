---
name: flow-video
description: パズルの一連の流れ (部屋を作る → コードで参加 → フルスクリーン → サイズ合わせ → 遊び方の確認 → 絵を選んで開始 → ピンチでつなぐ → Solved) を、管理者と参加者 2 台の画面を横に並べた 1 本の動画にする手順。「流れを動画にして」「デモ動画を作って」「管理者と参加者の画面をまとめて見たい」と頼まれたとき、PR や Discord に載せる動画が要るときに使う。
---

# 一連の流れの動画

`record.mjs` がヘッドレス Chrome で 3 画面 (管理者 / 参加者 1 = iPhone / 参加者 2 = Android) を自動操作して録画し、ffmpeg で見出し付きの横並び 1 本 (`out/flow.mp4`) に合成する。1280×832・約 45 秒・約 7 MB で、Discord の無料枠 (10 MB) に収まる。

## 手順

1. dev サーバーを起動する (`pnpm --filter worker dev`、http://localhost:5173)。すでに動いていればそのまま使う
2. リポジトリの外に作業用のフォルダを作り、`playwright-core` を入れる。リポジトリの依存には足さない

   ```sh
   mkdir -p "$TMPDIR/flow-video" && cd "$TMPDIR/flow-video"
   echo '{"private":true,"type":"module"}' > package.json
   npm install playwright-core --cache "$TMPDIR/npm-cache"
   ```

3. そのフォルダで録画スクリプトを実行する。出力は `out/flow.mp4`

   ```sh
   node <リポジトリ>/.claude/skills/flow-video/record.mjs
   ```

4. `out/flow.mp4` からコマを抜き出して、最後 (Solved) まで映っていることを目で確かめる

   ```sh
   ffmpeg -v error -y -i out/flow.mp4 -vf "fps=1/4,scale=800:-1,tile=3x3" -frames:v 1 out/sheet.jpg
   ```

5. 渡す先に合わせて置く。PR には `gh pr edit <番号> --attach ./flow.mp4` で添付し、リポジトリにはコミットしない

## 環境変数

| 変数          | 既定値                   | 用途                                                                                                   |
| ------------- | ------------------------ | ------------------------------------------------------------------------------------------------------ |
| `BASE_URL`    | `http://localhost:5173`  | 録画する先。PR のプレビュー URL も指定できる                                                           |
| `CHROME_PATH` | (playwright-core の既定) | 使う Chrome の実行ファイル。未指定で起動に失敗したら `npx playwright-core install chromium` を実行する |

`~/Library/Caches/ms-playwright/chromium-*/` に Chrome がすでにあれば、`CHROME_PATH` でそれを指すとダウンロードせずに済む。

## つまずく点

- **sandbox の外で実行する。** sandbox 内では Chrome が起動できず (`Failed to create a ProcessSingleton`)、macOS の H.264 エンコーダー (`h264_videotoolbox`) にもつながらない
- mise で Node を入れている場合、リポジトリの外では `node` / `npm` / `ffmpeg` のバージョンが決まらず失敗する。`mise x node@<版> -- node ...` のように版を指定する
- `isMobile: true` は付けない。ページが縮小されて録画に余白ができる
- 参加者 2 は機種を特定できない Android として開き、カードでのサイズ合わせの画面を通す。参加者 1 は iPhone XR / 11 (414×896 @2x) として開き、カタログで寸法が決まる
- ピンチでつなぐ辺は、管理画面の WebSocket で受け取った配置から `tiling-puzzle` の `neighborsOf` で求める。配置の座標から自前で向きを推測すると外れる
- カメラがないので QR の読み取りは映らない。参加は数字 4 桁のコード入力で行う。`pointer: coarse` と判定された画面では numpad のダイアログが開くので、そのキーを押す。開かなければキーボードで打つ
- 参加者は遊び方の画面で `I'm ready` を押すまで準備完了にならず、全員が押すまで管理者は開始できない
- ffmpeg に `drawtext` が入っていないことがあるので、見出しは Chrome で描いた背景画像 (`out/frame.png`) に載せている

## 画面を変えたとき

スクリプトはボタンや見出しの文言 (`Create a room`、`Join`、`Enter Room Code`、`Go full screen`、`Start adjusting`、`Done`、`I'm ready`、`Choose what to show`、`Picture`、`Choose a picture`、`Start with`、`Solved!` など) で要素を探す。文言や流れを変えたら `record.mjs` も合わせて直す。
