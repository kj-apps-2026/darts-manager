import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet } from 'react-native';

import { SectionTitle } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';

/**
 * ログインの方法。姉妹サービス（ProDartsMap・Dartrip）と同じ形にそろえる。
 * ProDartsMap のアカウントがあれば、そのままログインできる（Dartrip と同じ）。
 * サーバーがつながるまでは「準備中」で押せない。
 */
const SIGN_IN_METHODS = [
  'ProDartsMap でログイン',
  'Google でログイン',
  'Apple でサインイン',
  'メールで確認コードを受け取る',
];

/**
 * アカウントと設定の画面。
 * いまは登録なし（端末の中だけに保存）で使っている状態を表示し、
 * 規約・ポリシーをいつでも読めるようにする。登録と退会は仕組みがつながってから動かす。
 */
export default function AccountScreen() {
  return (
    <ThemedView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <SectionTitle>アカウント</SectionTitle>
        <ThemedView type="backgroundElement" style={styles.card}>
          <ThemedText type="smallBold">登録せずに利用中</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            予定はこのスマホの中だけに保存されています。登録すると、機種変更しても予定を引き継げます。
          </ThemedText>
        </ThemedView>
        {SIGN_IN_METHODS.map((label) => (
          <ThemedView key={label} type="backgroundElement" style={[styles.row, styles.disabled]}>
            <ThemedText type="small">{label}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              準備中
            </ThemedText>
          </ThemedView>
        ))}

        <SectionTitle>規約とポリシー</SectionTitle>
        <Pressable onPress={() => router.push('/legal/terms')} accessibilityRole="link">
          <ThemedView type="backgroundElement" style={styles.row}>
            <ThemedText type="small">利用規約</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">›</ThemedText>
          </ThemedView>
        </Pressable>
        <Pressable onPress={() => router.push('/legal/privacy')} accessibilityRole="link">
          <ThemedView type="backgroundElement" style={styles.row}>
            <ThemedText type="small">プライバシーポリシー</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">›</ThemedText>
          </ThemedView>
        </Pressable>
        <Pressable onPress={() => router.push('/legal/operator')} accessibilityRole="link">
          <ThemedView type="backgroundElement" style={styles.row}>
            <ThemedText type="small">運営者情報・特定商取引法に基づく表記</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">›</ThemedText>
          </ThemedView>
        </Pressable>
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: {
    padding: Spacing.three,
    paddingBottom: Spacing.six,
    gap: Spacing.two,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  card: { padding: Spacing.three, borderRadius: Spacing.three, gap: Spacing.one },
  row: {
    padding: Spacing.three,
    borderRadius: Spacing.three,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  disabled: { opacity: 0.5 },
});
