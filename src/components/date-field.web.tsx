import { View } from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import { Spacing } from '@/constants/theme';

import type { DateFieldProps } from './date-field-shared';

/** Web 用。ブラウザ標準の日付・時刻の入力欄を使う */
export function DateField({ mode, value, onChange, accessibilityLabel }: DateFieldProps) {
  const theme = useTheme();
  return (
    <View style={{ flex: 1 }}>
      <input
        type={mode}
        value={value}
        step={mode === 'time' ? 300 : undefined}
        aria-label={accessibilityLabel}
        onChange={(e) => e.target.value && onChange(e.target.value)}
        style={{
          font: 'inherit',
          fontSize: 16,
          color: theme.text,
          backgroundColor: theme.backgroundElement,
          border: 'none',
          borderRadius: Spacing.two,
          padding: `${Spacing.two}px ${Spacing.three}px`,
          width: '100%',
          boxSizing: 'border-box',
        }}
      />
    </View>
  );
}
