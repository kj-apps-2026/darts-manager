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

import { KeyboardClearance } from '@/constants/theme';

/** 見出しなどで隠れる画面の上の部分のめやす（欄が高すぎるときも、上端はここより下に残す） */
const TOP_LIMIT = 110;

type Box = (x: number, y: number, w: number, h: number) => void;
type Host = {
  measureInWindow?: (cb: Box) => void;
  measureLayout?: (relativeTo: unknown, onSuccess: Box, onFail?: () => void) => void;
};

/**
 * 入力欄のある画面用のスクロール（アプリ全体の決まり）。
 * キーボードが出る・高さが変わる・別の欄に移る、どの場合も
 * 「入力中の欄の下端が、キーボードより KeyboardClearance（約 2.5 行）上に来る」位置まで 1 回でスクロールする。
 * 位置はページの中での欄の場所から毎回計算するので、何度呼ばれても同じ位置に落ち着く（2 段階に動かない）。
 */
export function KeyboardScrollView({ onScroll, children, ...props }: ScrollViewProps) {
  const scroll = useRef<ScrollViewInstance>(null);
  const offset = useRef(0);
  // キーボードの高さ。下にその分（＋すき間）の余白を足して、一番下の欄もキーボードの上まで上げられるようにする
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    const reveal = (keyboardTop: number) => {
      const view = scroll.current as unknown as (Host & ScrollViewInstance) | null;
      const content = scroll.current?.getInnerViewRef?.();
      const input = TextInput.State.currentlyFocusedInput() as Host | null;
      if (!view?.measureInWindow || !content || !input?.measureLayout) return;
      view.measureInWindow((_sx, scrollTop) => {
        // 欄の、ページの中での位置（スクロール量に左右されない）
        input.measureLayout!(content, (_x, y, _w, h) => {
          const visibleHeight = keyboardTop - scrollTop;
          // 欄の下端 + すき間 がキーボードの上端に来るスクロール量
          let target = y + h + KeyboardClearance - visibleHeight;
          // 欄がとても高いときは、上端が見出しに隠れないところまでにとどめる
          target = Math.min(target, y - Math.max(TOP_LIMIT - scrollTop, 0));
          // すでに見えているなら動かさない（下に戻すこともしない）
          if (target > offset.current + 1) scroll.current?.scrollTo({ y: target, animated: true });
        });
      });
    };

    const onKeyboard = (e: KeyboardEvent) => {
      const keyboardTop = e.endCoordinates.screenY;
      // 閉じるときも「枠が変わった」知らせが来るので、画面の下に消えた場合は余白を戻す
      if (keyboardTop >= Dimensions.get('screen').height) {
        setKeyboardHeight(0);
        return;
      }
      setKeyboardHeight(e.endCoordinates.height);
      // 下の余白が画面に反映されてから（2 フレーム後）動かす。先に動かすと余白がなくて途中で止まる
      requestAnimationFrame(() => requestAnimationFrame(() => reveal(keyboardTop)));
    };
    const hide = () => setKeyboardHeight(0);

    // iPhone はキーボードが動き出す前（will）に知らせが来るので、キーボードと一緒に動かせる
    const ios = Platform.OS === 'ios';
    const subs = [
      Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', onKeyboard),
      Keyboard.addListener(ios ? 'keyboardWillChangeFrame' : 'keyboardDidChangeFrame', onKeyboard),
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
      <View style={{ height: keyboardHeight ? keyboardHeight + KeyboardClearance : 0 }} />
    </ScrollView>
  );
}
