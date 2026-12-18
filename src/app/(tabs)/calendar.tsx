import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AddButton } from '@/components/add-button';
import { EventRow } from '@/components/event-row';
import { MonthCalendar } from '@/components/month-calendar';
import { MonthSwipe } from '@/components/month-swipe';
import { EmptyNote, Screen, SectionTitle } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { addMonths, formatDayLabel, formatMonthLabel, toDateKey } from '@/lib/date';
import { useEventStore } from '@/lib/event-store';
import { eventsOnDay } from '@/lib/events';

export default function CalendarScreen() {
  const { events } = useEventStore();
  const theme = useTheme();
  const today = useMemo(() => new Date(), []);
  const [month, setMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [selected, setSelected] = useState(today);

  const selectDay = (day: Date) => {
    setSelected(day);
    if (day.getMonth() !== month.getMonth()) setMonth(new Date(day.getFullYear(), day.getMonth(), 1));
  };

  const moveMonth = (delta: number) => {
    const next = addMonths(month, delta);
    setMonth(next);
    setSelected(next);
  };

  const goToday = () => {
    setMonth(new Date(today.getFullYear(), today.getMonth(), 1));
    setSelected(today);
  };

  const selectedEvents = eventsOnDay(events, selected);

  return (
    <Screen title={formatMonthLabel(month)} overlay={<AddButton date={toDateKey(selected)} />}>
      <View style={styles.nav}>
        <NavButton label="‹ 前の月" onPress={() => moveMonth(-1)} />
        <NavButton label="今日" onPress={goToday} />
        <NavButton label="次の月 ›" onPress={() => moveMonth(1)} />
      </View>
      <View style={[styles.calendar, { borderColor: theme.border }]}>
        <MonthSwipe onChange={moveMonth}>
          <MonthCalendar
            month={month}
            events={events}
            selected={selected}
            today={today}
            onSelect={selectDay}
          />
        </MonthSwipe>
      </View>

      <SectionTitle>{formatDayLabel(selected)}</SectionTitle>
      {selectedEvents.length === 0 ? (
        <EmptyNote>予定はありません。右下の＋から追加できます</EmptyNote>
      ) : (
        selectedEvents.map((e) => <EventRow key={e.id} event={e} />)
      )}
    </Screen>
  );
}

function NavButton({ label, onPress }: { label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.navButton,
        { backgroundColor: theme.backgroundElement },
        pressed && { opacity: 0.7 },
      ]}>
      <ThemedText type="small">{label}</ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  nav: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.two },
  navButton: { paddingVertical: Spacing.two, paddingHorizontal: Spacing.three, borderRadius: Spacing.three },
  calendar: { borderWidth: StyleSheet.hairlineWidth, borderRadius: Spacing.three, overflow: 'hidden' },
});
