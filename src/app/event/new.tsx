import { router, useLocalSearchParams } from 'expo-router';

import { defaultInput, EventForm } from '@/components/event-form';
import { parseLocal, toDateKey } from '@/lib/date';
import { useEventStore } from '@/lib/event-store';

export default function NewEventScreen() {
  const { date } = useLocalSearchParams<{ date?: string }>();
  const { addEvent } = useEventStore();
  const day = date && parseLocal(date) ? date : toDateKey(new Date());

  return (
    <EventForm
      initial={defaultInput(day)}
      submitLabel="追加する"
      onSubmit={(input) => {
        addEvent(input);
        router.back();
      }}
    />
  );
}
