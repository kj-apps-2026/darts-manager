import { Stack, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet } from 'react-native';

import { LegalText } from '@/components/legal-text';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { legalDoc } from '@/lib/legal';

/** 利用規約（/legal/terms）とプライバシーポリシー（/legal/privacy）の表示画面 */
export default function LegalScreen() {
  const { doc: id } = useLocalSearchParams<{ doc: string }>();
  const doc = legalDoc(id);
  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ title: doc?.title ?? '' }} />
      <ScrollView contentContainerStyle={styles.content}>
        {doc ? <LegalText doc={doc} /> : <ThemedText>ページが見つかりません</ThemedText>}
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: {
    padding: Spacing.three,
    paddingBottom: Spacing.six,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
});
