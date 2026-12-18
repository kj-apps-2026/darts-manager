/**
 * 広告枠（こうこくわく）の決まりごと。画面の部品は src/components/ad-slot.tsx。
 *
 * 枠の中身は、上から順に差し替えていく予定:
 *   1. 自社の告知（今はここ。KJ さんのチームの prodartsmap.jp と dartrip.app）
 *   2. AdMob（Google の自動広告）
 *   3. 純広告（企業と直接契約した広告）
 * 広告・PR の表示には必ず「PR」と付ける。アリエスの会話・確認・入力画面・ウィジェットには枠を置かない。
 */

/** アプリの中の広告枠。場所ごとに 1 つの名前を持つ */
export type AdSlotId =
  /** 今日の画面の上部バナー（起動直後にいちばん多くの人に届く枠） */
  | 'today-top'
  /** 予定の一覧の途中に挟む枠（予定 FEED_AD_EVERY 件ごとに 1 つ） */
  | 'feed'
  /** 予定の詳細画面の下の枠（将来は 1 社だけに売る独占枠） */
  | 'event-detail'
  /** 予定表の日付マスの上に出す小さなアイコン（純広告専用。今は何も出さない） */
  | 'calendar-day-icon';

/** 枠の形。banner = 細長い帯、card = 予定カードと同じくらいの大きさ */
export type AdSize = 'banner' | 'card';

export const AdSlotSizes: Record<AdSlotId, AdSize | null> = {
  'today-top': 'banner',
  feed: 'card',
  'event-detail': 'card',
  // 場所だけ確保。中身は純広告が入るまで出さない
  'calendar-day-icon': null,
};

/** 枠の高さ（pt）。広告の画像を作るときもこの高さに合わせる */
export const AdSizeHeights: Record<AdSize, number> = { banner: 56, card: 96 };

export type HouseAd = {
  id: string;
  /** 大きく出す名前 */
  title: string;
  /** 1 行の説明 */
  body: string;
  /** タップしたときに開くページ */
  url: string;
  /** 左の色の帯 */
  color: string;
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

/** 予定の一覧で、何件ごとに広告を 1 つ挟むか */
export const FEED_AD_EVERY = 5;

/**
 * 告知を順番に出す。seed（日付や位置）が変わると次の告知になる。
 * 同じ画面の中では同じ seed なら同じ告知が出るので、画面がちらつかない。
 */
export function pickHouseAd(seed: number, ads: readonly HouseAd[] = HouseAds): HouseAd | null {
  if (ads.length === 0) return null;
  const i = ((Math.trunc(seed) % ads.length) + ads.length) % ads.length;
  return ads[i];
}

export type FeedEntry<T> = { kind: 'item'; item: T } | { kind: 'ad'; position: number };

/**
 * 一覧の every 件ごとに広告を挟む。最後の項目の後ろには付けない
 * （予定が少ない人には広告が出ず、一覧が広告で終わらない）。
 */
export function withFeedAds<T>(items: readonly T[], every: number = FEED_AD_EVERY): FeedEntry<T>[] {
  const out: FeedEntry<T>[] = [];
  let ads = 0;
  items.forEach((item, i) => {
    out.push({ kind: 'item', item });
    const count = i + 1;
    if (every > 0 && count % every === 0 && count < items.length) {
      out.push({ kind: 'ad', position: ads++ });
    }
  });
  return out;
}

/**
 * 広告を出すかどうか。プレミアム会員（月 300 円）は広告なし。
 * 会員の仕組みができるまでは、全員に出す。
 */
export function adsEnabled(isPremium: boolean = false): boolean {
  return !isPremium;
}
