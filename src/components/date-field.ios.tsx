import DateTimePicker from '@react-native-community/datetimepicker';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import { toDateKey, toTime } from '@/lib/date';

import { toDate, type DateFieldProps } from './date-field-shared';

/** iPhone 用。押すとカレンダーや時刻のホイールが吹き出しで開く（compact 表示） */
export function DateField({ mode, value, onChange, accessibilityLabel }: DateFieldProps) {
  const theme = useTheme();
  return (
    <View style={styles.wrap} accessibilityLabel={accessibilityLabel}>
      <DateTimePicker
        value={toDate(mode, value)}
        mode={mode}
        display="compact"
        locale="ja-JP"
        minuteInterval={5}
        accentColor={theme.accent}
        onValueChange={(_event, date) => onChange(mode === 'date' ? toDateKey(date) : toTime(date))}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'flex-start' },
});
