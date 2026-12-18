import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput } from 'react-native';

import { defaultInput, EventForm } from '@/components/event-form';
import { EventPreview } from '@/components/event-preview';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useLiveParse } from '@/hooks/use-live-parse';
import { useTheme } from '@/hooks/use-theme';
import { parseLocal, toDateKey } from '@/lib/date';
import { useEventStore } from '@/lib/event-store';
import { validateEvent } from '@/lib/events';
import { MAX_TEXT_LENGTH } from '@/lib/nl-event';
import type { EventInput } from '@/lib/types';

/**
 * 予定の追加。手間を極限まで減らすため、まず文字の入力欄だけを出す。
 * 打つとその場で AI が読み取り、右上の「追加」1回で保存できる。
 * 直したいときだけ「詳しく編集」でいつものフォームを開く。
 */
export default function NewEventScreen() {
  const { date } = useLocalSearchParams<{ date?: string }>();
  const { addEvent } = useEventStore();
  const theme = useTheme();
  const day = date && parseLocal(date) ? date : toDateKey(new Date());
  const [text, setText] = useState('');
  const [formInitial, setFormInitial] = useState<EventInput | null>(null);
  const parse = useLiveParse(formInitial ? '' : text);

  const save = (input: EventInput) => {
    addEvent(input);
    router.back();
  };

  if (formInitial) {
    return (
      <>
        <Stack.Screen options={{ headerRight: () => null }} />
        <EventForm initial={formInitial} submitLabel="追加する" onSubmit={save} />
      </>
    );
  }

  const ready = parse.state === 'done' && validateEvent(parse.input).length === 0 ? parse.input : null;

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable
              onPress={() => ready && save(ready)}
              disabled={!ready}
              accessibilityRole="button"
              accessibilityLabel="追加"
              style={({ pressed }) => [
                styles.add,
                { backgroundColor: theme.accent },
                !ready && styles.disabled,
                pressed && { opacity: 0.8 },
              ]}>
              <ThemedText type="smallBold" style={{ color: theme.onAccent }}>
                追加
              </ThemedText>
            </Pressable>
          ),
        }}
      />
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        // iPhone では見出し（ヘッダー）が透けて重なるので、その分だけ中身を下げる
        contentInsetAdjustmentBehavior="automatic">
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="例：明日19時からエリサと横浜で食事"
          placeholderTextColor={theme.textSecondary}
          style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundElement }]}
          maxLength={MAX_TEXT_LENGTH}
          multiline
          autoFocus
          accessibilityLabel="予定を文で入力"
        />

        <EventPreview parse={parse} />

        <Pressable
          onPress={() => setFormInitial('input' in parse && parse.input ? parse.input : defaultInput(day))}
          accessibilityRole="button"
          style={({ pressed }) => [styles.more, pressed && { opacity: 0.6 }]}>
          <ThemedText type="small" style={{ color: theme.accent }}>
            {'input' in parse && parse.input ? '詳しく編集' : 'フォームで入力'}
          </ThemedText>
        </Pressable>
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: {
    padding: Spacing.three,
    gap: Spacing.three,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  input: {
    borderRadius: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    fontSize: 18,
    minHeight: 72,
    textAlignVertical: 'top',
  },
  more: { alignItems: 'center', padding: Spacing.two },
  add: { paddingHorizontal: Spacing.three, paddingVertical: Spacing.one + 2, borderRadius: 999 },
  disabled: { opacity: 0.35 },
});
