import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';

import { toDateKey, toTime } from '@/lib/date';

import { displayValue, FieldButton, toDate, type DateFieldProps } from './date-field-shared';

/**
 * 日付・時刻の入力欄（Android と既定）。押すと OS 標準のダイアログが開く。
 * iPhone は date-field.ios.tsx、Web は date-field.web.tsx が代わりに使われる。
 */
export function DateField({ mode, value, onChange, accessibilityLabel }: DateFieldProps) {
  const open = () =>
    DateTimePickerAndroid.open({
      value: toDate(mode, value),
      mode,
      is24Hour: true,
      onValueChange: (_event, date) => onChange(mode === 'date' ? toDateKey(date) : toTime(date)),
    });

  return <FieldButton label={displayValue(mode, value)} onPress={open} accessibilityLabel={accessibilityLabel} />;
}
