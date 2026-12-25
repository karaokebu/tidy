# Tidy

![Tidy: みんなの画面がピースになる協力パズル](docs/images/main-visual.jpg)

**みんなのスマホ 1 台 1 台がパズルのピースになる、協力型のジグソーパズル。**
正しく並べると、ばらばらだった画面が 1 枚の大きな絵や映像になります。

アプリは不要で、ブラウザだけで参加できます。機種も大きさも違うスマホやタブレットが混ざっていても、画面の実寸 (mm) に合わせて正しくつながります。

- 遊ぶ: https://tidy.stream
- 作品紹介: [Topa'z](https://topaz.dev/projects/hfrb9cnbbybapssq)

## 遊び方

2〜32 台の端末で遊びます。

1. 管理者が部屋を作る
2. 参加者が QR コードか 4 桁のコードで部屋に入り、画面のサイズを合わせる
3. 管理者が絵・動画・カメラの映像のどれかを選んで始める
4. 端末を動かして、絵がつながる並べ方を探す
5. 隣り合う 2 台の画面に指を 1 本ずつ置き、境目に向かってつまむ。正しければ緑の波、違えば赤の点滅が出る
6. すべてつながったら完成

## 技術

| 分野           | 技術                                                            |
| -------------- | --------------------------------------------------------------- |
| フロントエンド | TypeScript / React Router / Feature-Sliced Design / CSS Modules |
| バックエンド   | Hono / Cloudflare Workers / Durable Objects / WebSocket         |
| 映像配信       | WebCodecs / Cloudflare MoQ relay                                |
| インフラ・監視 | Terraform / GitHub Actions / New Relic                          |

## 開発

Node.js と pnpm のバージョンは [`package.json`](package.json) で指定しています。

```sh
pnpm install
pnpm --filter worker typecheck   # 型の生成を兼ねるので、clone した直後に実行する
pnpm --filter worker dev         # http://localhost:5173
```

絵・動画・カメラのどのモードも映像を MoQ relay で配るので、遊ぶには MoQ relay のトークンなどのシークレットが必要です ([`terraform/README.md`](terraform/README.md))。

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
