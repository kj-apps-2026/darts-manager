import { router } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTabBarSpace } from '@/hooks/use-tab-bar-space';
import { useTheme } from '@/hooks/use-theme';

/** 画面右下の「予定を追加」ボタン。date を渡すとその日で追加画面を開く */
export function AddButton({ date }: { date?: string }) {
  const theme = useTheme();
  // 下のタブに重ならないギリギリ（タブの上端から 4pt 上）に置く
  const bottom = useTabBarSpace() + Spacing.one;
  return (
    <Pressable
      accessibilityLabel="予定を追加"
      onPress={() => router.push({ pathname: '/event/new', params: date ? { date } : {} })}
      style={({ pressed }) => [styles.button, { bottom, backgroundColor: theme.accent }, pressed && { opacity: 0.8 }]}>
        <ThemedText style={[styles.plus, { color: theme.onAccent }]}>＋</ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    position: 'absolute',
    right: Spacing.four,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 4px 12px rgba(0,0,0,0.25)',
  },
  plus: { fontSize: 28, lineHeight: 32, fontWeight: 700 },
});
