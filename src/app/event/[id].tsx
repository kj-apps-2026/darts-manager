import { router, Stack, useLocalSearchParams } from 'expo-router';
import { StyleSheet } from 'react-native';

import { AdSlot } from '@/components/ad-slot';
import { EventForm } from '@/components/event-form';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useEventStore } from '@/lib/event-store';

export default function EditEventScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { getEvent, updateEvent, deleteEvent } = useEventStore();
  const event = getEvent(id);

  if (!event) {
    return (
      <ThemedView style={styles.missing}>
        <ThemedText themeColor="textSecondary">この予定は見つかりません。削除された可能性があります。</ThemedText>
      </ThemedView>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: event.title || '予定' }} />
      <EventForm
        key={event.id}
        initial={event}
        submitLabel="保存する"
        onSubmit={(input) => {
          updateEvent(event.id, input);
          router.back();
        }}
        onDelete={() => {
          router.back();
          deleteEvent(event.id);
        }}
        footer={
          <ThemedView style={styles.ad}>
            {/* 予定の詳細の広告枠（将来は 1 社だけに売る独占枠）。入力の邪魔にならないよう、削除ボタンより下に置く */}
            <AdSlot slot="event-detail" seed={event.id.length} />
          </ThemedView>
        }
      />
    </>
  );
}

const styles = StyleSheet.create({
  missing: { flex: 1, padding: Spacing.four },
  ad: { marginTop: Spacing.four },
});
