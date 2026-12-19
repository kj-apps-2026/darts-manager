# FANaries 実装素材 v2.1

最新の配色、丸みのあるロゴ、キャッチコピー「やりたい未来をもっと叶える」を反映した実装用素材一式です。以前のv1.0・v2.0は変更していません。

## 収録内容
- 01_brand：主ロゴ（SVG・透過PNG・白背景PNG）、顔シンボル（SVG・PNG）、色指定
- 02_banner：通常ブランドバナー（1292×325、2584×650 PNG・SVG）。バクロニム正式英文2行は頭文字を強調して掲載
- 03_icon：1024×1024の角丸なしマスター、角丸プレビュー
- 04_iOS：AppIcon.appiconset（1024×1024 RGB PNGと設定）
- 05_Android：Android用res、アダプティブアイコン（API26以降）、単色テーマ対応（API33以降）、解像度別アイコン、Google Play用512×512
- 06_Web_PWA：192/512、マスク対応512、Apple Touch 180、favicon、manifest icons設定例
- 07_AD_PR：320×50・320×100・300×250の原寸PNGとSVG
- 08_reference：ブランドデザインおよび広告3サイズ確認用画像

## 使用方法
SVGのロゴは文字アウトライン化済みのため、別途フォントの導入は不要です。縦横比を維持し、周囲に十分な余白を確保してください。白背景PNGまたは透過PNGも利用できます。

iOSはAppIcon.appiconsetをXcodeの既存Assets.xcassetsへ配置し、AppIcon名を確認してください。角丸はOS側に任せます。Androidは05_Android/resのファイルを既存app/src/main/resへマージします。マニフェストのandroid:icon（@mipmap/ic_launcher）や必要に応じてandroid:roundIcon（@mipmap/ic_launcher_round）を確認してください。API33の単色アイコンを使用する場合は対応するSDK設定も確認してください。

Web/PWAは06_Web_PWA内の素材を使用し、manifest-icons.jsonのicons配列を既存manifestへ統合します。各srcは実際の配置先に合わせて変更してください。

## 広告の情報量
説明文は全バナーから除きました。320×50はロゴとPRのみに絞り、320×100はロゴ・正式英文、300×250はロゴ・ブランドコピー・正式英文としました。余白を優先し、無理にコピーや英文を配置していません。通常バナーにはブランドコピーと正式バクロニムを掲載しています。PR表示は全広告サイズに残しています。

## カラー
Deep Pine #25443D
Deep Terracotta #78372F
Pink #F2B49F（背景・向かって右目）
Cream #FFF4E8（顔）
Paper #F8F5EF
Ink #223E37
Muted #52665D

事業上の名称・商標の最終確認、既存iOS／Androidプロジェクトへの組み込み、実機での動作・表示確認は未実施です。アプリ機能、ウィジェット、予約・送信の承認方針は変更していません。

参考仕様：
https://developer.apple.com/documentation/xcode/configuring-your-app-icon
https://developer.android.com/develop/ui/compose/system/icon_design_adaptive
