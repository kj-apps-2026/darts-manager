import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';

import { Chip } from '@/components/chip';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { Categories, StatusLabels } from '@/lib/categories';
import { isValidTime } from '@/lib/date';
import { validateEvent } from '@/lib/events';
import type { CalendarEvent, EventInput, EventStatus } from '@/lib/types';

const STATUSES: EventStatus[] = ['candidate', 'planned', 'done'];

/** 新しい予定の初期値。date は "YYYY-MM-DD" */
export function defaultInput(date: string): EventInput {
  return {
    title: '',
    categoryId: 'tournament',
    status: 'planned',
    allDay: false,
    start: `${date}T10:00`,
    end: `${date}T11:00`,
  };
}

type FormState = {
  title: string;
  categoryId: EventInput['categoryId'];
  status: EventStatus;
  allDay: boolean;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  location: string;
  memo: string;
};

function toForm(input: EventInput | CalendarEvent): FormState {
  const [startDate, startTime = '10:00'] = input.start.split('T');
  const [endDate, endTime = '11:00'] = input.end.split('T');
  return {
    title: input.title,
    categoryId: input.categoryId,
    status: input.status,
    allDay: input.allDay,
    startDate,
    startTime,
    endDate,
    endTime,
    location: input.location ?? '',
    memo: input.memo ?? '',
  };
}

function fromForm(f: FormState): EventInput {
  const time = (t: string) => (f.allDay ? '00:00' : t.trim());
  return {
    title: f.title.trim(),
    categoryId: f.categoryId,
    status: f.status,
    allDay: f.allDay,
    start: `${f.startDate.trim()}T${time(f.startTime)}`,
    end: `${f.endDate.trim()}T${time(f.endTime)}`,
    location: f.location.trim() || undefined,
    memo: f.memo.trim() || undefined,
  };
}

export function EventForm({
  initial,
  submitLabel,
  onSubmit,
  onDelete,
}: {
  initial: EventInput | CalendarEvent;
  submitLabel: string;
  onSubmit: (input: EventInput) => void;
  onDelete?: () => void;
}) {
  const theme = useTheme();
  const [form, setForm] = useState(() => toForm(initial));
  const [errors, setErrors] = useState<string[]>([]);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const submit = () => {
    const input = fromForm(form);
    const problems = validateEvent(input);
    if (!form.allDay) {
      if (!isValidTime(form.startTime)) problems.push('開始の時刻は 18:00 の形で入れてください');
      if (!isValidTime(form.endTime)) problems.push('終了の時刻は 18:00 の形で入れてください');
    }
    setErrors(problems);
    if (problems.length === 0) onSubmit(input);
  };

  const inputStyle = [styles.input, { color: theme.text, backgroundColor: theme.backgroundElement }];

  return (
    <ThemedView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <TextInput
          value={form.title}
          onChangeText={(v) => set('title', v)}
          placeholder="タイトル（例：静岡大会、店舗B 出演）"
          placeholderTextColor={theme.textSecondary}
          style={[inputStyle, styles.title]}
          autoFocus={!form.title}
        />

        <Label>種類</Label>
        <View style={styles.chips}>
          {Categories.map((c) => (
            <Chip
              key={c.id}
              label={c.label}
              color={c.color}
              selected={form.categoryId === c.id}
              onPress={() => set('categoryId', c.id)}
            />
          ))}
        </View>

        <Label>確かさ</Label>
        <View style={styles.chips}>
          {STATUSES.map((s) => (
            <Chip key={s} label={StatusLabels[s]} selected={form.status === s} onPress={() => set('status', s)} />
          ))}
        </View>

        <View style={styles.switchRow}>
          <ThemedText>終日</ThemedText>
          <Switch value={form.allDay} onValueChange={(v) => set('allDay', v)} />
        </View>

        <Label>開始</Label>
        <View style={styles.dateRow}>
          <TextInput
            value={form.startDate}
            onChangeText={(v) => set('startDate', v)}
            placeholder="2026-12-18"
            placeholderTextColor={theme.textSecondary}
            style={[inputStyle, styles.date]}
            inputMode="numeric"
          />
          {!form.allDay && (
            <TextInput
              value={form.startTime}
              onChangeText={(v) => set('startTime', v)}
              placeholder="10:00"
              placeholderTextColor={theme.textSecondary}
              style={[inputStyle, styles.time]}
              inputMode="numeric"
            />
          )}
        </View>

        <Label>終了</Label>
        <View style={styles.dateRow}>
          <TextInput
            value={form.endDate}
            onChangeText={(v) => set('endDate', v)}
            placeholder="2026-12-18"
            placeholderTextColor={theme.textSecondary}
            style={[inputStyle, styles.date]}
            inputMode="numeric"
          />
          {!form.allDay && (
            <TextInput
              value={form.endTime}
              onChangeText={(v) => set('endTime', v)}
              placeholder="11:00"
              placeholderTextColor={theme.textSecondary}
              style={[inputStyle, styles.time]}
              inputMode="numeric"
            />
          )}
        </View>

        <Label>場所</Label>
        <TextInput
          value={form.location}
          onChangeText={(v) => set('location', v)}
          placeholder="会場・店舗名など"
          placeholderTextColor={theme.textSecondary}
          style={inputStyle}
        />

        <Label>メモ</Label>
        <TextInput
          value={form.memo}
          onChangeText={(v) => set('memo', v)}
          placeholder="受付時間、持ち物、連絡先など"
          placeholderTextColor={theme.textSecondary}
          style={[inputStyle, styles.memo]}
          multiline
        />

        {errors.length > 0 && (
          <View style={styles.errors}>
            {errors.map((e) => (
              <ThemedText key={e} type="small" style={{ color: theme.sunday }}>
                {e}
              </ThemedText>
            ))}
          </View>
        )}

        <Pressable
          onPress={submit}
          style={({ pressed }) => [styles.submit, { backgroundColor: theme.accent }, pressed && { opacity: 0.8 }]}>
          <ThemedText type="smallBold" style={{ color: theme.onAccent }}>
            {submitLabel}
          </ThemedText>
        </Pressable>

        {onDelete && (
          <Pressable
            onPress={() => (confirmDelete ? onDelete() : setConfirmDelete(true))}
            style={({ pressed }) => [styles.delete, pressed && { opacity: 0.7 }]}>
            <ThemedText type="small" style={{ color: theme.sunday }}>
              {confirmDelete ? 'もう一度押すと削除します' : 'この予定を削除'}
            </ThemedText>
          </Pressable>
        )}
      </ScrollView>
    </ThemedView>
  );
}

function Label({ children }: { children: string }) {
  return (
    <ThemedText type="smallBold" themeColor="textSecondary" style={styles.label}>
      {children}
    </ThemedText>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: {
    padding: Spacing.three,
    gap: Spacing.two,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingBottom: Spacing.six,
  },
  input: { borderRadius: Spacing.two, paddingHorizontal: Spacing.three, paddingVertical: Spacing.two, fontSize: 16 },
  title: { fontSize: 20, fontWeight: 600, paddingVertical: Spacing.three },
  label: { marginTop: Spacing.two },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Spacing.two,
  },
  dateRow: { flexDirection: 'row', gap: Spacing.two },
  date: { flex: 2, minWidth: 0 },
  time: { flex: 1, minWidth: 0 },
  memo: { minHeight: 96, textAlignVertical: 'top' },
  errors: { gap: Spacing.half },
  submit: { marginTop: Spacing.three, padding: Spacing.three, borderRadius: Spacing.three, alignItems: 'center' },
  delete: { padding: Spacing.three, alignItems: 'center' },
});
