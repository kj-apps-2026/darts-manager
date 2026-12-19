import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { AdSlot } from '@/components/ad-slot';
import { AddButton } from '@/components/add-button';
import { EventRow } from '@/components/event-row';
import { EmptyNote, Screen, SectionTitle } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { addDays, formatDayLabel, toDateKey } from '@/lib/date';
import { useEventStore } from '@/lib/event-store';
import { eventsOnDay } from '@/lib/events';
import { useReviewItems } from '@/lib/review';

const UPCOMING_DAYS = 7;

export default function TodayScreen() {
  const { events } = useEventStore();
  const review = useReviewItems(events);
  const today = useMemo(() => new Date(), []);

  const todayEvents = eventsOnDay(events, today);
  const upcoming = Array.from({ length: UPCOMING_DAYS }, (_, i) => addDays(today, i + 1))
    .map((day) => ({ day, events: eventsOnDay(events, day) }))
    .filter((d) => d.events.length > 0);

  return (
    <Screen
      tab="index"
      title="今日"
      subtitle={formatDayLabel(today)}
      overlay={<AddButton date={toDateKey(today)} />}
      action={
        <Pressable
          onPress={() => router.push('/account')}
          accessibilityRole="button"
          accessibilityLabel="アカウントと設定"
          hitSlop={8}>
          <ThemedText type="small" themeColor="textSecondary" style={styles.settings}>
            設定
          </ThemedText>
        </Pressable>
      }>
      {review.total > 0 && (
        <Pressable onPress={() => router.navigate('/review')}>
            <ThemedView type="backgroundSelected" style={styles.notice}>
              <ThemedText type="smallBold">確認待ちが{review.total}件あります</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                候補{review.candidates.length}件・終わった予定{review.toConfirm.length}件
              </ThemedText>
            </ThemedView>
        </Pressable>
      )}

      <SectionTitle>今日の予定</SectionTitle>
      {todayEvents.length === 0 ? (
        <EmptyNote>今日の予定はありません</EmptyNote>
      ) : (
        todayEvents.map((e) => <EventRow key={e.id} event={e} />)
      )}

      <SectionTitle>これからの{UPCOMING_DAYS}日間</SectionTitle>
      {upcoming.length === 0 ? (
        <EmptyNote>予定はありません</EmptyNote>
      ) : (
        upcoming.map(({ day, events: dayEvents }) => (
          <ThemedView key={toDateKey(day)} style={styles.day}>
            <ThemedText type="small" themeColor="textSecondary">
              {formatDayLabel(day)}
            </ThemedText>
            {dayEvents.map((e) => (
              <EventRow key={e.id} event={e} />
            ))}
          </ThemedView>
        ))
      )}

      {/* 広告枠（TimeTree の日付画面と同じく、いちばん下）。告知は日ごとに入れ替わる */}
      <AdSlot slot="today-bottom" seed={today.getDate()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  notice: { padding: Spacing.three, borderRadius: Spacing.three, gap: Spacing.half },
  day: { gap: Spacing.two, marginBottom: Spacing.two },
  settings: { paddingBottom: Spacing.one },
});
