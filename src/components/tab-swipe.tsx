import { router, useFocusEffect } from 'expo-router';
import { useCallback, type ReactNode } from 'react';
import { StyleSheet, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { initialWindowMetrics, SafeAreaProvider } from 'react-native-safe-area-context';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { neighborTab, TAB_PATHS, type TabName } from '@/lib/tabs';

/** これ以上指を動かすか、速くはらえば隣のタブへ移る */
const DISTANCE_RATIO = 0.22;
const FLICK_VELOCITY = 600;
/** 指に対して画面がどれだけついてくるか（隣がない端ではもっと重くする） */
const FOLLOW = 0.45;
const EDGE_FOLLOW = 0.15;
/** 新しいタブが横から入ってくるときの、ずらし始めの割合と時間 */
const ENTER_RATIO = 0.3;
const DURATION = 220;

/** はらって移った先のタブに「どちらから入ってくるか」を伝えるための置き場 */
const pending: { enter: { tab: TabName; from: 1 | -1 } | null } = { enter: null };

/** tab に「はらって来た向き」が残っていれば取り出す（一度きり） */
function takeEnter(tab: TabName): 1 | -1 | null {
  const enter = pending.enter;
  if (!enter || enter.tab !== tab) return null;
  pending.enter = null;
  return enter.from;
}

function setEnter(tab: TabName, from: 1 | -1) {
  pending.enter = { tab, from };
}

/**
 * タブの画面全体を包み、左右にはらうと隣のタブへ移す枠。
 * 左へはらうと右隣（今日 → 予定表 → 確認 → アリエス）、右へはらうと左隣へ。
 * 縦の動きが先なら反応しないので、上下のスクロールやタップはそのまま使える。
 */
export function TabSwipe({ tab, children }: { tab: TabName; children: ReactNode }) {
  const width = useSharedValue(0);
  const x = useSharedValue(0);
  const opacity = useSharedValue(1);
  const hasNext = neighborTab(tab, 1) !== null;
  const hasPrev = neighborTab(tab, -1) !== null;

  const onLayout = (e: LayoutChangeEvent) => {
    width.set(e.nativeEvent.layout.width);
  };

  // はらって来たときは、来た向きから少しずれた位置で薄く出し、すっと定位置へ
  useFocusEffect(
    useCallback(() => {
      const from = takeEnter(tab);
      if (from === null) return;
      x.set(from * width.get() * ENTER_RATIO);
      opacity.set(0.4);
      x.set(withTiming(0, { duration: DURATION }));
      opacity.set(withTiming(1, { duration: DURATION }));
    }, [tab, x, opacity, width]),
  );

  const go = (step: 1 | -1) => {
    const next = neighborTab(tab, step);
    if (!next) return;
    setEnter(next, step);
    router.navigate(TAB_PATHS[next]);
    // 離れた画面は見えないうちに元の位置へ戻しておく
    setTimeout(() => {
      x.set(0);
      opacity.set(1);
    }, 50);
  };

  const pan = Gesture.Pan()
    .activeOffsetX([-20, 20])
    .failOffsetY([-14, 14])
    .onUpdate((e) => {
      const canMove = e.translationX < 0 ? hasNext : hasPrev;
      x.set(e.translationX * (canMove ? FOLLOW : EDGE_FOLLOW));
    })
    .onEnd((e) => {
      const w = width.get() || 1;
      const step = e.translationX < 0 ? 1 : -1;
      const canMove = step === 1 ? hasNext : hasPrev;
      const passed =
        Math.abs(e.translationX) > w * DISTANCE_RATIO ||
        (Math.abs(e.velocityX) > FLICK_VELOCITY && Math.sign(e.velocityX) === Math.sign(e.translationX));
      if (!canMove || !passed || e.translationX === 0) {
        x.set(withTiming(0, { duration: DURATION }));
        return;
      }
      // いまの画面を少し送り出しながら薄くし、隣のタブへ
      x.set(withTiming(-step * w * ENTER_RATIO, { duration: DURATION / 2 }));
      opacity.set(
        withTiming(0.4, { duration: DURATION / 2 }, (finished) => {
          if (finished) scheduleOnRN(go, step);
        }),
      );
    });

  const animated = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [{ translateX: x.get() }],
  }));

  return (
    <GestureDetector gesture={pan}>
      <Animated.View onLayout={onLayout} style={[styles.fill, animated]}>
        {/* この画面の safe area（下のタブで隠れる範囲を含む）を読み直す。useTabBarSpace が使う */}
        <SafeAreaProvider initialMetrics={initialWindowMetrics}>{children}</SafeAreaProvider>
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
