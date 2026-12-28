# 動画の出典

`big-buck-bunny.mp4` は [Big Buck Bunny](https://peach.blender.org/about/) の 4K・60 fps 版の 75.7 秒から約 33 秒を切り出したもの。映像は再圧縮せず、音声だけを AAC にしている。`big-buck-bunny-thumb.webp` はその 1 コマ。

- 表記: (c) copyright 2008, Blender Foundation / www.bigbuckbunny.org
- 4K・60 fps 版の制作: [Janus Bager Kristensen](http://bbb3d.renderfarming.net)
- ライセンス: [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)
- 取得元: https://download.blender.org/demo/movies/BBB/bbb_sunflower_2160p_60fps_normal.mp4.zip

動画はリポジトリに入れず、公開 R2 バケット `karaokebu-assets` から https://assets.tidy.stream/big-buck-bunny.mp4 で直接配信している。バケットの作成とアップロードは `terraform/scripts/publish-sample-video.sh` で行う。

ブラウザは一度落とした動画を Cache API に URL ごとに残し、次からは通信せずに開く。中身を差し替えるときは、同じ名前で上書きせず、ファイル名を変えてアップロードし、`SAMPLE_VIDEO_URL` を新しい URL にする。

エッジとブラウザのキャッシュに古い動画が残るので、差し替えるときはファイル名を変え、スクリプトと `publish-controller.ts` の URL も合わせる。CDN に載るのは 1 ファイル 512 MB まで。
