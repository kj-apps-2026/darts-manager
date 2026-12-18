import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Switch, TextInput, View } from 'react-native';

import { Chip } from '@/components/chip';
import { DateField } from '@/components/date-field';
import { ThemedText } from '@/components/themed-text';
import { KeyboardScrollView } from '@/components/keyboard-scroll-view';
import { ThemedView } from '@/components/themed-view';
import { WebLookupCard } from '@/components/web-lookup-card';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { Categories, StatusLabels } from '@/lib/categories';
import { isValidTime, parseLocal, shiftEnd, toDateKey, toLocalIso } from '@/lib/date';
import { newDeadline } from '@/lib/deadlines';
import { validateEvent } from '@/lib/events';
import type { CalendarEvent, Deadline, EventInput, EventStatus } from '@/lib/types';
import { type FoundItem, infoToMemoLine } from '@/lib/web-lookup';

const STATUSES: EventStatus[] = ['candidate', 'planned', 'done'];

/** 新しい予定の初期値。date は "YYYY-MM-DD"。終了は決めない（開始と同じ＝終了なし） */
export function defaultInput(date: string): EventInput {
  return {
    title: '',
    categoryId: 'tournament',
    status: 'planned',
    allDay: false,
    start: `${date}T10:00`,
    end: `${date}T10:00`,
  };
}

type FormState = {
  title: string;
  categoryId: EventInput['categoryId'];
  status: EventStatus;
  allDay: boolean;
  /** 終了時刻を入れるか。入れないときは終了＝開始として保存し、「19:00〜」と表示する */
  hasEnd: boolean;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  location: string;
  memo: string;
  deadlines: Deadline[];
};

function toForm(input: EventInput | CalendarEvent): FormState {
  const [startDate, startTime = '10:00'] = input.start.split('T');
  const [endDate, endTime = '11:00'] = input.end.split('T');
  return {
    title: input.title,
    categoryId: input.categoryId,
    status: input.status,
    allDay: input.allDay,
    hasEnd: input.start !== input.end,
    startDate,
    startTime,
    endDate,
    endTime,
    location: input.location ?? '',
    memo: input.memo ?? '',
    deadlines: input.deadlines ?? [],
  };
}

function fromForm(f: FormState): EventInput {
  const time = (t: string) => (f.allDay ? '00:00' : t.trim());
  const start = `${f.startDate.trim()}T${time(f.startTime)}`;
  return {
    title: f.title.trim(),
    categoryId: f.categoryId,
    status: f.status,
    allDay: f.allDay,
    start,
    end: f.hasEnd ? `${f.endDate.trim()}T${time(f.endTime)}` : f.allDay ? `${f.startDate.trim()}T00:00` : start,
    location: f.location.trim() || undefined,
    memo: f.memo.trim() || undefined,
    deadlines: f.deadlines.length ? f.deadlines.map((d) => ({ ...d, label: d.label.trim() || '締切' })) : undefined,
  };
}

