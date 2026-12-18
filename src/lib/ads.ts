/**
 * 広告枠（こうこくわく）の決まりごと。画面の部品は src/components/ad-slot.tsx。
 *
 * 枠の中身は、上から順に差し替えていく予定:
 *   1. 自社の告知（今はここ。KJ さんのチームの prodartsmap.jp と dartrip.app）
 *   2. AdMob（Google の自動広告）
 *   3. 純広告（企業と直接契約した広告）
 * 広告・PR の表示には必ず「PR」と付ける。アリエスの会話・確認・入力画面・ウィジェットには枠を置かない。
 */

/** アプリの中の広告枠。位置は TimeTree と同じ（KJ さん決定 2026-12-19） */
export type AdSlotId =
  /** 予定表の月の見出しのすぐ下のバナー（× で閉じられる） */
  | 'calendar-top'
  /** 今日の画面のいちばん下の大きな枠（TimeTree の日付画面の下と同じ） */
  | 'today-bottom';

/** 枠の形。banner = 細長い帯、large = 画像の大きな枠 */
export type AdSize = 'banner' | 'large';

export const AdSlotSizes: Record<AdSlotId, AdSize> = {
  'calendar-top': 'banner',
  'today-bottom': 'large',
};

/**
 * 広告画像の縦横比（横 ÷ 縦）。広告の画像はこの比率で作る。
 * banner は 横 1200 × 縦 300（4:1）、large は 横 1200 × 縦 628（約 1.91:1、AdMob や SNS 広告と同じ比率）
 */
export const AdImageRatio: Record<AdSize, number> = { banner: 4, large: 1200 / 628 };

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
  /** バナー画像（4:1）。require('…png') で渡す。ないときは文字で出す */
  bannerImage?: number;
  /** 大きな枠の画像（1200×628）。ないときは文字で出す */
  largeImage?: number;
};

/** 本物の広告が入るまで枠に出す、自社サービスの告知 */
export const HouseAds: readonly HouseAd[] = [
  {
    id: 'pdm',
    title: 'プロダーツマップ',
    body: 'お店・選手・イベントを地図で探す',
    url: 'https://prodartsmap.jp',
    color: '#16213E',
  },
  {
    id: 'dartrip',
    title: 'Dartrip',
    body: '遠征の宿・移動・締切をまとめて管理',
    url: 'https://dartrip.app',
    color: '#0D74CE',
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
