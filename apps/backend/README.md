# backend

`/api/*` を担当する Hono アプリと、パズルの Durable Object `PuzzleRoom`。DO は worker が `ctx.exports.PuzzleRoom` を env の `PUZZLE_ROOM` として渡し、ルートから `c.env.PUZZLE_ROOM.getByName(roomId)` で呼ぶ。単体ではデプロイせず、`apps/worker/` が import して配信する。`/api/puzzles/*` は `src/lib/room-access-limit.ts` で、接続元の IP ごとに、部屋の作成を 1 分 30 回、部屋の問い合わせを 1 分 120 回、WebSocket の接続を 1 分 300 回までに制限する (4 桁の部屋コードの総当たりと、部屋を作り続けてコードを使い切ることへの対策。接続は、同じ Wi-Fi の全員が一斉に再接続しても止まらないように多めにする。値は `apps/worker/cloudflare.config.ts` の `ROOM_CREATE_LIMIT`・`ROOM_LOOKUP_LIMIT`・`ROOM_CONNECT_LIMIT`)。画面の loader / action からの呼び出しも、worker が接続元の IP を渡して問い合わせの枠で数える。ルートの追加方法と Zod の書き方は `.claude/skills/add-api-route/SKILL.md` を参照する。

| 場所                           | 置くもの                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/routes/<name>/index.ts`   | Hono のサブアプリ。入力の検証と、`server/` の処理の結果をレスポンスにすることだけをする。エラーは返さずに `HTTPException` を投げ、Hono の既定のエラーハンドラーに返させる                                                                                                                                                                                                                             |
| `src/routes/<name>/schema.ts`  | リクエストの zod スキーマ (`xxxRequest`、対象が分かれるときは `xxxRequestHeader` など) とレスポンスの型 (`XxxResponse`)。`index.ts` では `zValidator` で検証し、`c.json(body satisfies XxxResponse)` で当てる                                                                                                                                                                                         |
| `src/durable-objects/<name>/`  | Durable Object。`routes/` と並ぶもう 1 つの入口で、受け取ったメッセージを `server/` の usecase に渡す。パズルは `puzzle-room/` に置き、`puzzle-room.ts` (クラス `PuzzleRoom`。WebSocket の受信・alarm、役割の確認、usecase の呼び出し、`Room` の実装)、`storage.ts` (ストレージのキーと読み書き)、`sockets.ts` (接続の一覧・送信・切断)、`stream-plan.ts` (配信プランのメッセージの組み立て) に分ける |
| `src/server/<domain>/usecase/` | ドメインごとの usecase。1 つの操作を 1 つの usecase クラスにして 1 ファイルに書く (`start-game.ts` の `StartGameUsecase` など)。クラスはコンストラクタで保存先や接続を表す型 (パズルは `lib/room.ts` の `Room`) を受け取り、`execute()` だけを公開する。`DurableObject` のクラスや接続には依存させない                                                                                                |
| `src/server/<domain>/lib/`     | usecase ではないもの。パズルは `game.ts` (状態のスキーマと、状態遷移の純粋関数。usecase から呼ぶ)、`room.ts` (usecase が使う保存先と接続の型)                                                                                                                                                                                                                                                         |
| `src/test/`                    | テストと、テスト用の偽物 (`cloudflare-workers.ts`。vitest で `cloudflare:workers` の代わりに読み込む)。テストはコードの横に置かず、ここにまとめる                                                                                                                                                                                                                                                     |

```sh
pnpm --filter backend typecheck
pnpm --filter backend test
```

dev サーバーを立てずにルートを叩くには、このディレクトリで `app.request` を呼ぶ。第 2 引数に JSON を渡すと POST になる。`npx hono request` は subpath imports (`#/...`) を解決できないので使えない。

```sh
node --input-type=module -e 'import app from "#/index.ts"; const [path, body] = process.argv.slice(1); const res = await app.request(path, body ? { method: "POST", headers: { "content-type": "application/json" }, body } : {}); console.log(res.status, await res.text());' '/api/puzzles/1234'
```
