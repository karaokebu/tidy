---
name: topaz-publish
description: Google ドキュメントの Tidy 記事 (Topaz ドラフト) を、Topa'z のプロジェクトページ (https://topaz.dev/projects/hfrb9cnbbybapssq) に反映する手順。「Topa'zに反映して」「記事をTopa'zに上げて」「ドキュメントの内容をTopa'zに載せて」と頼まれたときに使う。TODO の節と編集ルールは載せず、画像は Topa'z にアップロードして埋め込む。
---

# Topa'z への反映

記事の原稿は Google ドキュメント「Topaz ドラフト」(`1rj_Ce4aIML7M7LTlp1266m5082x4t_SW3HIbONjWwzs`) にある。タブは 3 つ。

| タブ                          | 反映先                                                     |
| ----------------------------- | ---------------------------------------------------------- |
| 概要 (`t.l39pyxu93ntx`)       | Topa'z の入力欄 (概要・推しアイデア・作った背景・推し技術) |
| プロジェクト詳細 (`t.0`)      | Topa'z の本文 (Markdown)                                   |
| 編集ルール (`t.pgek4s41nyba`) | 反映しない                                                 |

ドキュメントは Google Docs コネクタで読み、Topa'z の操作は Claude in Chrome で行う。Chrome でユーザーが Topa'z にログインしている必要がある。

ドラフトはチームで同時に編集されている。見出しの名前も変わるので、以前に作った Markdown や会話の中の記憶を使い回さず、**反映の直前に必ずドラフトを読み直して** Markdown を作り直す。

## 反映しないもの

- 赤枠の「TODO」段落と、TODO しか中身がない見出し (`convert.py` が落とす)
- 「【編集メモ】」で始まる段落
- タブのタイトル (「プロジェクト詳細」)
- 編集ルールのタブ

## 手順

1. 作業用フォルダを作る: `mkdir -p "$TMPDIR/topaz"` (以下、このフォルダで作業する)
2. `read_doc` でドラフトを読む。結果は大きいのでファイルに保存されるので、それを `doc.json` としてコピーする。`revisionId` を控えておく
3. 本文の画像の一覧を出す

   ```sh
   python3 .claude/skills/topaz-publish/convert.py doc.json --list-images
   ```

   `contentUri` は読んでから 30 分ほどで切れるので、すぐに `curl` で `img/<objectId>.<拡張子>` に保存する

4. Chrome で `https://topaz.dev/projects/hfrb9cnbbybapssq/edit` を開き、本文の欄 (`textarea` で、クラス名に `bodyInput` を含む) を JavaScript で読む
   - 1,000 文字を超える文字列は途中で切れるので、900 文字ずつの配列にして読む
   - 読んだ本文は `backup-<日時>.md` に保存しておく (戻すとき用)
   - 本文の `<img src="/uploads/project/...">` (古い本文では `![...](/uploads/project/...)`) は、すでにアップロード済みの画像。`curl https://topaz.dev/uploads/project/<名前>` で落とし、`sips -g pixelWidth -g pixelHeight` で大きさを比べ、縮小して目でも見比べる。同じ絵なら、アップロードし直さずにその URL を使う
5. 新しい画像は、内容が分かる英数字のファイル名にコピーしてから (`tidy-infra-v2.png` など)、本文の欄の下の `input[type=file]` (multiple のもの) に `file_upload` でまとめて渡す。数秒待つと本文の末尾に `![ファイル名](/uploads/project/<hash>.<拡張子>)` が足されるので、JavaScript で読み取る
6. `imgmap.json` (`{"<objectId>": "/uploads/project/..."}`) を作り、Markdown に変換する。代替テキストとキャプションはドラフトから取る (「画像の代替テキストとキャプション」を参照)

   ```sh
   python3 .claude/skills/topaz-publish/convert.py doc.json --images imgmap.json > body.md
   grep -c 'IMG:' body.md
   grep -c 'alt="kix\.' body.md
   ```

   `IMG:` と `alt="kix.` が 0 件で、TODO が残っていないことを確かめる。`alt="kix.` が残るのは、ドラフトの画像に代替テキストがないとき。画像を見て説明を書き、ドラフトに入れてから変換し直す。前回反映した `body.md` が手元にあれば `diff` を取り、何が変わったかをつかんでおく

