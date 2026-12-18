import type { ReactNode } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

/** これ以上指を動かすか、速くはらえば月を切り替える */
const DISTANCE_RATIO = 0.25;
const FLICK_VELOCITY = 500;
const DURATION = 200;

/**
 * 中身（月の予定表）を左右のフリックで動かす枠。
 * 左へはらうと次の月、右へはらうと前の月に切り替わる（iPhone の写真やカレンダー系アプリと同じ向き）。
 * 縦の動きでは反応しないので、画面の上下スクロールや日付のタップはそのまま使える。
 */
export function MonthSwipe({
  onChange,
  children,
}: {
  onChange: (delta: 1 | -1) => void;
  children: ReactNode;
}) {
  const width = useSharedValue(0);
  const x = useSharedValue(0);

  const onLayout = (e: LayoutChangeEvent) => {
    width.value = e.nativeEvent.layout.width;
  };

  // 新しい月が描かれるのを待ってから、反対側から滑り込ませる（古い月が一瞬見えないように）
  const slideIn = (dir: number) => {
    onChange(dir < 0 ? 1 : -1);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        x.value = -dir * width.value;
        x.value = withTiming(0, { duration: DURATION });
      }),
    );
  };

  const pan = Gesture.Pan()
    .activeOffsetX([-15, 15])
    .failOffsetY([-12, 12])
    .onUpdate((e) => {
      x.value = e.translationX;
    })
    .onEnd((e) => {
      const w = width.value || 1;
      const passed = Math.abs(e.translationX) > w * DISTANCE_RATIO || Math.abs(e.velocityX) > FLICK_VELOCITY;
      if (!passed || e.translationX === 0) {
        x.value = withTiming(0, { duration: DURATION });
        return;
      }
      const dir = e.translationX < 0 ? -1 : 1;
      // いまの月を画面の外へ送り出してから月を切り替える（続きは slideIn）
      x.value = withTiming(dir * w, { duration: DURATION }, (finished) => {
        if (finished) scheduleOnRN(slideIn, dir);
      });
    });

  const animated = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }],
  }));

  return (
    <View onLayout={onLayout} style={styles.clip}>
      <GestureDetector gesture={pan}>
        <Animated.View style={animated}>{children}</Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
});
