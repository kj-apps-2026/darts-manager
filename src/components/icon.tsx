/**
 * 小さなアイコン。iPhone は SF Symbols（エスエフ・シンボルズ：Apple の絵文字のような部品）、
 * Android と Web は Material Symbols を使う。出せないときは fallback の文字を出す。
 */
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import type { ColorValue } from 'react-native';

import { ThemedText } from './themed-text';

export function Icon({
  name,
  fallback,
  color,
  size = 20,
}: {
  name: SymbolViewProps['name'];
  fallback: string;
  color: ColorValue;
  size?: number;
}) {
  return (
    <SymbolView
      name={name}
      size={size}
      tintColor={color}
      fallback={<ThemedText style={{ color, fontSize: size * 0.9, lineHeight: size * 1.1 }}>{fallback}</ThemedText>}
    />
  );
}
