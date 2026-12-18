import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { LiveParse } from '@/hooks/use-live-parse';
import { getCategory } from '@/lib/categories';
import { formatDayLabel, formatRange, parseLocal } from '@/lib/date';
import { formatDeadlineDate } from '@/lib/deadlines';

/** 文字入力の読み取り結果を、その場で見せるカード */
export function EventPreview({ parse }: { parse: LiveParse }) {
  const theme = useTheme();

  if (parse.state === 'empty') {
    return (
      <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
        <ThemedText type="small" themeColor="textSecondary">
          いつ・何を・どこで、をそのまま書いてください。{'\n'}例：明日19時からエリサと横浜で食事
        </ThemedText>
      </View>
    );
  }

  const input = parse.state === 'done' ? parse.input : null;
  const loading = parse.state === 'loading';
  const start = input ? parseLocal(input.start) : null;
  const category = input ? getCategory(input.categoryId) : null;

  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
      {input && start && category ? (
        <View style={[styles.row, loading && styles.stale]}>
          <View style={[styles.bar, { backgroundColor: category.color }]} />
          <View style={styles.body}>
            <ThemedText type="smallBold" numberOfLines={2}>
              {input.title || '（タイトルなし）'}
            </ThemedText>
            <ThemedText type="small">
              {formatDayLabel(start)} {formatRange(input.start, input.end, input.allDay)}
            </ThemedText>
            {input.location ? (
              <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                {input.location}
              </ThemedText>
            ) : null}
            {input.deadlines?.map((d) => (
              <ThemedText key={d.id} type="small" style={{ color: theme.sunday }}>
                {d.label} {formatDeadlineDate(d)}（お知らせします）
              </ThemedText>
            ))}
            <ThemedText type="small" style={{ color: category.color }}>
              {category.label}
            </ThemedText>
          </View>
          {loading && <ActivityIndicator />}
        </View>
      ) : (
        loading && (
          <View style={styles.loadingRow}>
            <ActivityIndicator />
            <ThemedText type="small" themeColor="textSecondary">
              読み取っています…
            </ThemedText>
          </View>
        )
      )}
      {parse.state === 'done' &&
        parse.warnings.map((w) => (
          <ThemedText key={w} type="small" style={{ color: theme.sunday }}>
            {w}
          </ThemedText>
        ))}
      {parse.state === 'error' && (
        <ThemedText type="small" style={{ color: theme.sunday }}>
          {parse.message}
        </ThemedText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Spacing.three, padding: Spacing.three, gap: Spacing.two },
  row: { flexDirection: 'row', gap: Spacing.three, alignItems: 'center' },
  stale: { opacity: 0.5 },
  bar: { width: 4, alignSelf: 'stretch', borderRadius: 2 },
  body: { flex: 1, gap: Spacing.half },
  loadingRow: { flexDirection: 'row', gap: Spacing.two, alignItems: 'center' },
});
