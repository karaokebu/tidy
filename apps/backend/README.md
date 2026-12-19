# backend

`/api/*` を担当する Hono アプリと、パズルの Durable Object `PuzzleRoom`。DO は worker が `ctx.exports.PuzzleRoom` を env の `PUZZLE_ROOM` として渡し、ルートから `c.env.PUZZLE_ROOM.getByName(roomId)` で呼ぶ。単体ではデプロイせず、`apps/worker/` が import して配信する。ルートの追加方法と Zod の書き方は `.claude/skills/add-api-route/SKILL.md` を参照する。

| 場所                          | 置くもの                                                                                                                                                                                                                                                                                                                                          |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/routes/<name>/index.ts`  | Hono のサブアプリ。入力の検証と、`server/` の処理の結果をレスポンスにすることだけをする                                                                                                                                                                                                                                                           |
| `src/routes/<name>/schema.ts` | リクエストの zod スキーマ (`xxxRequest`、対象が分かれるときは `xxxRequestHeader` など) とレスポンスの型 (`XxxResponse`)。`index.ts` では `zValidator` で検証し、`c.json(body satisfies XxxResponse)` で当てる                                                                                                                                     |
| `src/durable-objects/<name>/` | Durable Object。`routes/` と並ぶもう 1 つの入口で、`server/` の関数を呼ぶ。パズルは `puzzle-room/` に置き、`puzzle-room.ts` (クラス `PuzzleRoom`。WebSocket の受信・alarm とメッセージの振り分け)、`storage.ts` (ストレージのキーと読み書き)、`sockets.ts` (接続の一覧・送信・切断)、`stream-plan.ts` (配信プランのメッセージの組み立て) に分ける |
| `src/server/<domain>/`        | ドメインごとの処理。`DurableObject` のクラスや接続には依存させない。パズルは `game.ts` (状態のスキーマと、開始・参加・判定などの状態遷移、端末へ配る状態の組み立てを純粋関数で書く)、`image-store.ts` (絵の保存)、`relay.ts` (relay のトークン)                                                                                                   |

```sh
pnpm --filter backend typecheck
pnpm --filter backend test
```

dev サーバーを立てずにルートを叩くには、このディレクトリで `app.request` を呼ぶ。第 2 引数に JSON を渡すと POST になる。`npx hono request` は subpath imports (`#/...`) を解決できないので使えない。

```sh
node --input-type=module -e 'import app from "#/index.ts"; const [path, body] = process.argv.slice(1); const res = await app.request(path, body ? { method: "POST", headers: { "content-type": "application/json" }, body } : {}); console.log(res.status, await res.text());' '/api/puzzles/1234'
```
