import * as WebBrowser from 'expo-web-browser';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { adsEnabled, AdSizeHeights, AdSlotSizes, pickHouseAd, type AdSlotId } from '@/lib/ads';

/**
 * 広告枠。場所（slot）ごとに決まった大きさで場所を空け、今は自社サービスの告知を出す。
 * AdMob や純広告に切り替えるときは、この部品の中身だけを差し替える（画面側は変えない）。
 */
export function AdSlot({ slot, seed = 0 }: { slot: AdSlotId; seed?: number }) {
  const theme = useTheme();
  const size = AdSlotSizes[slot];
  if (!size || !adsEnabled()) return null;
  const ad = pickHouseAd(seed);
  if (!ad) return null;
  const isBanner = size === 'banner';

  return (
    <Pressable
      onPress={() => WebBrowser.openBrowserAsync(ad.url)}
      accessibilityRole="link"
      accessibilityLabel={`PR ${ad.title}。${ad.body}`}
      style={({ pressed }) => [
        styles.slot,
        { height: AdSizeHeights[size], backgroundColor: theme.backgroundElement, borderColor: theme.border },
        pressed && styles.pressed,
      ]}>
      <View style={[styles.bar, { backgroundColor: ad.color }]} />
      <View style={styles.body}>
        <ThemedText type="smallBold" numberOfLines={1}>
          {ad.title}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={isBanner ? 1 : 2}>
          {ad.body}
        </ThemedText>
      </View>
      <View style={[styles.pr, { borderColor: theme.textSecondary }]}>
        <ThemedText type="small" themeColor="textSecondary" style={styles.prText}>
          PR
        </ThemedText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  slot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    borderRadius: Spacing.three,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  pressed: { opacity: 0.7 },
  bar: { width: 6, height: '60%', borderRadius: 3 },
  body: { flex: 1, gap: Spacing.half },
  pr: { borderWidth: 1, borderRadius: Spacing.one, paddingHorizontal: Spacing.one, alignSelf: 'flex-start', marginTop: Spacing.two },
  prText: { fontSize: 10, lineHeight: 14, fontWeight: 600 },
});
