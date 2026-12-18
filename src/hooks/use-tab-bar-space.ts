import { Platform } from 'react-native';
import { initialWindowMetrics, useSafeAreaInsets } from 'react-native-safe-area-context';

import { BottomTabInset } from '@/constants/theme';

/**
 * 読み取れなかったときの予備の値。iPhone の下のタブ（浮いているバー）の上端が、
 * ホームバーの領域（safe area）からどれだけ上にあるか。KJ さんの iPhone の画面写真で測った値。
 */
const TAB_BAR_HEIGHT_IOS = 48;

/**
 * 画面の一番下から、下のタブの上端までの高さ。
 * 下に置く部品（＋ボタン、入力欄、一覧の最後）がタブに隠れないよう、この分を空ける（アプリ全体で共通）。
 *
 * iPhone は、タブの中の画面に「タブで隠れる範囲」を safe area として教えてくれる。
 * タブの各画面は TabSwipe の中で SafeAreaProvider を置き直しているので、ここで読む下の safe area は
 * 機種や文字の大きさに合わせたタブの上端になる。読み取れないとき（タブの分が入っていない）は予備の値を使う。
 */
export function useTabBarSpace(): number {
  const insets = useSafeAreaInsets();
  if (Platform.OS !== 'ios') return BottomTabInset;
  const homeBar = initialWindowMetrics?.insets.bottom ?? 0;
  // ホームバーの分しかない＝タブの分が入っていない
  if (insets.bottom > homeBar + 20) return insets.bottom;
  return homeBar + TAB_BAR_HEIGHT_IOS;
}
