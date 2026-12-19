import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import * as WebBrowser from 'expo-web-browser';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View, type GestureResponderEvent } from 'react-native';

import { HouseAdImages } from '@/components/ad-images';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { AdImageRatio, adsEnabled, AdSlotSizes, isAdTap, pickHouseAd, type AdSlotId, type HouseAd } from '@/lib/ads';

/** × で閉じたバナー。アプリを開き直すまで出さない */
const closedSlots = new Set<AdSlotId>();

/**
 * 広告枠。位置は TimeTree と同じ（予定表の上のバナー、今日の画面の下の大きな枠）。
 * 今は自社サービス（プロダーツマップ・Dartrip）の告知を出す。
 * AdMob や純広告に切り替えるときは、この部品の中身だけを差し替える（画面側は変えない）。
 */
export function AdSlot({ slot, seed = 0 }: { slot: AdSlotId; seed?: number }) {
  const [closed, setClosed] = useState(() => closedSlots.has(slot));
  if (closed || !adsEnabled()) return null;
  const ad = pickHouseAd(seed);
  if (!ad) return null;
  const open = () => WebBrowser.openBrowserAsync(ad.url);

  if (AdSlotSizes[slot] === 'banner') {
    return (
      <Banner
        ad={ad}
        onPress={open}
        onClose={() => {
          closedSlots.add(slot);
          setClosed(true);
        }}
      />
    );
  }
  if (AdSlotSizes[slot] === 'largeBanner') return <LargeBanner ad={ad} onPress={open} />;
  return <Rectangle ad={ad} onPress={open} />;
}

/**
 * 広告を開くのは、指をほとんど動かさずに離したときだけ。
 * 横にはらってタブを移るときや、スクロールの途中で広告が開かないようにする。
 */
function useAdPress(open: () => void) {
  const start = useRef<{ x: number; y: number } | null>(null);
  return {
    onPressIn: (e: GestureResponderEvent) => {
      start.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
    },
    onPress: (e: GestureResponderEvent) => {
      if (isAdTap(start.current, { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY })) open();
      start.current = null;
    },
  };
}

function PrBadge() {
  const theme = useTheme();
  return (
    <View style={[styles.pr, { backgroundColor: theme.backgroundSelected }]}>
      <ThemedText type="small" themeColor="textSecondary" style={styles.prText}>
        PR
      </ThemedText>
    </View>
  );
}

/** 画像がまだないときに、広告主の色と名前で埋める */
function Placeholder({ ad, compact }: { ad: HouseAd; compact?: boolean }) {
  return (
    <View style={[styles.placeholder, { backgroundColor: ad.color }]}>
      <ThemedText style={[compact ? styles.placeholderSmall : styles.placeholderLarge, { color: '#fff' }]} numberOfLines={1}>
        {ad.title}
      </ThemedText>
    </View>
  );
}

function Banner({ ad, onPress, onClose }: { ad: HouseAd; onPress: () => void; onClose: () => void }) {
  const press = useAdPress(onPress);
  const theme = useTheme();
  return (
    <View style={[styles.banner, { backgroundColor: theme.background, borderColor: theme.border }]}>
      <Pressable
        {...press}
        accessibilityRole="link"
        accessibilityLabel={`PR ${ad.title}。${ad.body}`}
        style={({ pressed }) => [styles.bannerPress, pressed && styles.pressed]}>
        {HouseAdImages[ad.id]?.banner ? (
          <Image source={HouseAdImages[ad.id]?.banner} style={[styles.bannerImage, { aspectRatio: AdImageRatio.banner }]} contentFit="cover" />
        ) : (
          <>
            <View style={styles.bannerThumb}>
              <Placeholder ad={ad} compact />
            </View>
            <View style={styles.bannerBody}>
              <ThemedText type="smallBold" numberOfLines={1}>
                {ad.title}
              </ThemedText>
              <View style={styles.bannerLine}>
                <PrBadge />
                <ThemedText type="small" themeColor="textSecondary" numberOfLines={1} style={styles.flex}>
                  {ad.body}
                </ThemedText>
              </View>
            </View>
          </>
        )}
      </Pressable>
      {HouseAdImages[ad.id]?.banner && (
        <View style={styles.bannerPr}>
          <PrBadge />
        </View>
      )}
      <Pressable
        onPress={onClose}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel="広告を閉じる"
        style={[styles.close, { backgroundColor: theme.text }]}>
        <ThemedText style={[styles.closeText, { color: theme.background }]}>×</ThemedText>
      </Pressable>
    </View>
  );
}

