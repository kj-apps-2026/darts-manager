import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';
import Animated, { FadeOut } from 'react-native-reanimated';

/** ロゴを見せる最短の時間（ミリ秒） */
const MIN_SHOW_MS = 1200;
/** 消えるときのフェードの時間（ミリ秒） */
const FADE_MS = 400;
/** 横長ロゴの縦横比（1408×370） */
const LOGO_RATIO = 1408 / 370;

/**
 * アプリを開いたときに、横長のブランドロゴを白い画面で少しだけ見せる。
 * 予定の読み込みが終わり、かつ MIN_SHOW_MS たったら、ふわっと消える。
 * Expo Go では本物の起動画面（スプラッシュ）が出ないので、アプリの中で出している。
 */
export function LaunchLogo({ ready }: { ready: boolean }) {
  const [minTimePassed, setMinTimePassed] = useState(false);
  const { width } = useWindowDimensions();

  useEffect(() => {
    const t = setTimeout(() => setMinTimePassed(true), MIN_SHOW_MS);
    return () => clearTimeout(t);
  }, []);

  if (ready && minTimePassed) return null;

  const logoWidth = Math.min(width * 0.78, 420);
  return (
    <Animated.View exiting={FadeOut.duration(FADE_MS)} style={styles.overlay} pointerEvents="none">
      <Image
        source={require('@/assets/images/aries-logo-horizontal.png')}
        style={{ width: logoWidth, height: logoWidth / LOGO_RATIO }}
        contentFit="contain"
        accessibilityLabel="A.R.I.E.S. Automated Routine & Intelligent Everyday Support"
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // ロゴの白い背景と同じ白で画面をおおう（暗い設定でもロゴの見え方を変えない）
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
  },
});
