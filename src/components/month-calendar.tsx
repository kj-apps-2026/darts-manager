import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { getCategory } from '@/lib/categories';
import { isSameDay, monthGrid, weekdayLabels } from '@/lib/date';
import { eventsOnDay } from '@/lib/events';
import type { CalendarEvent } from '@/lib/types';

const MAX_LABELS = 3;

/**
 * 月の予定表。各日に予定のタイトルを色つきで最大 3 件まで出し、
 * それ以上は「+n」と示す（共有カレンダーアプリでよく見る形）。
 */
export function MonthCalendar({
  month,
  events,
  selected,
  today,
  onSelect,
}: {
  month: Date;
  events: CalendarEvent[];
  selected: Date;
  today: Date;
  onSelect: (day: Date) => void;
}) {
  const theme = useTheme();
  const days = monthGrid(month);
  const weeks = Array.from({ length: days.length / 7 }, (_, i) => days.slice(i * 7, i * 7 + 7));

  const dayColor = (index: number) =>
    index === 0 ? theme.sunday : index === 6 ? theme.saturday : theme.text;

  return (
    <View>
      <View style={styles.week}>
        {weekdayLabels().map((label, i) => (
          <ThemedText key={label} type="small" style={[styles.weekday, { color: dayColor(i) }]}>
            {label}
          </ThemedText>
        ))}
      </View>
      {weeks.map((week) => (
        <View key={week[0].toISOString()} style={[styles.week, { borderTopColor: theme.border }, styles.weekBorder]}>
          {week.map((day, i) => {
            const inMonth = day.getMonth() === month.getMonth();
            const isSelected = isSameDay(day, selected);
            const isToday = isSameDay(day, today);
            const dayEvents = eventsOnDay(events, day);
            return (
              <Pressable
                key={day.toISOString()}
                onPress={() => onSelect(day)}
                accessibilityLabel={`${day.getMonth() + 1}月${day.getDate()}日 予定${dayEvents.length}件`}
                style={[styles.cell, isSelected && { backgroundColor: theme.backgroundSelected }]}>
                <View style={[styles.dayNumber, isToday && { backgroundColor: theme.accent }]}>
                  <ThemedText
                    type="small"
                    style={{
                      color: isToday ? theme.onAccent : dayColor(i),
                      opacity: inMonth ? 1 : 0.35,
                      fontWeight: isToday ? 700 : 500,
                    }}>
                    {day.getDate()}
                  </ThemedText>
                </View>
                {dayEvents.slice(0, MAX_LABELS).map((e) => {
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
                {dayEvents.length > MAX_LABELS && (
                  <ThemedText themeColor="textSecondary" style={styles.more}>
                    +{dayEvents.length - MAX_LABELS}
                  </ThemedText>
                )}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  week: { flexDirection: 'row' },
  weekBorder: { borderTopWidth: StyleSheet.hairlineWidth },
  weekday: { flex: 1, textAlign: 'center', fontSize: 12, paddingVertical: Spacing.one },
  cell: { flex: 1, minHeight: 84, padding: 2, gap: 2 },
  dayNumber: {
    alignSelf: 'center',
    minWidth: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { borderRadius: 3, paddingHorizontal: 2 },
  labelText: { fontSize: 10, lineHeight: 14, fontWeight: 600 },
  more: { fontSize: 10, lineHeight: 12, textAlign: 'center' },
});
