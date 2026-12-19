/**
 * 告知の画像（assets/ads/）。各サイトの OG 画像とアイコンから作った。
 * banner = 1280×200（320×50）、largeBanner = 1280×400（320×100）、rectangle = 1200×1000（300×250）、icon = 正方形。
 * video = レクタングルの枠で流す動画（720×600、音なし。X の紹介動画を切り出したもの）。
 * 画像がない告知は、文字と色で表示される。
 */
export type AdImages = { banner?: number; largeBanner?: number; rectangle?: number; icon?: number; video?: number };

export const HouseAdImages: Record<string, AdImages> = {
  pdm: {
    banner: require('../../assets/ads/pdm-banner.png'),
    largeBanner: require('../../assets/ads/pdm-largebanner.png'),
    rectangle: require('../../assets/ads/pdm-large.png'),
    icon: require('../../assets/ads/pdm-icon.png'),
    video: require('../../assets/ads/pdm-video.mp4'),
  },
  dartrip: {
    banner: require('../../assets/ads/dartrip-banner.png'),
    largeBanner: require('../../assets/ads/dartrip-largebanner.png'),
    rectangle: require('../../assets/ads/dartrip-large.png'),
    icon: require('../../assets/ads/dartrip-icon.png'),
    video: require('../../assets/ads/dartrip-video.mp4'),
  },
};
