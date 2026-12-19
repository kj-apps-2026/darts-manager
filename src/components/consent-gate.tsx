import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LegalText } from '@/components/legal-text';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { type AgeGroup, useLegalConsent } from '@/lib/consent-store';
import { type LegalDocId, PRIVACY, TERMS } from '@/lib/legal';

/**
 * はじめて開いたとき（と規約が変わったとき）に1回だけ、
 * 利用規約とプライバシーポリシーへの同意を求める画面。同意するまでアプリの上に重ねて出す。
 */
export function ConsentGate() {
  const { loaded, needsConsent, accept } = useLegalConsent();
  const [open, setOpen] = useState<LegalDocId | null>(null);
  const [checked, setChecked] = useState<Record<CheckId, boolean>>({ ai: false, legal: false });
  const [age, setAge] = useState<AgeGroup | null>(null);
  const theme = useTheme();

  if (!loaded || !needsConsent) return null;

  const allChecked = age !== null && CHECKS.every((c) => checked[c.id]);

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
            FAN（AI）を使うと、入力した文章・写真・ファイル・音声と、関係する予定が、運営者のサーバーを通して Google（米国。Gemini API）に送られます。天気のために、おおまかな位置が Open-Meteo（スイス）に送られます（プライバシーポリシーの「2.」「10.」）。
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            FANaries は、予定や FAN との会話から関心を分析し、おすすめや広告に使うことがあります。分析は設定でいつでもオフにできます（プライバシーポリシーの「8.」）。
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

          <View style={styles.checks}>
            <ThemedText type="smallBold">年齢</ThemedText>
            {AGE_GROUPS.map((g) => (
              <Pressable
                key={g.id}
                onPress={() => setAge(g.id)}
                accessibilityRole="radio"
                accessibilityState={{ checked: age === g.id }}
                style={styles.checkRow}>
                <View
                  style={[
                    styles.box,
                    styles.radio,
                    { borderColor: theme.accent },
                    age === g.id && { backgroundColor: theme.accent },
                  ]}
                />
                <ThemedText type="small" style={styles.checkLabel}>
                  {g.label}
                </ThemedText>
              </Pressable>
            ))}
            <ThemedText type="smallBold">同意</ThemedText>
            {CHECKS.map((c) => (
              <Pressable
                key={c.id}
                onPress={() => setChecked((cur) => ({ ...cur, [c.id]: !cur[c.id] }))}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: checked[c.id] }}
                style={styles.checkRow}>
                <View
                  style={[
                    styles.box,
                    { borderColor: theme.accent },
                    checked[c.id] && { backgroundColor: theme.accent },
                  ]}>
                  {checked[c.id] && (
                    <ThemedText type="smallBold" style={{ color: theme.onAccent }}>
                      ✓
                    </ThemedText>
                  )}
                </View>
                <ThemedText type="small" style={styles.checkLabel}>
                  {c.label}
                </ThemedText>
              </Pressable>
            ))}
          </View>
        </ScrollView>
        <View style={styles.footer}>
          <Pressable
            onPress={() => age && accept(age)}
            disabled={!allChecked}
            accessibilityRole="button"
            accessibilityState={{ disabled: !allChecked }}
            style={[styles.accept, { backgroundColor: theme.accent, opacity: allChecked ? 1 : 0.4 }]}>
            <ThemedText type="smallBold" style={{ color: theme.onAccent }}>
              同意して始める
            </ThemedText>
          </Pressable>
        </View>
      </SafeAreaView>
    </ThemedView>
  );
}

type CheckId = 'ai' | 'legal';

/** 年齢の区分。13歳未満は利用できない（利用規約 第3条） */
const AGE_GROUPS: { id: AgeGroup; label: string }[] = [
  { id: 'adult', label: '18歳以上' },
  { id: 'minor', label: '13〜17歳（保護者の同意を得ています）' },
];

/** 「同意して始める」の前に、1つずつ明示的にチェックしてもらう項目 */
const CHECKS: { id: CheckId; label: string }[] = [
  {
    id: 'ai',
    label: 'FAN（AI）の機能のために、入力した内容と関係する予定を、Google（米国）などの外部の事業者に送ることに同意します',
  },
  { id: 'legal', label: '利用規約とプライバシーポリシーに同意します' },
];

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
  checks: { gap: Spacing.three },
  checkRow: { flexDirection: 'row', gap: Spacing.two, alignItems: 'flex-start' },
  box: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radio: { borderRadius: 12 },
  checkLabel: { flex: 1 },
  footer: { padding: Spacing.three },
  accept: { padding: Spacing.three, borderRadius: Spacing.three, alignItems: 'center' },
});
