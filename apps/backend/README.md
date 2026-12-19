# backend

`/api/*` を担当する Hono アプリと、パズルの Durable Object `PuzzleRoom`。DO は worker が `ctx.exports.PuzzleRoom` を env の `PUZZLE_ROOM` として渡し、ルートから `c.env.PUZZLE_ROOM.getByName(roomId)` で呼ぶ。単体ではデプロイせず、`apps/worker/` が import して配信する。ルートの追加方法と Zod の書き方は `.claude/skills/add-api-route/SKILL.md` を参照する。

| 場所                          | 置くもの                                                                                                                                                                                                                                                                                                                                                                                                      |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/routes/<name>/index.ts`  | Hono のサブアプリ。入力の検証 (`lib/errors.ts` の `validate`) と、`server/` の処理の結果をレスポンスにすることだけをする。エラーは返さずに `HTTPException` を投げる                                                                                                                                                                                                                                           |
| `src/routes/<name>/schema.ts` | リクエストの zod スキーマ (`xxxRequest`、対象が分かれるときは `xxxRequestHeader` など) と成功のレスポンスの型 (`XxxResponse`)。`index.ts` では `validate` で検証し、`c.json(body satisfies XxxResponse)` で当てる                                                                                                                                                                                             |
| `src/lib/errors.ts`           | エラーのレスポンスをまとめて返す `onError` / `notFound` のハンドラーと、検証に失敗したら 400 を投げる `validate`。本文はどれも `{ error: string }`。投げるステータスは `GlobalResponses` に並べ、`AppType` を通して RPC の型に載せる                                                                                                                                                                          |
| `src/test/`                   | テストと、テスト用の偽物 (`cloudflare-workers.ts`。vitest で `cloudflare:workers` の代わりに読み込む)。テストはコードの横に置かず、ここにまとめる                                                                                                                                                                                                                                                             |
| `src/durable-objects/<name>/` | Durable Object。`routes/` と並ぶもう 1 つの入口で、受け取ったメッセージを `server/` の usecase に渡す。パズルは `puzzle-room/` に置き、`puzzle-room.ts` (クラス `PuzzleRoom`。WebSocket の受信・alarm、役割の確認、usecase の呼び出し、`Room` の実装)、`storage.ts` (ストレージのキーと読み書き)、`sockets.ts` (接続の一覧・送信・切断)、`stream-plan.ts` (配信プランのメッセージの組み立て) に分ける         |
| `src/server/<domain>/*.ts`    | ドメインごとの処理。1 つの操作を 1 つの usecase クラスにして 1 ファイルに書く (`start-game.ts` の `StartGameUsecase` など)。クラスはコンストラクタで保存先や接続を表す型 (パズルは `room.ts` の `Room`) を受け取り、`execute()` だけを公開する。`DurableObject` のクラスや接続には依存させない。状態のスキーマと状態遷移の純粋関数は `game.ts` に置き、usecase から呼ぶ。ほかに `relay.ts` (relay のトークン) |

```sh
pnpm --filter backend typecheck
pnpm --filter backend test
```

dev サーバーを立てずにルートを叩くには、このディレクトリで `app.request` を呼ぶ。第 2 引数に JSON を渡すと POST になる。`npx hono request` は subpath imports (`#/...`) を解決できないので使えない。

```sh
node --input-type=module -e 'import app from "#/index.ts"; const [path, body] = process.argv.slice(1); const res = await app.request(path, body ? { method: "POST", headers: { "content-type": "application/json" }, body } : {}); console.log(res.status, await res.text());' '/api/puzzles/1234'
```
