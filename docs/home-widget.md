# ホーム画面ウィジェットとブランドロゴ

## ブランドロゴ（FANaries v2.1）

- 受け取った実装素材は `assets/brand/fanaries/` に、受け取ったままの形（バイト一致）で置いています（使い方は同じ場所の `README.md`）。
  色の指定は `01_brand/brand_colors.json`（Deep Pine #25443D / Deep Terracotta #78372F / Pink #F2B49F / Cream #FFF4E8 ほか）。
- アプリで使っているのは、その素材をそのままコピーしたものです（形・色は変えていません）。
  - アプリのアイコン（iPhone・Android 共通）：`assets/images/icon.png` ＝ `03_icon/icon_master_1024.png`（角丸なし。角丸は OS が付けます）
  - Android のアダプティブアイコン：`android-icon-foreground/background/monochrome.png` ＝ `05_Android/adaptive_source/*_432.png`（背景色 #F2B49F）
  - Web の小さいアイコン：`favicon.png` ＝ `06_Web_PWA/favicon-48.png`
  - 起動時のロゴ：`fanaries-logo.png` ＝ `01_brand/logo_primary_transparent_1556x330.png`（白い画面の上）
  - 起動画面（スプラッシュ）とアリエス画面の見出し：`splash-icon.png`・`fanaries-mark.png` ＝ `01_brand/mark_primary_256.png`（起動画面の背景は #F2B49F）
- アプリ内のボタンなどの強調色（accent）は、明るい画面で Deep Pine、暗い画面で Pink にしています。
- iOS の `04_iOS`、Android の `05_Android/res` は Xcode・Android Studio 用の形です。
  このアプリは Expo が `app.json` から自動で作るので、そのまま使ってはいません（参考に保管）。

## ウィジェット

| サイズ | 表示 | タップしたとき |
| --- | --- | --- |
| 小 | 日付・時刻・気温・天気、予定と要確認の件数、最優先の1件（ほかN件） | 最優先の項目の画面（なければ「今日」） |
| 中 | 左：日付・時刻・気温・天気・降水確率・今日の予定・要確認<br>右：確認すべきこと上位2件（ほかN件） | 左は「今日」、各項目はその画面 |

- 中身は `src/lib/widget-model.ts` で作ります（テストは `tests/widget-model.test.ts`）。
  - 今日の予定の件数は「今日」画面と同じ数え方（`eventsOnDay`）
  - 要確認＝済んでいない締切のうち、期限超過・本日・3日以内のもの ＋ いま出ている「準備の確認」（アリエスの声かけ）
  - 並び順：期限超過 → 本日締切 → 3日以内 → 準備の確認。期限超過は「済んだ」を押すまで残ります
  - 「済んだ」は今までどおり「確認」画面で押します（ウィジェットから完了はできません。押し間違いで消えないように）
- 時刻は、その日の 0:00 から数える OS のタイマー表示です。OS が毎秒進めるので、アプリを開かなくても正しい時刻になります（秒まで表示されます）。
- 日付が変わる 0:00、締切を過ぎる瞬間、声かけが出る時刻、天気が古くなる時刻の表示を、先に7日分作っておきます。
- 予定が読み込めていないときは「—件」「アプリを開くと表示されます」と出し、0件とは見せません。

### 天気

- 無料でキーのいらない [Open-Meteo](https://open-meteo.com/)（気象庁のモデルを含む）から、今いる場所の気温・天気・今日の最大降水確率を取ります。
- 位置情報は「使用中のみ」。断られたら「位置情報オフ」と出し、場所を推定しません。
- アプリを開いたとき（30分以上たっていれば）取り直します。取ってから2時間たつと「天気更新待ち」にして、古い天気を今の天気として見せません。
- Open-Meteo の無料版は**商用不可**です。有料で公開する前に、有料プランか Apple の WeatherKit などへ切り替えます。

## 動かすために必要なこと

ウィジェットは Expo Go では動きません（ネイティブの部品が必要なため）。Expo Go では今までどおり、ウィジェット以外が動きます。

1. Apple Developer Program（年 99 米ドル）への登録。ウィジェットとアプリがデータを共有する「App Group」は、無料のアカウントでは使えません。
2. 開発用ビルド（development build）を EAS Build（クラウド）で作り、iPhone に入れる。
3. iPhone のホーム画面を長押し →「編集」→「ウィジェットを追加」→「FANaries」を選ぶ（https://support.apple.com/ja-jp/118610）。

設定は `app.json` の `expo-widgets`（App Group は `group.app.dartsmanager`）と `expo-location` にあります。
