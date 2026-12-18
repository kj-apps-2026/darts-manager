/**
 * 告知の画像（assets/ads/）。各サイトの OG 画像とアイコンから作った。
 * banner = 横 1280 × 縦 200（AdMob バナー 320×50）、large = 横 1200 × 縦 1000（AdMob レクタングル 300×250）、icon = 正方形。
 * video = 大きな枠で流す動画（720×600、音なし。X の紹介動画を切り出したもの）。
 * 画像がない告知は、文字と色で表示される。
 */
export type AdImages = { banner?: number; large?: number; icon?: number; video?: number };

export const HouseAdImages: Record<string, AdImages> = {
  pdm: {
    banner: require('../../assets/ads/pdm-banner.png'),
    large: require('../../assets/ads/pdm-large.png'),
    icon: require('../../assets/ads/pdm-icon.png'),
    video: require('../../assets/ads/pdm-video.mp4'),
  },
  dartrip: {
    banner: require('../../assets/ads/dartrip-banner.png'),
    large: require('../../assets/ads/dartrip-large.png'),
    icon: require('../../assets/ads/dartrip-icon.png'),
    video: require('../../assets/ads/dartrip-video.mp4'),
  },
};
