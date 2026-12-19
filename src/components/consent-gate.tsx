import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LegalText } from '@/components/legal-text';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useLegalConsent } from '@/lib/consent-store';
import { type LegalDocId, PRIVACY, TERMS } from '@/lib/legal';

/**
 * はじめて開いたとき（と規約が変わったとき）に1回だけ、
 * 利用規約とプライバシーポリシーへの同意を求める画面。同意するまでアプリの上に重ねて出す。
 */
export function ConsentGate() {
  const { loaded, needsConsent, accept } = useLegalConsent();
  const [open, setOpen] = useState<LegalDocId | null>(null);
  const theme = useTheme();

  if (!loaded || !needsConsent) return null;

  const toggle = (id: LegalDocId) => setOpen((cur) => (cur === id ? null : id));

  return (
    <ThemedView style={styles.overlay}>
      <SafeAreaView style={styles.safe}>
        <ScrollView contentContainerStyle={styles.content}>
          <ThemedText style={styles.title}>FANaries へようこそ</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            登録しなくても、すぐに使い始められます。はじめに、利用規約とプライバシーポリシーをご確認ください。
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            FANaries は、予定や FAN との会話から関心を分析し、おすすめや広告に使うことがあります。くわしくはプライバシーポリシーの「8.」をご覧ください。
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            「同意して始める」を押すと、FAN などの機能のために、海外（米国・スイス）の事業者へ情報を送ることにも同意したことになります（プライバシーポリシーの「10.」）。
          </ThemedText>

          {[TERMS, PRIVACY].map((doc) => (
            <View key={doc.id} style={styles.docBlock}>
              <Pressable onPress={() => toggle(doc.id)} accessibilityRole="button">
                <ThemedView type="backgroundElement" style={styles.docButton}>
                  <ThemedText type="smallBold">{doc.title}</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {open === doc.id ? '閉じる' : '読む'}
                  </ThemedText>
                </ThemedView>
              </Pressable>
              {open === doc.id && <LegalText doc={doc} />}
            </View>
          ))}
        </ScrollView>
        <View style={styles.footer}>
          <Pressable
            onPress={accept}
            accessibilityRole="button"
            style={[styles.accept, { backgroundColor: theme.accent }]}>
            <ThemedText type="smallBold" style={{ color: theme.onAccent }}>
              同意して始める
            </ThemedText>
          </Pressable>
        </View>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, zIndex: 900 },
  safe: { flex: 1, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  content: { padding: Spacing.three, gap: Spacing.three },
  title: { fontSize: 24, lineHeight: 32, fontWeight: 700, marginTop: Spacing.four },
  docBlock: { gap: Spacing.two },
  docButton: {
    padding: Spacing.three,
    borderRadius: Spacing.three,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  footer: { padding: Spacing.three },
  accept: { padding: Spacing.three, borderRadius: Spacing.three, alignItems: 'center' },
});
