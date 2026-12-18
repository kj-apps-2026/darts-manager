import { useEffect, useRef } from 'react';
import {
  Keyboard,
  ScrollView,
  TextInput,
  type KeyboardEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
  type ScrollViewProps,
} from 'react-native';

/** 入力欄の下に残すすき間 */
const MARGIN = 24;
/** 見出しなどで隠れる画面の上の部分のめやす（入力欄の上端がここより上に行かないようにする） */
const TOP_LIMIT = 110;

/**
 * 入力欄のある画面用のスクロール。キーボードが出たら、入力中の欄が「まるごと」キーボードの上に見えるところまで
 * 自動でスクロールする（iPhone 標準の動きは、文字を打つ行だけを見せるので欄の下が隠れてしまうため）。
 */
export function KeyboardScrollView({ onScroll, children, ...props }: ScrollViewProps) {
  const scroll = useRef<ScrollViewInstance>(null);
  const offset = useRef(0);

  useEffect(() => {
    const reveal = (e: KeyboardEvent) => {
      const input = TextInput.State.currentlyFocusedInput() as
        | { measureInWindow?: (cb: (x: number, y: number, w: number, h: number) => void) => void }
        | null;
      if (!input?.measureInWindow) return;
      const keyboardTop = e.endCoordinates.screenY;
      input.measureInWindow((_x, y, _w, h) => {
        const overflow = y + h + MARGIN - keyboardTop;
        // 欄がとても高いときは、上端が見出しに隠れない範囲までにとどめる
        const delta = Math.min(overflow, y - TOP_LIMIT);
        if (delta > 0) scroll.current?.scrollTo({ y: offset.current + delta, animated: true });
      });
    };
    const shown = Keyboard.addListener('keyboardDidShow', reveal);
    const changed = Keyboard.addListener('keyboardDidChangeFrame', reveal);
    return () => {
      shown.remove();
      changed.remove();
    };
  }, []);

  return (
    <ScrollView
      ref={scroll}
      // キーボードの分だけ下を空けて、一番下の欄までスクロールできるようにする（iPhone）
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      scrollEventThrottle={16}
      {...props}
      onScroll={(e: NativeSyntheticEvent<NativeScrollEvent>) => {
        offset.current = e.nativeEvent.contentOffset.y;
        onScroll?.(e);
      }}>
      {children}
    </ScrollView>
  );
}
