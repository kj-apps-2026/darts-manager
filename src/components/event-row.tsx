import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { getCategory, StatusLabels } from '@/lib/categories';
import { formatRange } from '@/lib/date';
import type { CalendarEvent } from '@/lib/types';

export function EventRow({ event, showDate }: { event: CalendarEvent; showDate?: string }) {
  const theme = useTheme();
  const category = getCategory(event.categoryId);
  const isCandidate = event.status === 'candidate';

  return (
    <Pressable
      onPress={() => router.push({ pathname: '/event/[id]', params: { id: event.id } })}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: theme.backgroundElement },
        pressed && styles.pressed,
      ]}>
        <View
          style={[
            styles.bar,
            isCandidate
              ? { borderColor: category.color, borderWidth: 2, borderStyle: 'dashed' }
              : { backgroundColor: category.color },
          ]}
        />
        <View style={styles.body}>
          <ThemedText type="smallBold" numberOfLines={1}>
            {event.title}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {showDate ? `${showDate} ` : ''}
            {formatRange(event.start, event.end, event.allDay)}
            {event.location ? `・${event.location}` : ''}
          </ThemedText>
        </View>
        <View style={styles.tags}>
          <ThemedText type="small" style={[styles.tag, { color: category.color }]}>
            {category.label}
          </ThemedText>
          {event.status !== 'planned' && (
            <ThemedText type="small" themeColor="textSecondary" style={styles.tag}>
              {StatusLabels[event.status]}
            </ThemedText>
          )}
        </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: Spacing.three,
  },
  pressed: { opacity: 0.7 },
  bar: { width: 6, alignSelf: 'stretch', borderRadius: 3 },
  body: { flex: 1, gap: Spacing.half },
  tags: { alignItems: 'flex-end', gap: Spacing.half },
  tag: { fontSize: 12, lineHeight: 16 },
});
