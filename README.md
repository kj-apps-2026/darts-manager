# FANaries（ファナリーズ）

やりたい未来をもっと叶える

Foresight, Assistance & Navigation / Automated Routine & Intelligent Everyday Support

AI マネージャーの名前は「FAN」（ファン）です。

プロダーツ選手のための、カレンダーに特化したスケジュール管理アプリです。
大会・店舗出演・練習・移動といったダーツの予定と、仕事・プライベート・遊び・催事などの毎日の予定を一つの予定表で管理し、
TimeTree や Google カレンダー、iPhone のカレンダーの上位互換を目指します。

Expo（React Native）で iPhone と Android の両方に向けて作っています。

## いまできること（試作品）

| 画面 | 内容 |
| --- | --- |
| 今日 | 今日の予定と、これから 7 日間の予定。確認待ちの件数 |
| 予定表 | 月の予定表。日ごとに予定のタイトルを種類の色で表示し、選んだ日の予定を下に一覧 |
| 確認 | 終わった予定を「この通りだった」とまとめて確認する。候補の予定を「決まった」にする |
| 予定の追加・編集 | タイトル、種類、確かさ（候補・予定・確認済み）、終日、日時、場所、メモ |
| 文字で入力 | 「来週水曜の10時から2時間、オンラインで定例MTG」のような文を AI が読み取り、追加画面に入れる。保存は本人が確かめてから |

- 種類：大会、店舗出演、練習、移動・宿泊、仕事、プライベート、遊び、催事
- 候補の予定は点線で表示し、決まった予定と見分けられるようにしています
- 予定は端末の中に保存します（アカウントや同期はまだありません）

## ホーム画面ウィジェット

日付・時刻・天気・気温と、今日の予定の件数・確認すべきことを iPhone のホーム画面に出せます（開発用ビルドが必要）。詳しくは [docs/home-widget.md](docs/home-widget.md)。

## 動かし方

```bash
npm install
npm start        # Expo Go で QR コードを読み取る
npm run web      # ブラウザで確認する
```

## 文字入力（AI 読み取り）サーバー

文字入力の読み取りは、`server/` の小さなサーバーが AI に頼んで行います。
AI を使うためのキー（API キー）はアプリに入れると盗まれるので、サーバーだけが持ちます。
いまは開発用として、Metro と同じ PC で動かします（同じ Wi-Fi の iPhone から自動でつながります）。

使う AI は `server/.env` の `LLM_PROVIDER` で切り替えます。

| LLM_PROVIDER | AI | 使う場面 |
| --- | --- | --- |
| `gemini`（既定） | Google Gemini 3.5 Flash-Lite | 開発中、無料枠で試す |
| `claude` | Claude Haiku 5.5 | Max の API クレジットや前払いがあるとき。リリース向け |

```bash
cd server
npm install
copy .env.example .env   # Mac/Linux は cp .env.example .env
# .env をメモ帳で開き、GEMINI_API_KEY= のあとにキーを貼る（チャットには貼らない）
npm start                # 「予定の読み取りサーバー: http://0.0.0.0:8787（AI: gemini）」と出れば OK
```

- Gemini の無料枠は回数に上限があり、送った内容が Google のサービス改善に使われることがあります。本物の個人の予定は入れず、お試しの文で使ってください
- Windows で「ファイアウォールで Node.js のアクセスを許可しますか」と出たら、プライベートネットワークを許可します
- 別の場所のサーバーを使うときは、アプリ側の `.env` に `EXPO_PUBLIC_PARSER_URL=https://...` を書きます
- ストアに出す前に、このサーバーをクラウドに移す必要があります

## 開発

```bash
npm run typecheck
npm run lint
npm test
```

- 画面は `src/app/`（Expo Router）、部品は `src/components/`、データと日付の処理は `src/lib/` にあります
- `src/lib/` の関数は画面に依存しないので、`tests/` で Node のテストランナーから確かめています
