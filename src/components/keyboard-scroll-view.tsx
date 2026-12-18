import { useEffect, useRef, useState } from 'react';
import {
  Dimensions,
  Keyboard,
  Platform,
  ScrollView,
  TextInput,
  View,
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

type Measurable = { measureInWindow?: (cb: (x: number, y: number, w: number, h: number) => void) => void };

/**
 * 入力欄のある画面用のスクロール。キーボードが出始めた瞬間に、入力中の欄が「まるごと」キーボードの上に
 * 見えるところまで、キーボードと一緒に 1 回でスクロールする。
 * （iPhone 標準の自動スクロールは文字を打つ行だけを見せ、あとから直すと 2 段階の動きになるので使わない）
 */
export function KeyboardScrollView({ onScroll, children, ...props }: ScrollViewProps) {
  const scroll = useRef<ScrollViewInstance>(null);
  const offset = useRef(0);
  // 同じキーボード位置の知らせが続けて来ても、動かすのは 1 回だけにする
  const lastReveal = useRef({ top: -1, at: 0 });
  // キーボードの高さ。下にその分の余白を足して、一番下の欄までスクロールできるようにする
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    const reveal = (e: KeyboardEvent) => {
      const keyboardTop = e.endCoordinates.screenY;
      // 閉じるときも「枠が変わった」知らせが来るので、画面の下に消えた場合は余白を戻す
      if (keyboardTop >= Dimensions.get('screen').height) {
        setKeyboardHeight(0);
        lastReveal.current = { top: -1, at: 0 };
        return;
      }
      setKeyboardHeight(e.endCoordinates.height);
      const now = Date.now();
      if (lastReveal.current.top === keyboardTop && now - lastReveal.current.at < 500) return;
      lastReveal.current = { top: keyboardTop, at: now };
      // 下の余白が画面に反映されてから（2 フレーム後）動かす。先に動かすと、余白がなくて途中で止まる
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          const input = TextInput.State.currentlyFocusedInput() as Measurable | null;
          if (!input?.measureInWindow) return;
          input.measureInWindow((_x, y, _w, h) => {
            const overflow = y + h + MARGIN - keyboardTop;
            // 欄がとても高いときは、上端が見出しに隠れない範囲までにとどめる
            const delta = Math.min(overflow, y - TOP_LIMIT);
            if (delta > 0) scroll.current?.scrollTo({ y: offset.current + delta, animated: true });
          });
        }),
      );
    };
    const hide = () => {
      setKeyboardHeight(0);
      lastReveal.current = { top: -1, at: 0 };
    };
    // iPhone はキーボードが動き出す前（will）に知らせが来るので、同時に動かせる
    const ios = Platform.OS === 'ios';
    const subs = [
      Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', reveal),
      Keyboard.addListener(ios ? 'keyboardWillChangeFrame' : 'keyboardDidChangeFrame', reveal),
      Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', hide),
    ];
    return () => subs.forEach((s) => s.remove());
  }, []);

  return (
    <ScrollView
      ref={scroll}
      keyboardShouldPersistTaps="handled"
      scrollEventThrottle={16}
      {...props}
      onScroll={(e: NativeSyntheticEvent<NativeScrollEvent>) => {
        offset.current = e.nativeEvent.contentOffset.y;
        onScroll?.(e);
      }}>
      {children}
      {/* キーボードの高さ分の余白。これがあるので一番下の欄もキーボードの上まで上げられる */}
      <View style={{ height: keyboardHeight }} />
    </ScrollView>
  );
}
