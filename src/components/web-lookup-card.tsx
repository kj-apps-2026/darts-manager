import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatDeadlineDate } from '@/lib/deadlines';
import { requestLookup } from '@/lib/nl-client';
import type { FoundItem, WebLookup } from '@/lib/web-lookup';

type State =
  | { state: 'idle' }
  | { state: 'loading' }
  | { state: 'done'; result: WebLookup }
  | { state: 'error'; message: string };

/**
 * 「Webで締切や情報を調べる」ボタンと、見つけた候補。
 * 候補は押したものだけ予定に入れる（勝手には入れない）。
 * 検索の無料枠を使うので、自動ではなくボタンを押したときだけ調べる。
 */
export function WebLookupCard({
  title,
  date,
  location,
  onAdd,
}: {
  title: string;
  /** "YYYY-MM-DD" */
  date: string | null;
  location: string | null;
  onAdd: (item: FoundItem) => void;
}) {
  const theme = useTheme();
  const [lookup, setLookup] = useState<State>({ state: 'idle' });
  const [added, setAdded] = useState<Set<number>>(new Set());

  const run = async () => {
    setLookup({ state: 'loading' });
    setAdded(new Set());
    try {
      setLookup({ state: 'done', result: await requestLookup({ title: title.trim(), date, location }) });
    } catch (e) {
      setLookup({ state: 'error', message: e instanceof Error ? e.message : '調べられませんでした' });
    }
  };

  const add = (i: number, item: FoundItem) => {
    onAdd(item);
    setAdded((s) => new Set(s).add(i));
  };

  if (!title.trim()) return null;

  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
      {lookup.state === 'loading' ? (
        <View style={styles.row}>
          <ActivityIndicator />
          <ThemedText type="small" themeColor="textSecondary">
            Web で調べています…（20秒ほど）
          </ThemedText>
        </View>
      ) : (
        <Pressable onPress={run} accessibilityRole="button" style={({ pressed }) => [pressed && { opacity: 0.6 }]}>
          <ThemedText type="smallBold" style={{ color: theme.accent }}>
            {lookup.state === 'idle' ? '🔍 Webで締切や情報を調べる' : '🔍 もう一度調べる'}
          </ThemedText>
        </Pressable>
      )}

      {lookup.state === 'error' && (
        <ThemedText type="small" style={{ color: theme.sunday }}>
          {lookup.message}
        </ThemedText>
      )}

      {lookup.state === 'done' && (
        <>
          {lookup.result.note && (
            <ThemedText type="small" themeColor="textSecondary">
              {lookup.result.note}
            </ThemedText>
          )}
          {lookup.result.items.length > 0 && (
            <ThemedText type="small" themeColor="textSecondary">
              見つけた候補です。合っているものだけ「入れる」を押してください。
            </ThemedText>
          )}
          {lookup.result.items.map((item, i) => (
            <View key={i} style={styles.item}>
              <View style={styles.itemBody}>
                <ThemedText type="smallBold">
                  {item.kind === 'deadline' ? '⏰ ' : 'ℹ️ '}
                  {item.label}{' '}
                  {item.kind === 'deadline' && item.date
                    ? formatDeadlineDate({ date: item.date, time: item.time ?? undefined })
                    : item.text}
                </ThemedText>
                <Pressable onPress={() => WebBrowser.openBrowserAsync(item.sourceUrl)} hitSlop={4}>
                  <ThemedText type="small" style={{ color: theme.accent }} numberOfLines={1}>
                    出どころ：{item.sourceTitle}
                  </ThemedText>
                </Pressable>
              </View>
              <Pressable
                onPress={() => add(i, item)}
                disabled={added.has(i)}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.add,
                  { borderColor: theme.accent },
                  added.has(i) && { opacity: 0.4 },
                  pressed && { opacity: 0.7 },
                ]}>
                <ThemedText type="small" style={{ color: theme.accent }}>
                  {added.has(i) ? '入れた' : '入れる'}
                </ThemedText>
              </Pressable>
            </View>
          ))}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Spacing.three, padding: Spacing.three, gap: Spacing.two },
  row: { flexDirection: 'row', gap: Spacing.two, alignItems: 'center' },
  item: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  itemBody: { flex: 1, gap: Spacing.half },
  add: { borderWidth: 1, borderRadius: 999, paddingVertical: Spacing.one, paddingHorizontal: Spacing.three },
});
