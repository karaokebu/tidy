# Tidy

![Tidy: みんなの画面がピースになる協力パズル](docs/images/main-visual.jpg)

**みんなのスマホ 1 台 1 台がパズルのピースになる、協力型のジグソーパズル。**
正しく並べると、ばらばらだった画面が 1 枚の大きな絵や映像になります。

アプリは不要で、ブラウザだけで参加できます。機種も大きさも違うスマホやタブレットが混ざっていても、画面の実寸 (mm) に合わせて正しくつながります。

- 遊ぶ: https://tidy.stream
- 作品紹介: [Topa'z](https://topaz.dev/projects/hfrb9cnbbybapssq)

## 遊び方

2〜10 台の端末で遊びます。

1. 管理者が部屋を作る
2. 参加者が QR コードか 4 桁のコードで部屋に入り、画面のサイズを合わせる
3. 管理者が絵・動画・カメラの映像のどれかを選んで始める
4. 端末を動かして、絵がつながる並べ方を探す
5. 隣り合う 2 台の画面に指を 1 本ずつ置き、境目に向かってつまむ。正しければ緑の波、違えば赤の点滅が出る
6. すべてつながったら完成

## 作った背景

1 つの映像を分割して何台もの端末に配る「マルチタイル配信」で、面白いことをしたいと考えたのが始まりです。配信には、まだ標準化の途中にある MoQ (Media over QUIC) を使いました。

## 仕組み

```mermaid
flowchart LR
  admin["管理者のブラウザ<br>端末ごとに切り出し・エンコード"]
  tile["参加者のブラウザ<br>自分の分だけ受信して描画"]
  subgraph cf["Cloudflare"]
    worker["Worker<br>Hono API / React Router (SSR)"]
    room["Durable Object (1 部屋に 1 つ)<br>参加・並べ方・判定・時刻の基準"]
    relay["MoQ relay<br>映像の中継"]
  end
  admin <-->|HTTP / WebSocket| worker
  tile <-->|HTTP / WebSocket| worker
  worker <--> room
  admin -.->|端末ごとの映像| relay
  relay -.->|自分の映像| tile
```

| 分野           | 技術                                                            |
| -------------- | --------------------------------------------------------------- |
| フロントエンド | TypeScript / React Router / Feature-Sliced Design / CSS Modules |
| バックエンド   | Hono / Cloudflare Workers / Durable Objects / WebSocket         |
| 映像配信       | WebCodecs / Cloudflare MoQ relay                                |
| インフラ・監視 | Terraform / GitHub Actions / New Relic                          |

## 技術的な挑戦

### 機種の違うスマホを実寸でつなぐ

ブラウザからは、画面の物理的な大きさが分かりません。機種のカタログから寸法を引き、分からない端末では、規格で大きさが決まっている学生証などのカードを画面に当ててサイズを合わせます。並べ方はすべて mm と 90° 単位の回転で計算します。

### 全端末の映像を同じ時刻にそろえる

サーバーとの往復時間から、各端末の時計のずれを推定します。届いた映像はエンコードされたまま短くため、全端末が「撮影時刻 + 250ms」に当たるフレームを表示します。詳しくは [ADR 0002](docs/adr/0002-tile-playout-buffer.md) にあります。

### 2 台にまたがるジェスチャーを判定する

2 台の画面で 500ms 以内に始まった操作を、サーバーが 1 つの組とみなし、向き合う辺と位置が正しいかを判定します。

当初は端末の縁をなぞる操作でしたが、OS の「戻る」や通知センターが反応してしまうため、画面の内側から境目へ寄せる操作に変えました。

### 端末をできるだけ小さい正方形に収める

端末をランダムにつなげると隙間が空き、主役の映像が小さくなります。そこで、端末どうしが辺でつながったまま、なるべく小さい正方形に収まる並べ方を計算しています。

![スマホ 4 台とタブレット 2 台の並べ方。左が改善前、右が改善後](docs/images/layout-before-after.jpg)

全パターンを探す方法では、6 台以上になると現実的な時間で計算が終わりませんでした。解決の手がかりは、端末の寸法が数種類に偏っていることです。寸法の近い端末をまとめ、種類ごとの台数を状態とする動的計画法 (DP) にすると、10 台を 1 台ずつ区別すれば 1,024 通りになる状態が、最大 144 通りに収まります。できた候補は実寸に戻し、正しくつながるものだけを使います。

機種カタログからランダムに選んだ 10 台の組み合わせ 40 通りでは、貪欲法と比べて長辺が平均 480mm から 447mm に縮み、計算時間は開発機で平均 77ms でした ([#102](https://github.com/karaokebu/tidy/pull/102))。

## 設計で大切にしたこと

- **部屋の状態を Durable Object 1 つに集める。** 参加・並べ方・判定・時刻の基準を 1 か所に置き、端末どうしで状態が食い違わないようにしています
- **パズルの計算を純粋な関数に分ける。** 並べ方・切り出し・判定は [`packages/tiling-puzzle`](packages/tiling-puzzle) にまとめ、画面やサーバーと切り離してテストしています
- **見た目のルールを機械で守る。** スタイルは CSS Modules で書き、Stylelint で検査します。色はデザイントークンだけに限り、文字の太さや rem の刻みも決めた値に絞っているので、人が書いても AI が書いても見た目がぶれにくくなります

## 開発

Node.js と pnpm のバージョンは [`package.json`](package.json) で指定しています。

```sh
pnpm install
pnpm --filter worker typecheck   # 型の生成を兼ねるので、clone した直後に実行する
pnpm --filter worker dev         # http://localhost:5173
```

動画とカメラの配信には、MoQ relay のトークンなどのシークレットが必要です ([`terraform/README.md`](terraform/README.md))。

| コマンド                     | 内容                                       |
| ---------------------------- | ------------------------------------------ |
| `pnpm -r test`               | 全パッケージのテスト                       |
| `pnpm lint`                  | Oxlint (`lint:fix` で自動修正)             |
| `pnpm lint:style`            | Stylelint (`lint:style:fix` で自動修正)    |
| `pnpm format`                | Oxfmt のチェック (`format:fix` で書き換え) |
| `pnpm knip`                  | 未使用のファイル・export・依存の検出       |
| `pnpm --filter worker build` | ビルド                                     |

### ディレクトリ構成

| パス                                                         | 内容                                                         |
| ------------------------------------------------------------ | ------------------------------------------------------------ |
| [`apps/worker`](apps/worker)                                 | Worker 本体。`/api/*` を backend、それ以外を frontend に渡す |
| [`apps/backend`](apps/backend/README.md)                     | Hono の API と、部屋を管理する Durable Object                |
| [`apps/frontend`](apps/frontend/README.md)                   | React Router の画面                                          |
| [`apps/triage`](apps/triage/README.md)                       | アラートを Discord のスレッドで調査する、別の Worker         |
| [`packages/tiling-puzzle`](packages/tiling-puzzle)           | 並べ方・切り出し・判定の計算                                 |
| [`packages/websocket-contract`](packages/websocket-contract) | WebSocket のメッセージの型と検証                             |
| [`terraform`](terraform/README.md)                           | MoQ relay と監視の設定                                       |
| [`docs/adr`](docs/adr)                                       | 設計の判断の記録                                             |

開発のルールは [`AGENTS.md`](AGENTS.md)、CI やデプロイを含む手順は [dev-workflow](.claude/skills/dev-workflow/SKILL.md) にあります。

## メンバー

[urassh](https://topaz.dev/urassh) / [newt](https://topaz.dev/newt) / [monokamo](https://topaz.dev/monokamo) / [まる](https://topaz.dev/riochin)
