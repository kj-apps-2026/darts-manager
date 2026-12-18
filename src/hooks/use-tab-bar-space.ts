import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BottomTabInset } from '@/constants/theme';

/**
 * iPhone の下のタブ（浮いているバー）の上端が、ホームバーの領域（safe area）からどれだけ上にあるか。
 * KJ さんの iPhone の画面写真で測った値（タブの上端は画面の下から 82pt、safe area は 34pt）。
 */
const TAB_BAR_HEIGHT_IOS = 48;

/**
 * 画面の一番下から、下のタブの上端までの高さ。
 * 下に置く部品（＋ボタン、入力欄、一覧の最後）がタブに隠れないよう、この分を空ける（アプリ全体で共通）。
 */
export function useTabBarSpace(): number {
  const insets = useSafeAreaInsets();
  return Platform.OS === 'ios' ? insets.bottom + TAB_BAR_HEIGHT_IOS : BottomTabInset;
}
