import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput } from 'react-native';

import { defaultInput, EventForm } from '@/components/event-form';
import { EventPreview } from '@/components/event-preview';
import { WebLookupCard } from '@/components/web-lookup-card';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useLiveParse } from '@/hooks/use-live-parse';
import { useTheme } from '@/hooks/use-theme';
import { parseLocal, toDateKey } from '@/lib/date';
import { useEventStore } from '@/lib/event-store';
import { validateEvent } from '@/lib/events';
import { MAX_TEXT_LENGTH } from '@/lib/nl-event';
import { newDeadline } from '@/lib/deadlines';
import type { Deadline, EventInput } from '@/lib/types';
import { type FoundItem, infoToMemoLine } from '@/lib/web-lookup';

/** Web で見つけて「入れる」を押した候補。読み取った予定に足して保存する */
type Extras = { title: string; deadlines: Deadline[]; memo: string[] };

function withExtras(input: EventInput, extras: Extras | null): EventInput {
  if (!extras || extras.title !== input.title) return input;
  const deadlines = [...(input.deadlines ?? []), ...extras.deadlines];
  const memo = [input.memo?.trim(), ...extras.memo].filter(Boolean).join('\n');
  return { ...input, deadlines: deadlines.length ? deadlines : undefined, memo: memo || undefined };
}

/**
 * 予定の追加。手間を極限まで減らすため、まず文字の入力欄だけを出す。
 * 打つとその場で AI が読み取り、右上の「追加」1回で保存できる。
 * 直したいときだけ「詳しく編集」でいつものフォームを開く。
 */
export default function NewEventScreen() {
  // text はマネージャー画面の「予定に入れる」から来たときの、予定の文
  const { date, text: initialText } = useLocalSearchParams<{ date?: string; text?: string }>();
  const { addEvent } = useEventStore();
  const theme = useTheme();
  const day = date && parseLocal(date) ? date : toDateKey(new Date());
  const [text, setText] = useState(typeof initialText === 'string' ? initialText.slice(0, MAX_TEXT_LENGTH) : '');
  const [formInitial, setFormInitial] = useState<EventInput | null>(null);
  const parse = useLiveParse(formInitial ? '' : text);
  const [extras, setExtras] = useState<Extras | null>(null);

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

  const parsed = parse.state === 'done' ? withExtras(parse.input, extras) : null;
  const ready = parsed && validateEvent(parsed).length === 0 ? parsed : null;

  const addFound = (item: FoundItem) => {
    if (!parsed) return;
    setExtras((prev) => {
      const base: Extras = prev?.title === parsed.title ? prev : { title: parsed.title, deadlines: [], memo: [] };
      return item.kind === 'deadline' && item.date
        ? { ...base, deadlines: [...base.deadlines, newDeadline(item.date, item.label, item.time ?? undefined)] }
        : { ...base, memo: [...base.memo, infoToMemoLine(item)] };
    });
  };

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
        // キーボードが出たら、その分だけ下を空けて、入力中の欄をキーボードの上まで自動で上げる（iPhone）
        automaticallyAdjustKeyboardInsets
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

        <EventPreview parse={parse.state === 'done' && parsed ? { ...parse, input: parsed } : parse} />

        {parsed && (
          <WebLookupCard
            // 予定の名前が変わったら、前の調べた結果は消す
            key={parsed.title}
            title={parsed.title}
            date={parsed.start.slice(0, 10)}
            location={parsed.location ?? null}
            onAdd={addFound}
          />
        )}

        <Pressable
          onPress={() => setFormInitial(parsed ?? defaultInput(day))}
          accessibilityRole="button"
          style={({ pressed }) => [styles.more, pressed && { opacity: 0.6 }]}>
          <ThemedText type="small" style={{ color: theme.accent }}>
            {parse.state === 'done' ? '詳しく編集' : 'フォームで入力'}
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
