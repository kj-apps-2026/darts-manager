import { Pressable, StyleSheet, View } from 'react-native';

import { EventRow } from '@/components/event-row';
import { EmptyNote, Screen, SectionTitle } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatDayLabel, parseLocal } from '@/lib/date';
import { useEventStore } from '@/lib/event-store';
import { useReviewItems } from '@/lib/review';
import type { CalendarEvent } from '@/lib/types';

export default function ReviewScreen() {
  const { events, updateEvent } = useEventStore();
  const { candidates, toConfirm } = useReviewItems(events);

  const dayOf = (e: CalendarEvent) => {
    const d = parseLocal(e.start);
    return d ? formatDayLabel(d) : '';
  };

  return (
    <Screen title="確認" subtitle="決まっていない予定と、終わった予定">
      <SectionTitle>終わった予定（{toConfirm.length}）</SectionTitle>
      {toConfirm.length === 0 ? (
        <EmptyNote>確認する予定はありません</EmptyNote>
      ) : (
        <>
          <ActionButton
            label="すべて確認済みにする"
            onPress={() => toConfirm.forEach((e) => updateEvent(e.id, { status: 'done' }))}
          />
          {toConfirm.map((e) => (
            <View key={e.id} style={styles.item}>
              <EventRow event={e} showDate={dayOf(e)} />
              <ActionButton label="この通りだった" onPress={() => updateEvent(e.id, { status: 'done' })} />
            </View>
          ))}
        </>
      )}

      <SectionTitle>候補（{candidates.length}）</SectionTitle>
      {candidates.length === 0 ? (
        <EmptyNote>候補の予定はありません</EmptyNote>
      ) : (
        candidates.map((e) => (
          <View key={e.id} style={styles.item}>
            <EventRow event={e} showDate={dayOf(e)} />
            <ActionButton label="決まった" onPress={() => updateEvent(e.id, { status: 'planned' })} />
          </View>
        ))
      )}
    </Screen>
  );
}

function ActionButton({ label, onPress }: { label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.action,
        { borderColor: theme.accent },
        pressed && { opacity: 0.7 },
      ]}>
      <ThemedText type="small" style={{ color: theme.accent }}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  item: { gap: Spacing.one, marginBottom: Spacing.two },
  action: {
    alignSelf: 'flex-end',
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.three,
  },
});
