import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { defaultInput, EventForm } from '@/components/event-form';
import { TextEntry } from '@/components/text-entry';
import { parseLocal, toDateKey } from '@/lib/date';
import { useEventStore } from '@/lib/event-store';
import type { EventInput } from '@/lib/types';

export default function NewEventScreen() {
  const { date } = useLocalSearchParams<{ date?: string }>();
  const { addEvent } = useEventStore();
  const day = date && parseLocal(date) ? date : toDateKey(new Date());
  // 文字入力で読み取った内容。version が変わるたびにフォームの中身を入れ替える
  const [parsed, setParsed] = useState<{ input: EventInput; version: number } | null>(null);

  return (
    <EventForm
      resetKey={parsed?.version ?? 0}
      initial={parsed?.input ?? defaultInput(day)}
      submitLabel="追加する"
      header={<TextEntry onParsed={(input) => setParsed((p) => ({ input, version: (p?.version ?? 0) + 1 }))} />}
      onSubmit={(input) => {
        addEvent(input);
        router.back();
      }}
    />
  );
}
