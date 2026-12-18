import { Pressable, StyleSheet, View } from 'react-native';

import { AdSlot } from '@/components/ad-slot';
import { EventRow } from '@/components/event-row';
import { EmptyNote, Screen, SectionTitle } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatDayLabel, parseLocal } from '@/lib/date';
import { formatDaysLeft, formatDeadlineDate, setDeadlineDone } from '@/lib/deadlines';
import { useEventStore } from '@/lib/event-store';
import { useOpenDeadlines, useReviewItems } from '@/lib/review';
import type { CalendarEvent } from '@/lib/types';

export default function ReviewScreen() {
  const { events, updateEvent } = useEventStore();
  const { candidates, toConfirm } = useReviewItems(events);
  const deadlines = useOpenDeadlines(events);
  const theme = useTheme();

  const dayOf = (e: CalendarEvent) => {
    const d = parseLocal(e.start);
    return d ? formatDayLabel(d) : '';
  };

  return (
    <Screen tab="review" title="確認" subtitle="もうすぐの締切、決まっていない予定、終わった予定">
      <SectionTitle>もうすぐの締切（{deadlines.length}）</SectionTitle>
      {deadlines.length === 0 ? (
        <EmptyNote>2週間以内の締切はありません</EmptyNote>
      ) : (
        deadlines.map(({ event, deadline, days }) => (
          <View key={`${event.id}/${deadline.id}`} style={styles.item}>
            <ThemedText type="smallBold" style={{ color: days <= 1 ? theme.sunday : theme.text }}>
              {deadline.label} {formatDeadlineDate(deadline)}・{formatDaysLeft(days)}
            </ThemedText>
            <EventRow event={event} showDate={dayOf(event)} />
            <ActionButton
              label="済んだ"
              onPress={() =>
                updateEvent(event.id, {
                  deadlines: setDeadlineDone(event.deadlines ?? [], deadline.id, true, new Date()),
                })
              }
            />
          </View>
        ))
      )}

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

      {/* 広告枠（今日の画面と同じく、いちばん下）。今日の画面とは別の告知が出る */}
      <AdSlot slot="review-bottom" seed={new Date().getDate() + 1} />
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
