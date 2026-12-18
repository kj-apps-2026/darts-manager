import { useCallback, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AdSlot } from '@/components/ad-slot';
import { AddButton } from '@/components/add-button';
import { EventRow } from '@/components/event-row';
import { MONTH_HEADER_HEIGHT, MonthBlock, WEEK_ROW_HEIGHT } from '@/components/month-calendar';
import { EmptyNote } from '@/components/screen';
import { TabSwipe } from '@/components/tab-swipe';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTabBarSpace } from '@/hooks/use-tab-bar-space';
import { useTheme } from '@/hooks/use-theme';
import { withFeedAds } from '@/lib/ads';
import { formatDayLabel, formatMonthLabel, toDateKey, weekdayLabels } from '@/lib/date';
import { useEventStore } from '@/lib/event-store';
import { eventsOnDay } from '@/lib/events';
import { buildMonthList, monthIndexAt, monthIndexOf } from '@/lib/month-list';

/** 今日の月から前後に何か月並べるか（10 年ずつ。画面に出る分だけ描くので重くならない） */
const MONTHS_AROUND = 120;
/** 下の「選んだ日の予定」欄の高さ（日付＋予定 1 件ほど。多いときは欄の中でスクロール） */
const DAY_PANEL_HEIGHT = 145;

const sameMonth = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();

/**
 * 予定表。iPhone のカレンダーのように、月が縦につながって指の動きどおりに流れる（月ごとに止まらない）。
 * 上の見出しは、いま見えている月に合わせて変わる。日をタップすると、下の欄にその日の予定が出る。
 */
export default function CalendarScreen() {
  const { events } = useEventStore();
  const theme = useTheme();
  const today = useMemo(() => new Date(), []);
  const [selected, setSelected] = useState(today);
  const layout = useMemo(
    () => buildMonthList(today, MONTHS_AROUND, MONTHS_AROUND, MONTH_HEADER_HEIGHT, WEEK_ROW_HEIGHT),
    [today],
  );
  const [visibleIndex, setVisibleIndex] = useState(layout.centerIndex);
  const list = useRef<FlatList<Date>>(null);
  // 下のタブ（iPhone では浮いている）に予定の欄が隠れないよう、タブの高さ分を空ける
  const tabSpace = useTabBarSpace();

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    // 見出しは「画面の上の方に来ている月」に合わせる
    const i = monthIndexAt(layout.offsets, e.nativeEvent.contentOffset.y + MONTH_HEADER_HEIGHT * 2);
    if (i !== visibleIndex) setVisibleIndex(i);
  };

  const goToday = () => {
    setSelected(today);
    list.current?.scrollToIndex({ index: layout.centerIndex, animated: true });
  };

  const onSelect = useCallback((day: Date) => setSelected(day), []);

  const getItemLayout = useCallback(
    (_: ArrayLike<Date> | null | undefined, index: number) => ({
      length: layout.heights[index],
      offset: layout.offsets[index],
      index,
    }),
    [layout],
  );

  const renderItem = useCallback(
    ({ item }: { item: Date }) => (
      <MonthBlock
        month={item}
        events={events}
        selected={sameMonth(item, selected) ? selected : null}
        today={sameMonth(item, today) ? today : null}
        onSelect={onSelect}
      />
    ),
    [events, selected, today, onSelect],
  );

  const selectedEvents = eventsOnDay(events, selected);
  const showingToday = visibleIndex === monthIndexOf(layout, today);

  return (
    <ThemedView style={styles.container}>
      <TabSwipe tab="calendar">
        <SafeAreaView style={styles.safe} edges={['top']}>
          <View style={styles.header}>
            <ThemedText style={styles.title}>{formatMonthLabel(layout.months[visibleIndex])}</ThemedText>
            <Pressable
              onPress={goToday}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.todayButton,
                { backgroundColor: showingToday ? theme.backgroundElement : theme.accent },
                pressed && { opacity: 0.7 },
              ]}>
              <ThemedText type="small" style={{ color: showingToday ? theme.text : theme.onAccent }}>
                今日
              </ThemedText>
            </Pressable>
          </View>

          <View style={[styles.weekdays, { borderBottomColor: theme.border }]}>
            {weekdayLabels().map((label, i) => (
              <ThemedText
                key={label}
                type="small"
                style={[
                  styles.weekday,
                  { color: i === 0 ? theme.sunday : i === 6 ? theme.saturday : theme.textSecondary },
                ]}>
                {label}
              </ThemedText>
            ))}
          </View>

          <FlatList
            ref={list}
            style={styles.flex}
            data={layout.months}
            keyExtractor={(m) => toDateKey(m)}
            renderItem={renderItem}
            extraData={renderItem}
            getItemLayout={getItemLayout}
            initialScrollIndex={layout.centerIndex}
            initialNumToRender={3}
            maxToRenderPerBatch={3}
            windowSize={7}
            onScroll={onScroll}
            scrollEventThrottle={16}
            showsVerticalScrollIndicator={false}
          />

          <View
            style={[
              styles.dayPanel,
              { borderTopColor: theme.border, height: DAY_PANEL_HEIGHT + tabSpace },
            ]}>
            <ThemedText type="smallBold" themeColor="textSecondary" style={styles.dayTitle}>
              {formatDayLabel(selected)}
            </ThemedText>
            {/* 予定はタブの裏まで使い、＋ボタンはその上に重ねる。最後の予定もタブの上までスクロールできるよう下を空ける */}
            <ScrollView contentContainerStyle={[styles.dayList, { paddingBottom: tabSpace + Spacing.two }]}>
              {selectedEvents.length === 0 ? (
                <EmptyNote>予定はありません。右下の＋から追加できます</EmptyNote>
              ) : (
                withFeedAds(selectedEvents).map((entry) =>
                  entry.kind === 'ad' ? (
                    <AdSlot key={`ad-${entry.position}`} slot="feed" seed={selected.getDate() + entry.position} />
                  ) : (
                    <EventRow key={entry.item.id} event={entry.item} />
                  ),
                )
              )}
            </ScrollView>
          </View>
          <AddButton date={toDateKey(selected)} />
        </SafeAreaView>
      </TabSwipe>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  flex: { flex: 1 },
  safe: { flex: 1, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingTop: Platform.OS === 'web' ? 88 : Spacing.two,
    paddingBottom: Spacing.one,
  },
  title: { fontSize: 28, lineHeight: 36, fontWeight: 700 },
  todayButton: { paddingVertical: Spacing.one, paddingHorizontal: Spacing.three, borderRadius: Spacing.three },
  weekdays: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth },
  weekday: { flex: 1, textAlign: 'center', fontSize: 12, paddingVertical: Spacing.one },
  dayPanel: { borderTopWidth: StyleSheet.hairlineWidth },
  dayTitle: { paddingHorizontal: Spacing.three, paddingTop: Spacing.two },
  dayList: { paddingHorizontal: Spacing.three, paddingTop: Spacing.one, gap: Spacing.two },
});