/** 大きいバナー（320×100）。画像だけを角丸で出し、左下に PR を付ける */
function LargeBanner({ ad, onPress }: { ad: HouseAd; onPress: () => void }) {
  const press = useAdPress(onPress);
  const image = HouseAdImages[ad.id]?.largeBanner;
  return (
    <Pressable
      {...press}
      accessibilityRole="link"
      accessibilityLabel={`PR ${ad.title}。${ad.body}`}
      style={({ pressed }) => [styles.largeBanner, { aspectRatio: AdImageRatio.largeBanner }, pressed && styles.pressed]}>
      {image ? <Image source={image} style={styles.fill} contentFit="cover" /> : <Placeholder ad={ad} />}
      <View style={styles.bannerPr}>
        <PrBadge />
      </View>
    </Pressable>
  );
}

/** 広告の動画。音なしで自動再生し、くり返す（TimeTree の動画広告と同じ） */
function AdVideo({ source }: { source: number }) {
  const player = useVideoPlayer(source, (p) => {
    p.muted = true;
    p.loop = true;
    p.play();
  });
  return (
    <View style={styles.video} pointerEvents="none">
      <VideoView player={player} style={styles.fill} contentFit="cover" nativeControls={false} />
    </View>
  );
}

function Rectangle({ ad, onPress }: { ad: HouseAd; onPress: () => void }) {
  const press = useAdPress(onPress);
  const theme = useTheme();
  const images = HouseAdImages[ad.id];
  return (
    <Pressable
      {...press}
      accessibilityRole="link"
      accessibilityLabel={`PR ${ad.title}。${ad.body}`}
      style={({ pressed }) => [styles.large, { borderTopColor: theme.border }, pressed && styles.pressed]}>
      <View style={styles.largeHead}>
        {HouseAdImages[ad.id]?.icon ? (
          <Image source={HouseAdImages[ad.id]?.icon} style={styles.avatar} />
        ) : (
          <View style={[styles.avatar, { backgroundColor: ad.color }]} />
        )}
        <ThemedText type="smallBold">{ad.title}</ThemedText>
        <PrBadge />
      </View>
      {images?.video ? (
        <AdVideo source={images.video} />
      ) : (
        <View style={{ aspectRatio: AdImageRatio.rectangle }}>
          {images?.rectangle ? (
            <Image source={images.rectangle} style={styles.fill} contentFit="cover" />
          ) : (
            <Placeholder ad={ad} />
          )}
        </View>
      )}
      <View style={styles.largeFoot}>
        <View style={styles.flex}>
          <ThemedText type="smallBold" numberOfLines={1}>
            {ad.title}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
            {ad.body}
          </ThemedText>
        </View>
        <View style={[styles.cta, { backgroundColor: theme.text }]}>
          <ThemedText type="smallBold" style={{ color: theme.background }}>
            詳しく見る
          </ThemedText>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  fill: { width: '100%', height: '100%' },
  pressed: { opacity: 0.7 },
  pr: { borderRadius: Spacing.one, paddingHorizontal: Spacing.one + 2 },
  prText: { fontSize: 10, lineHeight: 16, fontWeight: 700 },
  placeholder: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.two },
  placeholderSmall: { fontSize: 11, lineHeight: 14, fontWeight: 700 },
  placeholderLarge: { fontSize: 28, lineHeight: 36, fontWeight: 800 },
  banner: {
    marginHorizontal: Spacing.three,
    marginVertical: Spacing.two,
    borderRadius: Spacing.three,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  bannerPress: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, minHeight: 56 },
  bannerImage: { width: '100%' },
  bannerThumb: { width: 96, alignSelf: 'stretch' },
  bannerBody: { flex: 1, gap: Spacing.one, paddingRight: Spacing.five },
  bannerLine: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  bannerPr: { position: 'absolute', left: Spacing.two, bottom: Spacing.two },
  close: {
    position: 'absolute',
    top: Spacing.two,
    right: Spacing.two,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: { fontSize: 14, lineHeight: 16, fontWeight: 700 },
  video: { aspectRatio: AdImageRatio.rectangle, backgroundColor: '#000' },
  largeBanner: { marginTop: Spacing.four, borderRadius: Spacing.three, overflow: 'hidden' },
  large: { borderTopWidth: StyleSheet.hairlineWidth, marginTop: Spacing.four, marginHorizontal: -Spacing.three },
  largeHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, padding: Spacing.three },
  avatar: { width: 28, height: 28, borderRadius: 14 },
  largeFoot: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, padding: Spacing.three },
  cta: { paddingHorizontal: Spacing.four, paddingVertical: Spacing.two + 2, borderRadius: Spacing.two },
});
