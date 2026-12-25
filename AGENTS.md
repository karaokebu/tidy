# AGENTS.md

このリポジトリで作業するエージェント (と人) 向けのルール。開発手順の詳細は `.claude/skills/dev-workflow/SKILL.md` を参照する。コードを書く・直す・レビューするときは `.claude/skills/implementation-principles/SKILL.md` の原則に従う。frontend の画面を追加・変更するときは、あわせて `.claude/skills/frontend-checklist/SKILL.md` の項目を確認する。

## コード内のコメント

- **原則として書かない。** 意図は命名・型・関数の分け方で表す
- 背景や判断の理由は、コミットメッセージ・PR 本文・README・スキルに書く
- 例外は、ツールが必要とするもの (`// @ts-expect-error`、lint の抑制ディレクティブなど) だけ。その場合も理由は 1 行以内にする

## コミットメッセージと Pull Request の言語

- コミットメッセージ、PR のタイトルと本文、PR やレビューへのコメントは、すべて日本語で書く
- Conventional Commits の型とスコープ (`feat(backend):` など) はそのまま残し、その後ろの説明を日本語にする

## Pull Request

- **画面に差分がある PR には、変更前後のスクリーンショットを必ず添付して差分を示す**
  - 変更前 (`main`) と変更後 (PR のブランチ) を同じ画面・同じ表示サイズで撮り、Before / After の表で並べる
  - 新しく追加した画面は変更後だけでよい
  - 画像は `gh pr create --attach` / `gh pr edit --attach` で添付する。リポジトリにはコミットしない