export function EventForm({
  initial,
  submitLabel,
  onSubmit,
  onDelete,
  footer,
}: {
  initial: EventInput | CalendarEvent;
  submitLabel: string;
  onSubmit: (input: EventInput) => void;
  onDelete?: () => void;
  /** フォームのいちばん下に置くもの（予定の詳細画面の広告枠など） */
  footer?: ReactNode;
}) {
  const theme = useTheme();
  const [form, setForm] = useState(() => toForm(initial));
  const [errors, setErrors] = useState<string[]>([]);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  /** 開始を動かすと、終了も同じだけ動かして予定の長さを保つ */
  const moveStart = (startDate: string, startTime: string) =>
    setForm((f) => {
      const [endDate, endTime] = shiftEnd(
        `${f.startDate}T${f.startTime}`,
        `${startDate}T${startTime}`,
        `${f.endDate}T${f.endTime}`,
      ).split('T');
      return { ...f, startDate, startTime, endDate, endTime };
    });

  /** 「終了を入れる」をオンにしたら、まず開始の1時間後を入れておく（本人が選んだときだけ） */
  const toggleEnd = (on: boolean) =>
    setForm((f) => {
      if (!on) return { ...f, hasEnd: false };
      const s = parseLocal(`${f.startDate}T${f.allDay ? '00:00' : f.startTime}`);
      if (!s) return { ...f, hasEnd: true };
      const [endDate, endTime] = toLocalIso(
        f.allDay ? new Date(s.getFullYear(), s.getMonth(), s.getDate() + 1) : new Date(s.getTime() + 3600000),
      ).split('T');
      return { ...f, hasEnd: true, endDate, endTime };
    });

  const setDeadline = (id: string, patch: Partial<Deadline>) =>
    setForm((f) => ({ ...f, deadlines: f.deadlines.map((d) => (d.id === id ? { ...d, ...patch } : d)) }));
  const removeDeadline = (id: string) =>
    setForm((f) => ({ ...f, deadlines: f.deadlines.filter((d) => d.id !== id) }));
  const addDeadline = () =>
    setForm((f) => ({ ...f, deadlines: [...f.deadlines, newDeadline(toDateKey(new Date()))] }));

  /** Web で見つけた候補を入れる。締切は締切欄へ、情報はメモの末尾へ */
  const addFound = (item: FoundItem) =>
    setForm((f) =>
      item.kind === 'deadline' && item.date
        ? { ...f, deadlines: [...f.deadlines, newDeadline(item.date, item.label, item.time ?? undefined)] }
        : { ...f, memo: [f.memo.trim(), infoToMemoLine(item)].filter(Boolean).join('\n') },
    );

  const submit = () => {
    const input = fromForm(form);
    const problems = validateEvent(input);
    if (!form.allDay) {
      if (!isValidTime(form.startTime)) problems.push('開始の時刻が正しくありません');
      if (form.hasEnd && !isValidTime(form.endTime)) problems.push('終了の時刻が正しくありません');
    }
    if (form.deadlines.some((d) => !parseLocal(d.date))) problems.push('締切の日付が正しくありません');
    setErrors(problems);
    if (problems.length === 0) onSubmit(input);
  };

  const inputStyle = [styles.input, { color: theme.text, backgroundColor: theme.backgroundElement }];

  return (
    <ThemedView style={styles.container}>
      <KeyboardScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        // iPhone では見出し（ヘッダー）が透けて重なるので、その分だけ中身を下げる
        contentInsetAdjustmentBehavior="automatic">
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
          <View style={styles.date}>
            <DateField
              mode="date"
              value={form.startDate}
              onChange={(v) => moveStart(v, form.startTime)}
              accessibilityLabel="開始の日付"
            />
          </View>
          {!form.allDay && (
            <View style={styles.time}>
              <DateField
                mode="time"
                value={form.startTime}
                onChange={(v) => moveStart(form.startDate, v)}
                accessibilityLabel="開始の時刻"
              />
            </View>
          )}
        </View>

        <View style={styles.switchRow}>
          <ThemedText>終了{form.allDay ? '日' : '時刻'}を入れる</ThemedText>
          <Switch value={form.hasEnd} onValueChange={toggleEnd} />
        </View>
        {form.hasEnd && (
          <View style={styles.dateRow}>
            <View style={styles.date}>
              <DateField
                mode="date"
                value={form.endDate}
                onChange={(v) => set('endDate', v)}
                accessibilityLabel="終了の日付"
              />
            </View>
            {!form.allDay && (
              <View style={styles.time}>
                <DateField
                  mode="time"
                  value={form.endTime}
                  onChange={(v) => set('endTime', v)}
                  accessibilityLabel="終了の時刻"
                />
              </View>
            )}
          </View>
        )}

        <Label>場所</Label>
        <TextInput
          value={form.location}
          onChangeText={(v) => set('location', v)}
          placeholder="会場・店舗名など"
          placeholderTextColor={theme.textSecondary}
          style={inputStyle}
        />

        <WebLookupCard
          title={form.title}
          date={form.startDate || null}
          location={form.location.trim() || null}
          onAdd={addFound}
        />

        <Label>締切（申込・エントリー・支払いなど）</Label>
        {form.deadlines.map((d) => (
          <View key={d.id} style={[styles.deadline, { backgroundColor: theme.backgroundElement }]}>
            <View style={styles.deadlineHead}>
              <TextInput
                value={d.label}
                onChangeText={(v) => setDeadline(d.id, { label: v })}
                placeholder="申込締切"
                placeholderTextColor={theme.textSecondary}
                style={[styles.deadlineLabel, { color: theme.text }]}
                accessibilityLabel="締切の名前"
              />
              <Pressable onPress={() => removeDeadline(d.id)} accessibilityRole="button" hitSlop={8}>
                <ThemedText type="small" style={{ color: theme.sunday }}>
                  消す
                </ThemedText>
              </Pressable>
            </View>
            <View style={styles.dateRow}>
              <View style={styles.date}>
                <DateField
                  mode="date"
                  value={d.date}
                  onChange={(v) => setDeadline(d.id, { date: v })}
                  accessibilityLabel="締切の日付"
                />
              </View>
              <View style={styles.time}>
                {d.time ? (
                  <DateField
                    mode="time"
                    value={d.time}
                    onChange={(v) => setDeadline(d.id, { time: v })}
                    accessibilityLabel="締切の時刻"
                  />
                ) : (
                  <Pressable
                    onPress={() => setDeadline(d.id, { time: '18:00' })}
                    accessibilityRole="button"
                    style={styles.timeButton}>
                    <ThemedText type="small" style={{ color: theme.accent }}>
                      時刻を入れる
                    </ThemedText>
                  </Pressable>
                )}
              </View>
            </View>
            <View style={styles.switchRow}>
              <ThemedText type="small">済んだ（お知らせを止める）</ThemedText>
              <Switch
                value={!!d.doneAt}
                onValueChange={(v) => setDeadline(d.id, { doneAt: v ? new Date().toISOString() : undefined })}
              />
            </View>
          </View>
        ))}
        <Pressable onPress={addDeadline} accessibilityRole="button" style={({ pressed }) => [pressed && { opacity: 0.6 }]}>
          <ThemedText type="small" style={{ color: theme.accent }}>
            ＋ 締切を足す
          </ThemedText>
        </Pressable>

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

        {footer}
      </KeyboardScrollView>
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
  date: { flex: 3, minWidth: 0 },
  time: { flex: 2, minWidth: 0 },
  deadline: { borderRadius: Spacing.two, padding: Spacing.two, gap: Spacing.two },
  deadlineHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  deadlineLabel: { flex: 1, fontSize: 16, paddingVertical: Spacing.one },
  timeButton: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  memo: { minHeight: 96, textAlignVertical: 'top' },
  errors: { gap: Spacing.half },
  submit: { marginTop: Spacing.three, padding: Spacing.three, borderRadius: Spacing.three, alignItems: 'center' },
  delete: { padding: Spacing.three, alignItems: 'center' },
});
