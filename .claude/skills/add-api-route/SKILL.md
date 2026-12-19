---
name: add-api-route
description: backend (Hono) に /api 配下のルートを追加し、zod + zValidator でバリデーションして、frontend (React Router の loader / action) から Hono RPC で型付きで呼び出す手順。API エンドポイントの追加・変更、リクエストのバリデーション、frontend からの API 呼び出しを行うときに使う。
---

# API ルートの追加 (zod + zValidator + Hono RPC)

コード内にコメントは書かない (`AGENTS.md`)。理由や背景は PR 本文に書く。

## 構成

- `apps/backend/src/index.ts`: Hono アプリ本体 (`basePath("/api")`)。`export type AppType` と `export default app`。エラーのレスポンスは、ここに付けた `onError` / `notFound` (`lib/errors.ts`) がまとめて返す
- `apps/backend/src/routes/<name>/index.ts`: リソースごとのサブアプリ (`puzzles/index.ts` など)。`index.ts` で `.route("/songs", songsRoute)` とつなぐ。**ここには入力の検証とレスポンスの組み立てだけを書き、処理は `server/<domain>/` の関数や Durable Object を呼ぶ**。リクエストの zod スキーマ (`xxxRequest`。param と header のように対象が分かれるときは `xxxRequestHeader` など) とレスポンスの型 (`XxxResponse`) は横の `schema.ts` に置き、`c.json(body satisfies XxxResponse)` で当てる (`satisfies` なら RPC の型推論は崩れない)
- `apps/backend/src/server/<domain>/*.ts`: ドメインごとの処理。1 つの操作を 1 つの usecase クラス (`XxxUsecase`。コンストラクタで保存先を表す型を受け取り、`execute()` だけを公開する) にして 1 ファイルに書く。状態のスキーマと状態遷移の純粋関数は `puzzle/game.ts` のように別のファイルに置き、usecase から呼ぶ。Durable Object は `apps/backend/src/durable-objects/` に置き、usecase を呼ぶ (`apps/backend/README.md` 参照)
- `apps/frontend/src/shared/api/`: RPC クライアントを入れる `apiContext` (React Router の context) と、その型 `ApiClient`。frontend は backend を **`import type { AppType }` でしか参照できない** (Oxlint で強制)
- `apps/worker/src/worker.ts`: `/api/*` を backend に、それ以外を React Router に渡す。backend を直接呼ぶ RPC クライアントを `RouterContextProvider` の `apiContext` に入れて渡す (ネットワークを経由しない)

## 1. backend にルートを追加する

- ルートは **必ずメソッドチェーン** で定義する。`app.get(...)` を別の文で書くと `AppType` に型が乗らず、RPC の型推論が効かない
- 入力は `lib/errors.ts` の `validate(target, schema)` で検証し、ハンドラでは `c.req.valid(target)` で受け取る (`target` は `"query" | "json" | "param" | "form" | "header"`)。`validate` は `zValidator` を包んだもので、検証に失敗すると 400 の `HTTPException` を投げる。`zValidator` を直接は使わない
- 成功のレスポンスは `c.json(...)` で返す (`c.text` だと RPC 側で型が付かない)。200 以外の成功は `c.json(body, 201)` のようにステータスを明示する
- **エラーはハンドラで返さず、`throw new HTTPException(404, { message: "Song not found" })` のように投げる。** `index.ts` の `onError` が `{ error: メッセージ }` とそのステータスで返す。`HTTPException` 以外の例外は 500 の `{ error: "Internal Server Error" }` になり、中身はログにだけ出る
- 新しいステータスのエラーを投げるときは、`lib/errors.ts` の `GlobalResponses` にそのステータスを足す。`AppType` は `ApplyGlobalResponse<typeof app, GlobalResponses>` なので、足したステータスが全ルートの RPC の型に載る (`onError` が返すレスポンスは、宣言しないと型に載らない)

```ts
// routes/songs/schema.ts
export const getSongRequest = songSchema.pick({ id: true });
export const createSongRequest = songInputSchema;
export type GetSongResponse = Song;
export type CreateSongResponse = Song;

// routes/songs/index.ts
export const songsRoute = new Hono()
  .get("/:id", validate("param", getSongRequest), (c) => {
    const found = findSong(c.req.valid("param").id);
    if (!found) {
      throw new HTTPException(404, { message: "Song not found" });
    }
    return c.json(found satisfies GetSongResponse);
  })
  .post("/", validate("json", createSongRequest), (c) =>
    c.json(createSong(c.req.valid("json")) satisfies CreateSongResponse, 201),
  );
```

```ts
const app = new Hono()
  .basePath("/api")
  .route("/songs", songsRoute)
  .onError(handleError)
  .notFound(handleNotFound);

export type AppType = ApplyGlobalResponse<typeof app, GlobalResponses>;
export default app;
```

