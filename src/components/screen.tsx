import type { ReactNode } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';

/** タブの各画面の共通の枠。Web ではタブが上に重なるので、その分を空ける */
export function Screen({
  title,
  subtitle,
  children,
  overlay,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  overlay?: ReactNode;
}) {
  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safe} edges={['top']}>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.header}>
            {subtitle && (
              <ThemedText type="small" themeColor="textSecondary">
                {subtitle}
              </ThemedText>
            )}
            <ThemedText style={styles.title}>{title}</ThemedText>
          </View>
          {children}
        </ScrollView>
        {overlay}
      </SafeAreaView>
    </ThemedView>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <ThemedText type="smallBold" themeColor="textSecondary" style={styles.section}>
      {children}
    </ThemedText>
  );
}

export function EmptyNote({ children }: { children: ReactNode }) {
  return (
    <ThemedText type="small" themeColor="textSecondary" style={styles.empty}>
      {children}
    </ThemedText>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  safe: { flex: 1, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  content: {
    paddingHorizontal: Spacing.three,
    paddingTop: Platform.OS === 'web' ? 88 : Spacing.three,
    paddingBottom: BottomTabInset + Spacing.six + Spacing.five,
    gap: Spacing.two,
  },
  header: { marginBottom: Spacing.two },
  title: { fontSize: 28, lineHeight: 36, fontWeight: 700 },
  section: { marginTop: Spacing.three },
  empty: { paddingVertical: Spacing.two },
});
