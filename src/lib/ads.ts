/**
 * 広告枠（こうこくわく）の決まりごと。画面の部品は src/components/ad-slot.tsx。
 *
 * 枠の中身は、上から順に差し替えていく予定:
 *   1. 自社の告知（今はここ。KJ さんのチームの prodartsmap.jp と dartrip.app）
 *   2. AdMob（Google の自動広告）
 *   3. 純広告（企業と直接契約した広告）
 * 広告・PR の表示には必ず「PR」と付ける。アリエスの会話・確認・入力画面・ウィジェットには枠を置かない。
 */

/**
 * アプリの中の広告枠（KJ さん決定 2026-12-19）。
 * 形は、将来そのまま AdMob の広告に差し替えられるよう、AdMob の標準サイズに合わせる。
 */
export type AdSlotId =
  /** 予定表の月の見出しのすぐ下。AdMob「バナー」320×50（× で閉じられる） */
  | 'calendar-top'
  /** 今日の画面のいちばん下。AdMob「レクタングル（中）」300×250（動画も流せる） */
  | 'today-bottom'
  /** 確認の画面のいちばん下。AdMob「レクタングル（中）」300×250（動画も流せる） */
  | 'review-bottom'
  /** アリエス（AI との会話）の画面のいちばん上。AdMob「バナー」320×50（× で閉じられる） */
  | 'manager-top';

/** 枠の形。AdMob の標準サイズの名前に合わせている */
export type AdSize = 'banner' | 'largeBanner' | 'rectangle';

export const AdSlotSizes: Record<AdSlotId, AdSize> = {
  'calendar-top': 'banner',
  'today-bottom': 'rectangle',
  'review-bottom': 'rectangle',
  'manager-top': 'banner',
};

/**
 * 枠の縦横比（横 ÷ 縦）。広告の画像・動画はこの比率で作る。
 *   banner      = 320×50  （画像は 1280×200）
 *   largeBanner = 320×100 （画像は 1280×400）
 *   rectangle   = 300×250 （画像は 1200×1000、動画は 720×600）
 */
export const AdImageRatio: Record<AdSize, number> = {
  banner: 320 / 50,
  largeBanner: 320 / 100,
  rectangle: 300 / 250,
};

export type HouseAd = {
  id: string;
  /** 広告主の名前 */
  title: string;
  /** 1 行の説明 */
  body: string;
  /** タップしたときに開くページ */
  url: string;
  /** 画像がまだないときの色 */
  color: string;
};

/**
 * 本物の広告が入るまで枠に出す、自社サービスの告知。
 * 画像は src/components/ad-images.ts（各サイトの OG 画像とアイコンから作った。assets/ads/）。
 */
export const HouseAds: readonly HouseAd[] = [
  {
    id: 'pdm',
    title: 'ProDartsMap',
    body: 'プロのホームショップと大会会場を地図で探す',
    url: 'https://prodartsmap.jp',
    color: '#0A2A66',
  },
  {
    id: 'dartrip',
    title: 'Dartrip',
    body: '勝負の日まで、遠征を整える。宿・移動・経費を仲間と共有',
    url: 'https://dartrip.app/e/15',
    color: '#0F131B',
  },
];

/**
 * 告知を順番に出す。seed（日付など）が変わると次の告知になる。
 * 同じ seed なら同じ告知が出るので、画面がちらつかない。
 */
export function pickHouseAd(seed: number, ads: readonly HouseAd[] = HouseAds): HouseAd | null {
  if (ads.length === 0) return null;
  const i = ((Math.trunc(seed) % ads.length) + ads.length) % ads.length;
  return ads[i];
}

/**
 * 広告を出すかどうか。プレミアム会員（月 300 円）は広告なし。
 * 会員の仕組みができるまでは、全員に出す。
 */
export function adsEnabled(isPremium: boolean = false): boolean {
  return !isPremium;
}

/** 指がこれ以上動いたら「タップ」ではなく「はらい・スクロール」とみなす（pt） */
export const AD_TAP_SLOP = 10;

/**
 * 指を置いた位置と離した位置から、広告を開いてよい「タップ」かを判定する。
 * 横にはらってタブを移るときに、広告が開いてしまわないようにする。
 */
export function isAdTap(start: { x: number; y: number } | null, end: { x: number; y: number }): boolean {
  if (!start) return false;
  return Math.abs(end.x - start.x) <= AD_TAP_SLOP && Math.abs(end.y - start.y) <= AD_TAP_SLOP;
}