バインディング (KV / D1 / R2 など) は `apps/worker/cloudflare.config.ts` に宣言し、`pnpm --filter worker typecheck` で生成される `Env` 型を使う。型を手書きしない。

## Zod の書き方

[公式ドキュメント](https://zod.dev/api) に沿って、実行時と型チェックの両方で重くならない書き方にする。

- **スキーマはモジュールスコープで 1 回だけ定義する。** ハンドラの中で `z.object(...)` を作らない
- **`.extend()` ではなく `.shape` を spread する** (`z.object({ id, ...songInput.shape })`)。`.extend()` は大きなスキーマで tsc が重くなり、チェーンすると二次的に重くなる。一部だけ取り出すなら `.pick()` を使う
- **組み込みのチェックを優先する。** `min` / `max` / `z.uuid()` / `z.email()` / `z.coerce.number().int()` などで書けるものを `.refine()` で書かない。どうしても必要なら `.refine()` を最後に付ける (`.refine()` 付きのスキーマに `.extend()` はできない)
- クエリパラメータは文字列で届くので、数値は `z.coerce.number()` で変換し、`.default()` で既定値を付ける
- 判別できる union は `z.union()` ではなく `z.discriminatedUnion()` を使う
- **`z.compile()` / `zod/compile` は使わない。** 内部で `new Function` を使うが、Cloudflare Workers ではコード生成が許可されない ([zod.dev/compile](https://zod.dev/compile))
- **`zod/mini` は使わない。** Zod はサーバー側でしか使わないので、バンドルサイズは問題にならない ([zod.dev/packages/mini](https://zod.dev/packages/mini))

## 2. frontend から呼ぶ

ルートモジュールの `loader` / `action` で `context.get(apiContext)` から呼ぶ。パスには basePath の `/api` が付く。戻り値の型は `Route.ComponentProps` の `loaderData` / `actionData` まで伝わる。

```tsx
import { data, redirect } from "react-router";

import { SongsPage } from "#/pages/songs/index.ts";
import { apiContext } from "#/shared/api/index.ts";

import type { Route } from "./+types/songs";

export const loader = async ({ context }: Route.LoaderArgs) => {
  const res = await context.get(apiContext).api.songs.$get({ query: {} });
  if (!res.ok) {
    throw data("API error", { status: res.status });
  }
  return res.json();
};

const field = (formData: FormData, name: string) => {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
};

export const action = async ({ context, request }: Route.ActionArgs) => {
  const formData = await request.formData();
  const res = await context.get(apiContext).api.songs.$post({
    json: { artist: field(formData, "artist"), title: field(formData, "title") },
  });
  if (!res.ok) {
    return data({ error: "Check the title and artist." }, { status: res.status });
  }
  return redirect("/songs");
};

const Songs = ({ loaderData, actionData }: Route.ComponentProps) => (
  <SongsPage songs={loaderData.songs} error={actionData?.error} />
);

export default Songs;
```

- パスパラメータは `.api.songs[":id"].$get({ param: { id } })`
- 画面コンポーネントの props で API の型が要るときは、手書きせず `entities/<name>/model/types.ts` で `InferResponseType` から導出する。`ApiClient` 型は使う場所がないと knip に消されるので、使うときに `shared/api/index.ts` から export する

```ts
import type { ApiClient } from "#/shared/api/index.ts";

import type { InferResponseType } from "hono/client";

export type Song = InferResponseType<ApiClient["api"]["songs"][":id"]["$get"], 200>;
```

- 新しい画面は `src/pages/<name>/` に画面コンポーネントを作り、`src/app/routes/` のルートモジュールで loader と組み合わせ、`src/app/routes.ts` に登録する (`apps/frontend/README.md` 参照)。`./+types/<name>` の型は `pnpm --filter worker typecheck` (react-router typegen) で生成される
- backend の値 (関数・スキーマなど) を frontend から import しない。共有したいものは `packages/*` に切り出す

## 3. 確認

```sh
pnpm lint                                   # frontend / backend の依存境界もチェックされる
pnpm --filter backend typecheck
pnpm --filter frontend typecheck            # RPC の型が frontend まで届いているか
```

dev サーバーを立てずにルートを叩くには、`apps/backend` で `app.request` を呼ぶ。第 2 引数に JSON を渡すと POST になる。

```sh
cd apps/backend
node --input-type=module -e 'import app from "#/index.ts"; const [path, body] = process.argv.slice(1); const res = await app.request(path, body ? { method: "POST", headers: { "content-type": "application/json" }, body } : {}); console.log(res.status, await res.text());' '/api/songs?limit=0'
```

- `npx hono request` は使えない。@hono/cli の esbuild が subpath imports (`#/...`) を解決できずビルドに失敗する
- バリデーションは、正常な入力で 200 系、不正な入力で 400 になることを確認する
- 検証に失敗したときの 400 の本文は `{ error: "Invalid request" }` で、`ZodError` の `issues` は入らない。frontend ではフィールドごとのエラーを読まず、400 なら 1 つのメッセージを出す
