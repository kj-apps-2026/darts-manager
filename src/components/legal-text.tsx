import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import type { LegalDoc } from '@/lib/legal';

/** 利用規約・プライバシーポリシーの本文 */
export function LegalText({ doc }: { doc: LegalDoc }) {
  return (
    <View style={styles.wrap}>
      <ThemedText type="small" themeColor="textSecondary">
        最終更新日：{doc.updated}
      </ThemedText>
      {doc.intro !== '' && <ThemedText type="small">{doc.intro}</ThemedText>}
      {doc.sections.map((s) => (
        <View key={s.heading} style={styles.section}>
          <ThemedText type="smallBold">{s.heading}</ThemedText>
          {s.body.map((line, i) => (
            <ThemedText key={i} type="small">
              {line}
            </ThemedText>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.three },
  section: { gap: Spacing.one },
});
