import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BottomTabInset } from '@/constants/theme';

/** iPhone の下のタブ（浮いているバー）の、ホームバーより上の高さのめやす */
const TAB_BAR_HEIGHT_IOS = 62;

/**
 * 画面の一番下から、下のタブの上端までの高さ。
 * 下に置く部品（＋ボタン、入力欄、一覧の最後）がタブに隠れないよう、この分を空ける（アプリ全体で共通）。
 */
export function useTabBarSpace(): number {
  const insets = useSafeAreaInsets();
  return Platform.OS === 'ios' ? insets.bottom + TAB_BAR_HEIGHT_IOS : BottomTabInset;
}
