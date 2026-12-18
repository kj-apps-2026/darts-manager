import * as WebBrowser from 'expo-web-browser';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, Share, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { type Assist, lineShareUrl } from '@/lib/check-in';
import { formatDayLabel, formatRange, parseLocal } from '@/lib/date';
import { requestAssist } from '@/lib/nl-client';
import type { CalendarEvent, EventInput } from '@/lib/types';

/**
 * マネージャーからの声かけ1件。
 * 開いたら（画面に出たら）ボタンを押さなくても Web で候補を調べ、出どころつきで見せる。
 * 予約や支払い、連絡の送信は、本人が最後に押す。
 */
export function CheckInCard({
  event,
  updateEvent,
}: {
  event: CalendarEvent;
  updateEvent: (id: string, input: Partial<EventInput>) => void;
}) {
  const theme = useTheme();
  const checkIn = event.checkIn!;
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  const run = async () => {
    if (!checkIn.question || !checkIn.searchQuery) return;
    setLoading(true);
    setError(null);
    try {
      const found = await requestAssist(event, checkIn.question, checkIn.searchQuery);
      const assist: Assist = { ...found, fetchedAt: new Date().toISOString() };
      updateEvent(event.id, { checkIn: { ...checkIn, assist } });
    } catch (e) {
      setError(e instanceof Error ? e.message : '調べられませんでした');
    } finally {
      setLoading(false);
    }
  };

  // まだ調べていなければ、自動で調べる（1回だけ。調べた結果は予定に残すので、無料枠を何度も使わない）
  useEffect(() => {
    if (started.current || checkIn.assist || !checkIn.searchQuery) return;
    started.current = true;
    run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const start = parseLocal(event.start);
  const assist = checkIn.assist;

  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
      <ThemedText type="small" themeColor="textSecondary">
        {start ? formatDayLabel(start) : ''} {formatRange(event.start, event.end, event.allDay)} ・ {event.title}
      </ThemedText>
      <ThemedText>{checkIn.question}</ThemedText>

      {loading && (
        <View style={styles.row}>
          <ActivityIndicator />
          <ThemedText type="small" themeColor="textSecondary">
            Web で調べています…（20秒ほど）
          </ThemedText>
        </View>
      )}
      {error && (
        <ThemedText type="small" style={{ color: theme.sunday }}>
          {error}
        </ThemedText>
      )}

      {assist && !loading && (
        <View style={styles.block}>
          <ThemedText type="smallBold">調べた候補</ThemedText>
          {assist.note && (
            <ThemedText type="small" themeColor="textSecondary">
              {assist.note}
            </ThemedText>
          )}
          {assist.options.map((o, i) => (
            <View key={i} style={[styles.option, { borderColor: theme.border }]}>
              <ThemedText type="smallBold">{o.label}</ThemedText>
              {!!o.detail && <ThemedText type="small">{o.detail}</ThemedText>}
              <Pressable onPress={() => WebBrowser.openBrowserAsync(o.url)} hitSlop={4} accessibilityRole="link">
                <ThemedText type="small" style={{ color: theme.accent }} numberOfLines={1}>
                  ページを開く（予約・詳細）：{o.sourceTitle}
                </ThemedText>
              </Pressable>
            </View>
          ))}
          {assist.options.length === 0 &&
            assist.sources.map((s) => (
              <Pressable key={s.url} onPress={() => WebBrowser.openBrowserAsync(s.url)} hitSlop={4}>
                <ThemedText type="small" style={{ color: theme.accent }} numberOfLines={1}>
                  読んだページ：{s.title}
                </ThemedText>
              </Pressable>
            ))}
          <ThemedText type="small" themeColor="textSecondary">
            予約や支払いは、ページを開いてご自身で行ってください。
          </ThemedText>
        </View>
      )}

      {checkIn.drafts.map((d, i) => (
        <View key={i} style={styles.block}>
          <ThemedText type="smallBold">{d.to ? `${d.to}さんへの文面案` : '連絡の文面案'}</ThemedText>
          <ThemedText selectable style={[styles.draft, { backgroundColor: theme.background }]}>
            {d.text}
          </ThemedText>
          <View style={styles.row}>
            <Pill label="LINEで送る" onPress={() => Linking.openURL(lineShareUrl(d.text))} />
            <Pill label="ほかの方法で送る" onPress={() => Share.share({ message: d.text })} />
          </View>
        </View>
      ))}

      <View style={[styles.row, styles.footer]}>
        <Pill
          label="決まった"
          filled
          onPress={() => updateEvent(event.id, { checkIn: { ...checkIn, answeredAt: new Date().toISOString() } })}
        />
        {checkIn.searchQuery && !loading && <Pill label="もう一度調べる" onPress={run} />}
        <Pill
          label="この声かけはいらない"
          onPress={() => updateEvent(event.id, { checkIn: { ...checkIn, dismissedAt: new Date().toISOString() } })}
        />
      </View>
    </View>
  );
}

function Pill({ label, onPress, filled }: { label: string; onPress: () => void; filled?: boolean }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.pill,
        { borderColor: theme.accent },
        filled && { backgroundColor: theme.accent },
        pressed && { opacity: 0.7 },
      ]}>
      <ThemedText type="small" style={{ color: filled ? theme.onAccent : theme.accent }}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Spacing.three, padding: Spacing.three, gap: Spacing.two },
  block: { gap: Spacing.one, marginTop: Spacing.one },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, alignItems: 'center' },
  footer: { marginTop: Spacing.one },
  option: { borderWidth: 1, borderRadius: Spacing.two, padding: Spacing.two, gap: Spacing.half },
  draft: { borderRadius: Spacing.two, padding: Spacing.two },
  pill: { borderWidth: 1, borderRadius: 999, paddingVertical: Spacing.one, paddingHorizontal: Spacing.three },
});
