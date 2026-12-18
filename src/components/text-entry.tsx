import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { requestParse } from '@/lib/nl-client';
import { MAX_TEXT_LENGTH, toEventInput } from '@/lib/nl-event';
import type { EventInput } from '@/lib/types';

/**
 * 「文字で入力」欄。文を AI に読み取ってもらい、下のフォームに入れる。
 * ここでは保存しない。本人がフォームで確かめてから「追加する」を押す。
 */
export function TextEntry({ onParsed }: { onParsed: (input: EventInput) => void }) {
  const theme = useTheme();
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; lines: string[] } | null>(null);

  const read = async () => {
    if (!text.trim() || loading) return;
    setLoading(true);
    setNotice(null);
    try {
      const { input, errors } = toEventInput(await requestParse(text));
      onParsed(input);
      setNotice({
        kind: errors.length ? 'error' : 'ok',
        lines: [...errors, '下の内容を確かめて、よければ「追加する」を押してください'],
      });
    } catch (e) {
      setNotice({ kind: 'error', lines: [e instanceof Error ? e.message : '読み取りに失敗しました'] });
    } finally {
      setLoading(false);
    }
  };

  const disabled = !text.trim() || loading;

  return (
    <View style={[styles.box, { backgroundColor: theme.backgroundElement }]}>
      <ThemedText type="smallBold" themeColor="textSecondary">
        文字で入力
      </ThemedText>
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder="例：来週水曜の10時から2時間、オンラインで定例MTG"
        placeholderTextColor={theme.textSecondary}
        style={[styles.input, { color: theme.text, backgroundColor: theme.background }]}
        maxLength={MAX_TEXT_LENGTH}
        multiline
        accessibilityLabel="予定を文で入力"
      />
      <Pressable
        onPress={read}
        disabled={disabled}
        accessibilityRole="button"
        style={({ pressed }) => [
          styles.button,
          { backgroundColor: theme.accent },
          disabled && { opacity: 0.4 },
          pressed && { opacity: 0.8 },
        ]}>
        {loading ? (
          <ActivityIndicator color={theme.onAccent} />
        ) : (
          <ThemedText type="smallBold" style={{ color: theme.onAccent }}>
            読み取る
          </ThemedText>
        )}
      </Pressable>
      {notice?.lines.map((line) => (
        <ThemedText
          key={line}
          type="small"
          style={{ color: notice.kind === 'error' && !line.startsWith('下の') ? theme.sunday : theme.textSecondary }}>
          {line}
        </ThemedText>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: Spacing.three, padding: Spacing.three, gap: Spacing.two },
  input: {
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    fontSize: 16,
    minHeight: 64,
    textAlignVertical: 'top',
  },
  button: { padding: Spacing.two + 2, borderRadius: Spacing.two, alignItems: 'center' },
});
