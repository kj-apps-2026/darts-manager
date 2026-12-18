import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { getCategory } from '@/lib/categories';
import { formatMonthLabel, isSameDay } from '@/lib/date';
import { eventsOnDay } from '@/lib/events';
import { monthWeeks } from '@/lib/month-list';
import type { CalendarEvent } from '@/lib/types';

/** 月名の行と、1 週の行の高さ（縦に流れる予定表で、位置の計算に使うので固定） */
export const MONTH_HEADER_HEIGHT = 36;
export const WEEK_ROW_HEIGHT = 76;
const MAX_LABELS = 3;

/**
 * 縦に流れる予定表の 1 か月分。月名の下に、その月の日だけを週ごとに並べる（iPhone のカレンダーと同じ形）。
 * 各日に予定のタイトルを色つきで出し、入りきらない分は「+n」と示す。
 * selected / today はこの月の日のときだけ渡す（ほかの月を描き直さずに済むように）。
 */
export const MonthBlock = memo(function MonthBlock({
  month,
  events,
  selected,
  today,
  onSelect,
}: {
  month: Date;
  events: CalendarEvent[];
  selected: Date | null;
  today: Date | null;
  onSelect: (day: Date) => void;
}) {
  const theme = useTheme();
  const weeks = monthWeeks(month);
  const isThisMonth = today !== null;

  const dayColor = (index: number) =>
    index === 0 ? theme.sunday : index === 6 ? theme.saturday : theme.text;

  return (
    <View>
      <View style={styles.header}>
        <ThemedText style={[styles.monthLabel, { color: isThisMonth ? theme.accent : theme.text }]}>
          {formatMonthLabel(month)}
        </ThemedText>
      </View>
      {weeks.map((week, w) => (
        <View key={w} style={[styles.week, { borderTopColor: theme.border }]}>
          {week.map((day, i) => {
            if (!day) return <View key={i} style={styles.cell} />;
            const isSelected = selected !== null && isSameDay(day, selected);
            const isToday = today !== null && isSameDay(day, today);
            const dayEvents = eventsOnDay(events, day);
            // 入りきらないときは最後の 1 行を「+n」にする
            const shown = dayEvents.length > MAX_LABELS ? MAX_LABELS - 1 : MAX_LABELS;
            return (
              <Pressable
                key={i}
                onPress={() => onSelect(day)}
                accessibilityLabel={`${day.getMonth() + 1}月${day.getDate()}日 予定${dayEvents.length}件`}
                style={[styles.cell, isSelected && { backgroundColor: theme.backgroundSelected }]}>
                <View style={[styles.dayNumber, isToday && { backgroundColor: theme.accent }]}>
                  <ThemedText
                    type="small"
                    style={[
                      styles.dayText,
                      { color: isToday ? theme.onAccent : dayColor(i), fontWeight: isToday ? 700 : 500 },
                    ]}>
                    {day.getDate()}
                  </ThemedText>
                </View>
                {dayEvents.slice(0, shown).map((e) => {
                  const color = getCategory(e.categoryId).color;
                  const candidate = e.status === 'candidate';
                  return (
                    <View
                      key={e.id}
                      style={[
                        styles.label,
                        candidate
                          ? { borderColor: color, borderWidth: 1, borderStyle: 'dashed' }
                          : { backgroundColor: color },
                      ]}>
                      <ThemedText
                        numberOfLines={1}
                        style={[styles.labelText, { color: candidate ? color : '#FFFFFF' }]}>
                        {e.title}
                      </ThemedText>
                    </View>
                  );
                })}
                {dayEvents.length > shown && (
                  <ThemedText themeColor="textSecondary" style={styles.more}>
                    +{dayEvents.length - shown}
                  </ThemedText>
                )}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  header: { height: MONTH_HEADER_HEIGHT, justifyContent: 'flex-end', paddingHorizontal: Spacing.two, paddingBottom: 4 },
  monthLabel: { fontSize: 17, lineHeight: 22, fontWeight: 700 },
  week: { flexDirection: 'row', height: WEEK_ROW_HEIGHT, borderTopWidth: StyleSheet.hairlineWidth },
  cell: { flex: 1, padding: 2, gap: 2, overflow: 'hidden' },
  dayNumber: {
    alignSelf: 'center',
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayText: { fontSize: 13, lineHeight: 16 },
  label: { borderRadius: 3, paddingHorizontal: 2 },
  labelText: { fontSize: 10, lineHeight: 13, fontWeight: 600 },
  more: { fontSize: 10, lineHeight: 13, textAlign: 'center' },
});
