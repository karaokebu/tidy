# 動画の出典

`big-buck-bunny-1440p30.mp4` は [Big Buck Bunny](https://peach.blender.org/about/) の 4K・30 fps 版の 75.7 秒から約 33 秒を切り出し、映像を 2560×1440 に縮小して H.264 で圧縮し直し、音声を AAC にしたもの。4K・60 fps のままだと iPad で事前エンコードが失敗するため、2K・30 fps にしている。`big-buck-bunny-thumb.webp` はその 1 コマ。

- 表記: (c) copyright 2008, Blender Foundation / www.bigbuckbunny.org
- 4K・30 fps 版の制作: [Janus Bager Kristensen](http://bbb3d.renderfarming.net)
- ライセンス: [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)
- 取得元: https://download.blender.org/demo/movies/BBB/bbb_sunflower_2160p_30fps_normal.mp4.zip

動画はリポジトリに入れず、公開 R2 バケット `karaokebu-assets` から https://assets.tidy.stream/big-buck-bunny-1440p30.mp4 で直接配信している。バケットの作成とアップロードは `terraform/scripts/publish-sample-video.sh` で行う。

エッジとブラウザのキャッシュに古い動画が残るので、差し替えるときはファイル名を変え、スクリプトと `video-capture.ts` の URL も合わせる。CDN に載るのは 1 ファイル 512 MB まで。