7. 本文を入れ替える。**本文の欄は共同編集で同期されているので、`value` を直接書き換えてはいけない** (古い本文と混ざって二重に保存される)。必ず `execCommand('insertText')` で入れる
   - 変わった行が少ないときは、その行だけを `setSelectionRange` で選んで `insertText` で置き換える
   - 全体を入れ替えるときは、全選択してから入れる

   ```js
   localStorage.setItem("__topaz_body", "<body.md の中身を JSON 文字列にしたもの>");
   const t = document.querySelector('textarea[class*="bodyInput"]');
   t.focus();
   t.select();
   document.execCommand("insertText", false, localStorage.getItem("__topaz_body"));
   ```

   5 秒ほど待ってから、`t.value` が `body.md` と同じままか確かめる。`crypto.subtle.digest('SHA-256', …)` の結果を Python の `hashlib.sha256` と比べると早い (ハッシュの文字列をそのまま返すと伏せられるので、ページ側で比べて真偽だけを返す)

8. 概要タブの内容を、`aria-label` が「概要」「推しアイデア」「作った背景」「推し技術」の欄に入れる。こちらは共同編集ではないので、`value` のセッターを呼んで `input` イベントを出せばよい。Topa'z の書き方に合わせて、作った背景は箇条書きの記号なしで 1 行ずつ、推し技術は行頭に「・」を付ける。タイトル・GitHub URL・公開用 URL・使用技術・共同編集者は、ドキュメントと食い違っていてもユーザーに確かめてから変える
9. 本文の欄の「プレビュー」で画像がすべて読み込まれているか確かめ (`img.naturalWidth > 0`)、「内容を更新する」を押す
10. 公開ページ `https://topaz.dev/projects/hfrb9cnbbybapssq` を開き直し、次を確かめる
    - `article` の見出しがドラフトの章立てと一致し、古い本文が残っていない
    - 画像がすべて表示され、`alt` が入り、キャプションが画像の下に出ている
    - 「TODO」「編集メモ」と、太字になりそこねた `**` が含まれていない
11. **反映し終えたら、ドラフトをもう一度読み直して差分を見る。** 反映している間に誰かが編集しているかもしれないため
    - `revisionId` が手順 2 と同じなら、編集はされていない
    - 変わっていたら、読み直したものを `convert.py` にかけて `body.md` と `diff` を取る (概要タブも `--tab 概要` で比べる)。差分があれば、その行だけを手順 7 の方法で反映し直し、もう一度この手順を行う
12. `localStorage.removeItem("__topaz_body")` で後片付けをし、開いたタブを閉じる。ユーザーには、反映した変更と、最後の差分の結果を伝える

## 変換のルール (`convert.py`)

- 見出し 1〜5 → `#`〜`#####`。タイトルは出さない
- 箇条書きは入れ子の深さに合わせて 2 字下げ
- 太字は `**`、リンクは `[文字](URL)` (文字と URL が同じならそのまま)
- 太字の端にかぎかっこや句読点があると `**` が表示されてしまうので、それらは `**` の外に出す (`**「…」**` → `「**…**」`)
- ドキュメントのコードブロック (私用領域の文字 `U+E907` で挟まれた段落) は ` ``` ` で囲む
- 表は Markdown の表にする
- 画像だけの段落は `<p align="center"><img src="…" alt="…"><br><sub>キャプション</sub></p>` にする。Topa'z は `<figure>` と `<figcaption>` を取り除いてキャプションが画像の横に並んでしまうので使わない

## 画像の代替テキストとキャプション

代替テキストとキャプションは別のものとして、どちらもドラフトに書く。

- **代替テキスト**: 画像を見られない人に向けて、図の中の文字や流れまで文章で書く。ドラフトでは、画像を選んで `⌘ + Option + Y` (または右クリック →「代替テキスト」) で開く欄に入れる。`convert.py` はこれを `alt` にする
- **キャプション**: 画像のすぐ下に置く、中央寄せの短い段落。`convert.py` はこれを `<sub>` にして画像の下に出す。中央寄せでない段落は本文として扱う

Google Docs API では画像の代替テキストを書き込めない。ドラフトにないときは、Chrome でドラフトを開き、画像をクリックして `⌘ + Option + Y` で出る「画像オプション」の「画像の説明」に入れる。入れたら `read_doc` で `inlineObjects.<objectId>.inlineObjectProperties.embeddedObject.description` に入ったことを確かめる。急ぐときは `--alts alts.json` (`{"<objectId>": "説明"}`) で変換時に上書きできるが、次の反映で消えるので、ドラフトにも入れておく
