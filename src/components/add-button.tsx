import { router } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { BottomTabInset, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** 画面右下の「予定を追加」ボタン。date を渡すとその日で追加画面を開く */
export function AddButton({ date }: { date?: string }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityLabel="予定を追加"
      onPress={() => router.push({ pathname: '/event/new', params: date ? { date } : {} })}
      style={({ pressed }) => [styles.button, { backgroundColor: theme.accent }, pressed && { opacity: 0.8 }]}>
        <ThemedText style={[styles.plus, { color: theme.onAccent }]}>＋</ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    position: 'absolute',
    right: Spacing.four,
    bottom: BottomTabInset + Spacing.four,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 4px 12px rgba(0,0,0,0.25)',
  },
  plus: { fontSize: 28, lineHeight: 32, fontWeight: 700 },
});
