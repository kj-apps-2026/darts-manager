import { router, Stack, useLocalSearchParams } from 'expo-router';
import { StyleSheet } from 'react-native';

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
      />
    </>
  );
}

const styles = StyleSheet.create({
  missing: { flex: 1, padding: Spacing.four },
});
