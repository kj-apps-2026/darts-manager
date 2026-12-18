/**
 * 告知の画像（assets/ads/）。各サイトの OG 画像とアイコンから作った。
 * banner = 横 1200 × 縦 300、large = 横 1200 × 縦 628、icon = 正方形。
 * 画像がない告知は、文字と色で表示される。
 */
export type AdImages = { banner?: number; large?: number; icon?: number };

export const HouseAdImages: Record<string, AdImages> = {
  pdm: {
    banner: require('../../assets/ads/pdm-banner.png'),
    large: require('../../assets/ads/pdm-large.png'),
    icon: require('../../assets/ads/pdm-icon.png'),
  },
  dartrip: {
    banner: require('../../assets/ads/dartrip-banner.png'),
    large: require('../../assets/ads/dartrip-large.png'),
    icon: require('../../assets/ads/dartrip-icon.png'),
  },
};
