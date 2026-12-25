# backend

`/api/*` を担当する Hono アプリと、パズルの Durable Object `PuzzleRoom`。単体ではデプロイせず、`apps/worker/` が import して配信する。ルートの追加方法と Zod の書き方は `.claude/skills/add-api-route/SKILL.md` を参照する。

`/api/puzzles/*` は、4 桁の部屋コードの総当たりと、部屋を作り続けてコードを使い切ることへの対策として、接続元の IP ごとに回数を制限する。WebSocket の接続の上限は、同じ Wi-Fi の全員が一斉に再接続しても止まらないように多めにしている。値は `apps/worker/cloudflare.config.ts` にある。

テストはコードの横に置かず、`src/test/` にまとめる。

dev サーバーを立てずにルートを叩くには、このディレクトリで `app.request` を呼ぶ。第 2 引数に JSON を渡すと POST になる。`npx hono request` は subpath imports (`#/...`) を解決できないので使えない。

```sh
node --input-type=module -e 'import app from "#/index.ts"; const [path, body] = process.argv.slice(1); const res = await app.request(path, body ? { method: "POST", headers: { "content-type": "application/json" }, body } : {}); console.log(res.status, await res.text());' '/api/puzzles/1234'
```
