import { Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatDayLabel, parseLocal } from '@/lib/date';

export type DateFieldMode = 'date' | 'time';

export type DateFieldProps = {
  mode: DateFieldMode;
  /** mode が date なら "YYYY-MM-DD"、time なら "HH:mm" */
  value: string;
  onChange: (value: string) => void;
  accessibilityLabel: string;
};

/** 値を Date にする。time のときは今日の日付にその時刻を載せる */
export function toDate(mode: DateFieldMode, value: string): Date {
  if (mode === 'date') return parseLocal(value) ?? new Date();
  const [h, m] = value.split(':').map(Number);
  const d = new Date();
  d.setHours(Number.isFinite(h) ? h : 10, Number.isFinite(m) ? m : 0, 0, 0);
  return d;
}

/** 表示用の文字。"12月18日(金)" または "18:00" */
export function displayValue(mode: DateFieldMode, value: string): string {
  if (mode === 'time') return value;
  const d = parseLocal(value);
  return d ? `${d.getFullYear()}年${formatDayLabel(d)}` : value;
}

/** 押すとピッカーが開く、入力欄の見た目のボタン（Android 用） */
export function FieldButton({
  label,
  onPress,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  accessibilityLabel: string;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [
        styles.field,
        { backgroundColor: theme.backgroundElement },
        pressed && { opacity: 0.7 },
      ]}>
      <ThemedText>{label}</ThemedText>
    </Pressable>
  );
}

export const styles = StyleSheet.create({
  field: {
    flex: 1,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
});
