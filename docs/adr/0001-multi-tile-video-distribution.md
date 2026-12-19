# ADR 0001: マルチタイル配信の映像の配り方

- 状態: 一部置き換え ([ADR 0003](./0003-publish-from-admin-browser.md) で配信 PC をやめた)
- 日付: 2026-12-12
- 設計図: [FigJam の Architecture セクション](https://www.figma.com/board/nOfLUPbIJ74UsD3lGOgOEZ/?node-id=225-413)

## 背景

マルチタイル配信は、来場者のスマホを机に並べて 1 枚の画面にする作品である。並べた端末の数・大きさ・置き方で外形が決まる、いびつな画面になる。

ここに 1 本の映像 (動画・canvas・画面) を映したい。そのために次の 3 つを決める必要がある。

1. 映像を誰がどこで端末ごとに分けるか
2. どの経路で運ぶか
3. 全端末の表示をどうそろえるか

会場の回線は弱いと見込む。来場者の端末が受け取る分は避けられないが、会場から上りで送る量はできるだけ減らしたい。

前提として、次のものはもう `main` にある。

- パズルの Durable Object `PuzzleRoom` (`apps/backend/src/server/puzzle/infrastructure/room/puzzle-room.ts`): WebSocket Hibernation で部屋の端末をまとめ、`ping` / `pong` で時刻同期する。roster に端末の画面の実寸 (`spec`) と画面の px (`resolution`) を持ち、DO が決めた並べ方 (`puzzle.placements`、mm と 90° 単位の回転) を持つ
- パズルのメッセージの型と並べ方の計算 (`packages/tiling-puzzle`)

最初の試作の転がるボールのデモ (`Room` DO と `packages/room-protocol` のメッセージ) は消した (#52)。配信の制御は `PuzzleRoom` に寄せる (#53)。

## 決定

**AWS の GPU 付きワークステーション (以下、配信 PC) のブラウザで映像を作り、端末ごとに切り出してエンコードし、Cloudflare MoQ relay に publish する。会場からは映像を送らない。制御は Cloudflare (Worker + `PuzzleRoom` DO) に置く。**

```
┌──── 配信 PC (AWS の GPU ワークステーション) ────┐
│ ブラウザの配信ページ                            │
│   映像を作る (動画・canvas・画面)               │
│   → 端末ごとに crop・縮小                       │──tile/<deviceId>──▶ Cloudflare MoQ relay ──▶ 各タイル端末
│   → VideoEncoder (H.264、ハードウェア)          │   (WebTransport)                          (WebTransport)
└─────────────────────────────────────────────────┘
                ▲ 切り出し計画・時刻同期 (WebSocket)
Cloudflare (Worker + PuzzleRoom DO): ページ、部屋、配置、切り出し計画、時刻同期、演出、relay のトークン
```

会場の回線を使うのは、タイル端末が自分の track を受け取る分と、配信 PC をリモートで操作する分だけになる。

### 役割

| 担当                       | やること                                                                                                                                                                                                                        |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 配信 PC                    | ブラウザで配信ページを開き、映像を作る。切り出し計画に沿って端末ごとに crop・縮小し、`VideoEncoder` で H.264 (上限 720p) にして `tile/<deviceId>` を publish する。フレームには同期した時刻を付ける。音の track も publish する |
| Cloudflare MoQ relay       | 配信 PC が publish した track を、タイル端末に中継する                                                                                                                                                                          |
| PuzzleRoom DO (Cloudflare) | 端末の参加と配置を管理し、切り出し計画を計算して配る。配信 PC とタイルの時刻同期の基準になる。演出イベントも配る                                                                                                                |
| Worker (Cloudflare)        | relay の subscribe 用トークンをタイル端末に渡す                                                                                                                                                                                 |
| タイル端末                 | 自分の tile track だけを WebTransport で subscribe し、「同期した時刻 − 再生の遅延」に当たるフレームを全画面に描く。演出は映像の上に重ねる                                                                                      |

配信 PC は、会場からリモートデスクトップ (NICE DCV など) で操作する。

### 切り出し計画の再計算

`placements` が変わるたび (開始・途中参加・端末の削除・やり直し・抜けた端末を外す処理) に、`PuzzleRoom` が切り出し計画を作り直す。計画は roster と `placements` だけから決まるので、配信用に別の DO は作らない。分けると `placements` を DO の間で同期する必要があり、ずれると映像と並べ方が食い違う。計算はパッケージの純粋な関数にし、パズルの判定のコードとは混ぜない。

`placements` は正解の並べ方なので、パズルを開始した時点で計画が決まる。計画はパズルを解く前から配る。並べる前は各タイルにピースの映像が映り、正しく並べると 1 枚の映像になる。

1. 全端末の画面の外接矩形を `bounds` とする
2. 元の映像を `bounds` に cover で敷き、映像の 1px が机の上で何 mm かを決める
3. 各端末の画面の範囲 (mm) を、映像の px の範囲に変換する。回転した端末は外接矩形で切り出し、回転と余白の切り落としはタイル端末が描くときに行う
4. 出力の解像度は、画面の実 px と切り出す範囲の px の小さいほうにする (上限 720p)
5. 計画に `layoutVersion` と `switchAt` (次の group の境目にそろえた時刻) を付けて、配信 PC と全タイルに配る

配信 PC は `switchAt` の時刻に全 tile track でキーフレームを打ち、新しい切り方の group を始める。これで全端末が同じフレームで切り替わる。新しく参加した端末の track はその group から作る。抜けた端末の track は閉じる。

元の映像は配信 PC の中で作るので、解像度は上りの帯域に縛られない。台数が増えても、元の映像を細かくすれば壁全体が細かくなる。

### 表示のそろえ方

- 1 group = 1 GOP = 1 秒。group の境目は同期した時刻の 1 秒ちょうどにそろえる。途中参加と再接続は、最新 group の先頭 (キーフレーム) から見始める
- 時刻同期は `PuzzleRoom` との NTP 方式 (今の `ping` / `pong`)。往復が最短のサンプルで時計のずれを推定し、定期的に合わせ直す
- 全端末が「同期した時刻 − 再生の遅延」(250ms。[ADR 0002](./0002-tile-playout-buffer.md)) に当たるフレームを表示する。届く速さの差は再生の遅延で吸収する
- 音は会場のスピーカーにつないだ端末 1 台が音の track を subscribe し、映像と同じ遅延をかけて鳴らす

### 認証

Cloudflare MoQ relay のトークンは relay 単位で、publish / subscribe の操作だけを選べる (track ごとに絞れない)。

- publish できるトークンは配信 PC だけに置き、ブラウザに配るページには出さない
- タイル端末には Worker が subscribe 専用のトークンを渡す。どの track も見られるが、中身は会場で見せる映像なので許容する
- relay はイベントごとに作り、終わったらトークンを失効させる

## 検討した案

### 映像の分け方

| 案                                                  | 採らなかった理由                                                                           |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| 状態と時刻だけを配り、各端末で描く                  | ゲームや生成したビジュアルには向くが、映像は映せない。演出を重ねる層として残す             |
| 全体の映像を 1 本配り、各端末が自分の範囲を切り出す | 実装は一番軽い。ただし全端末が全体をデコードする必要があり、台数が増えても画質が上がらない |
| 会場のホスト PC で端末ごとにエンコードして publish  | 会場の上り回線を「台数 × ビットレート」使う。会場の回線が弱いと台数が増やせない            |

### 運び手と分割の置き場所

| 案                                                                                     | 採らなかった理由                                                                                                                                                                                |
| -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 会場から圧縮した映像を 1 本打ち上げ、GPU VM のトランスコーダーで分割、自前の moq-relay | 会場の上りは 1 本で済む。ただしトランスコーダー (Rust + ffmpeg) と relay の開発・運用 (ドメイン、TLS、監視) が重い。映像を配信 PC の中で作れば、そもそも打ち上げが要らない                      |
| DO が WebSocket で映像を中継する                                                       | TCP なので 1 つ詰まると後続も遅れる。古い group を捨てる仕組みや途中参加の処理を自前で作る必要がある。DO 1 つの転送量も不安                                                                     |
| Cloudflare Containers でトランスコードする                                             | 1 インスタンスが最大 4 vCPU で GPU がない。720p30 のソフトウェアエンコードは 1 本 0.5〜1 vCPU が目安で、台数に見合わない。外への通信が TCP の 80 / 443 だけのようで、QUIC の relay につなげない |

## 結果

良くなること

- 会場の上り回線をほぼ使わない。会場の回線はタイル端末が受け取る分だけになる
- 映像の作成・分割・エンコードがすべてブラウザの中で済み、フロントエンドと同じ TypeScript で書ける。自前のサーバーやトランスコーダーが要らない
- 各端末は自分の範囲だけを受け取ってデコードするので、通信量も処理も台数に比例して増えない
- 元の映像の解像度が上りの帯域に縛られないので、台数が増えるほど壁全体を細かくできる
- relay の運用 (ドメイン、TLS、スケール) を Cloudflare に任せられる。ベータの間は無料
- QUIC なので、混んだ会場の Wi-Fi でも track 同士が巻き込み合わず、古い group を捨てて最新から送り直せる

引き受けること

- 配信 PC (AWS の GPU インスタンス) を借りる費用。使うときだけ起動する
- 配信 PC の性能 (同時に回せるハードウェアエンコードの数) が台数の上限になる
- 配信 PC が落ちると映像が全部止まる
- Cloudflare MoQ relay はベータで、API が変わる可能性がある。WebSocket の予備経路はない
- トークンを track ごとに絞れない
- `PuzzleRoom` に、配信 PC の役割 (admin とは別の secret で入る) と切り出し計画を足す必要がある。パズルのメッセージ (`packages/tiling-puzzle`) に、配信 PC へ全端末の計画を、タイルへ自分の track 名と回転を配るメッセージを足す (#53)

## 未確認のことと、確かめる順番

1. ブラウザから Cloudflare MoQ relay に publish し、iOS Safari / Android Chrome で subscribe できるか。relay は MoQ Transport の draft-14 / draft-16 に対応している。これに合うブラウザ用のライブラリを選ぶ。Safari の WebTransport は 26.4 で有効になったが、iOS では datagram が使えないと報告されている。だめなら、moq-relay を自前で立てて WebSocket の予備経路を使う
2. 配信 PC の Chrome で、ハードウェアの `VideoEncoder` (H.264 720p30) を同時にいくつ回せるか。NVENC の同時セッション数の上限も確かめる。Linux の Chrome はハードウェアエンコードの対応が弱いので、Windows のインスタンスから試す
3. 配信 PC で元の映像を作りながら、端末の数だけ crop・縮小が間に合うか (canvas / WebGL)
4. 会場から配信 PC をリモートで操作するときの遅延と、操作に使う回線の量
5. `PuzzleRoom` の切り出し計画と、`switchAt` による切り替え
6. 実機を並べて、端末間のずれ (目標は隣と 1 フレーム以内) と切り替えの見え方

## 参考

- [An API for MoQ: provision your own isolated relays (Cloudflare Blog)](https://blog.cloudflare.com/moq-relays)
- [The First MoQ CDN: Cloudflare (moq.dev)](https://moq.dev/blog/first-cdn/)
- [Containers limits (Cloudflare Docs)](https://developers.cloudflare.com/containers/platform-details/limits)
- [Containers outbound traffic (Cloudflare Docs)](https://developers.cloudflare.com/containers/configuration/outbound-traffic/)
- [WebTransport Is Now Baseline (WebRTC.ventures)](https://webrtc.ventures/2026/04/webtransport-is-now-baseline-what-it-means-for-real-time-media/)
