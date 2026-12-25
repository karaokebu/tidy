# Tidy

![Tidy: みんなのスマホがピースになる協力パズル](docs/images/main-visual.jpg)

**みんなのスマホ 1 台 1 台がパズルのピースになる、協力型のジグソーパズル。**

- 本番: https://tidy.stream
- 作品紹介: [Topa'z](https://topaz.dev/projects/hfrb9cnbbybapssq)

## 開発

```sh
pnpm install
pnpm --filter worker typecheck   # 型の生成を兼ねるので、clone した直後に実行する
pnpm --filter worker dev         # http://localhost:5173
```

ローカルで映像を配信するには、MoQ relay のトークンなどのシークレットが必要です ([`terraform/README.md`](terraform/README.md))。開発のルールは [`AGENTS.md`](AGENTS.md)、手順は [dev-workflow](.claude/skills/dev-workflow/SKILL.md) にあります。
