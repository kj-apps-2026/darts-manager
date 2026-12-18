import { Image } from 'expo-image';
import * as WebBrowser from 'expo-web-browser';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  Share,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { CheckInCard } from '@/components/check-in-card';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useChatHistory } from '@/hooks/use-chat-history';
import { useTheme } from '@/hooks/use-theme';
import { dueCheckIns } from '@/lib/check-in';
import { useEventStore } from '@/lib/event-store';
import { MAX_CHAT_TEXT, type ChatMessage } from '@/lib/manager-chat';
import { requestChat } from '@/lib/nl-client';

/** 何を話せばいいか迷わないよう、押すだけで話しかけられる例 */
/** iPhone の下のタブ（浮いているバー）の、ホームバーより上の高さのめやす */
const TAB_BAR_HEIGHT_IOS = 62;

const SUGGESTIONS = ['今週の予定は？', '次の大会までにやることは？', '明日の予定を教えて'];

/**
 * マネージャー画面（タブの名前は「アリエス」）。AI マネージャーのアリエス（A.R.I.E.S.）と話せる。
 * 上から「これまでの会話」→「マネージャーからの声かけ（予定の約1週間前）」の順に出し、下の入力欄から話しかける。
 */
export default function ManagerScreen() {
  const theme = useTheme();
  const { checkIn: focusId } = useLocalSearchParams<{ checkIn?: string }>();
  const { events, updateEvent } = useEventStore();
  const { messages, append, clear } = useChatHistory();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [keyboard, setKeyboard] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);
  const insets = useSafeAreaInsets();
  // 下のタブ（iPhone では浮いている）に入力欄が隠れないよう、タブの高さ分を空ける
  const tabSpace = Platform.OS === 'ios' ? insets.bottom + TAB_BAR_HEIGHT_IOS : BottomTabInset;

  const checkIns = useMemo(() => dueCheckIns(events, new Date()), [events]);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardWillShow', () => setKeyboard(true));
    const hide = Keyboard.addListener('keyboardWillHide', () => setKeyboard(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  // お知らせから開いたときや、会話が増えたときは一番下を見せる
  useEffect(() => {
    const t = setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 100);
    return () => clearTimeout(t);
  }, [messages.length, sending, focusId]);

  const send = async (raw: string) => {
    const body = raw.trim();
    if (!body || sending) return;
    setText('');
    const mine = append({ role: 'user', text: body });
    setSending(true);
    try {
      const reply = await requestChat([...messages, mine], events);
      append({
        role: 'manager',
        text: reply.reply,
        ...(reply.sources.length ? { sources: reply.sources } : {}),
        ...(reply.eventText ? { eventText: reply.eventText } : {}),
        ...(reply.understood ? { understood: reply.understood } : {}),
      });
    } catch (e) {
      append({ role: 'manager', text: e instanceof Error ? e.message : 'うまく答えられませんでした', failed: true });
    } finally {
      setSending(false);
    }
  };

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safe} edges={['top']}>
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={styles.header}>
            <View style={styles.brand}>
              <Image
                source={require('@/assets/images/aries-mark.png')}
                style={styles.mark}
                accessibilityLabel="A.R.I.E.S. のロゴ"
              />
              <View style={styles.flexShrink}>
                <ThemedText style={styles.title}>アリエス</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  A.R.I.E.S. — Automated Routine &amp; Intelligent Everyday Support
                </ThemedText>
              </View>
            </View>
            {messages.length > 0 && (
              <Pressable onPress={clear} hitSlop={8} accessibilityRole="button">
                <ThemedText type="small" themeColor="textSecondary">
                  会話を消す
                </ThemedText>
              </Pressable>
            )}
          </View>

          <ScrollView ref={scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <Bubble
              role="manager"
              text="アリエスです。あなたのマネージャーとして、お手伝いします。予定のこと、調べもの、連絡の文面づくりなど、なんでも話しかけてください。大事な予定の前には、こちらから声をかけます。"
            />
            {messages.length === 0 && (
              <View style={styles.suggestions}>
                {SUGGESTIONS.map((s) => (
                  <Pressable
                    key={s}
                    onPress={() => send(s)}
                    style={({ pressed }) => [styles.suggestion, { borderColor: theme.accent }, pressed && { opacity: 0.7 }]}>
                    <ThemedText type="small" style={{ color: theme.accent }}>
                      {s}
                    </ThemedText>
                  </Pressable>
                ))}
              </View>
            )}

            {messages.map((m) => (
              <Bubble key={m.id} {...m} />
            ))}
            {sending && (
              <View style={[styles.bubble, styles.left, { backgroundColor: theme.backgroundElement }]}>
                <ActivityIndicator />
              </View>
            )}

            {checkIns.length > 0 && (
              <ThemedText type="smallBold" themeColor="textSecondary" style={styles.section}>
                アリエスからの声かけ（{checkIns.length}）
              </ThemedText>
            )}
            {checkIns.map((e) => (
              <CheckInCard key={`${e.id}/${e.checkIn?.madeAt}`} event={e} updateEvent={updateEvent} />
            ))}
          </ScrollView>

          <View
            style={[
              styles.inputBar,
              { borderColor: theme.border, paddingBottom: keyboard ? Spacing.two : tabSpace + Spacing.two },
            ]}>
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder="アリエスに話しかける"
              placeholderTextColor={theme.textSecondary}
              style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundElement }]}
              maxLength={MAX_CHAT_TEXT}
              multiline
              accessibilityLabel="アリエスに話しかける"
            />
            <Pressable
              onPress={() => send(text)}
              disabled={!text.trim() || sending}
              accessibilityRole="button"
              accessibilityLabel="送る"
              style={({ pressed }) => [
                styles.send,
                { backgroundColor: theme.accent },
                (!text.trim() || sending) && { opacity: 0.4 },
                pressed && { opacity: 0.8 },
              ]}>
              <ThemedText type="smallBold" style={{ color: theme.onAccent }}>
                送る
              </ThemedText>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ThemedView>
  );
}

function Bubble({ role, text, sources, eventText, failed, understood }: Pick<ChatMessage, 'role' | 'text'> & Partial<ChatMessage>) {
  const theme = useTheme();
  const mine = role === 'user';
  return (
    <View
      style={[
        styles.bubble,
        mine ? styles.right : styles.left,
        { backgroundColor: mine ? theme.accent : theme.backgroundElement },
      ]}>
      {understood && (
        <ThemedText type="small" themeColor="textSecondary">
          こう受け取りました：{understood}（違っていたら言い直してください）
        </ThemedText>
      )}
      <ThemedText selectable style={{ color: mine ? theme.onAccent : failed ? theme.sunday : theme.text }}>
        {text}
      </ThemedText>
      {!mine && !failed && text.length > 200 && (
        <Pressable onPress={() => Share.share({ message: text })} hitSlop={4} accessibilityRole="button">
          <ThemedText type="small" style={{ color: theme.accent }}>
            コピー・共有する
          </ThemedText>
        </Pressable>
      )}
      {sources?.map((s) => (
        <Pressable key={s.url} onPress={() => WebBrowser.openBrowserAsync(s.url)} hitSlop={4}>
          <ThemedText type="small" style={{ color: theme.accent }} numberOfLines={1}>
            出どころ：{s.title}
          </ThemedText>
        </Pressable>
      ))}
      {eventText && (
        <Pressable
          onPress={() => router.push({ pathname: '/event/new', params: { text: eventText } })}
          accessibilityRole="button"
          style={({ pressed }) => [styles.suggestion, { borderColor: theme.accent }, pressed && { opacity: 0.7 }]}>
          <ThemedText type="small" style={{ color: theme.accent }}>
            ＋ 予定に入れる：{eventText}
          </ThemedText>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  flex: { flex: 1 },
  safe: { flex: 1, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingTop: Platform.OS === 'web' ? 88 : Spacing.three,
    paddingBottom: Spacing.two,
  },
  title: { fontSize: 28, lineHeight: 36, fontWeight: 700 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, flexShrink: 1 },
  flexShrink: { flexShrink: 1 },
  // ロゴは白い角丸の正方形のまま見せる（暗い画面でもアプリのアイコンと同じ見え方）
  mark: { width: 44, height: 44, borderRadius: 10 },
  content: { paddingHorizontal: Spacing.three, paddingBottom: Spacing.four, gap: Spacing.two },
  section: { marginTop: Spacing.three },
  bubble: { maxWidth: '88%', borderRadius: Spacing.three, padding: Spacing.three, gap: Spacing.one },
  left: { alignSelf: 'flex-start' },
  right: { alignSelf: 'flex-end' },
  suggestions: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  suggestion: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.three,
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  input: { flex: 1, borderRadius: Spacing.three, paddingHorizontal: Spacing.three, paddingVertical: Spacing.two, fontSize: 16, maxHeight: 120 },
  send: { borderRadius: 999, paddingVertical: Spacing.two, paddingHorizontal: Spacing.three },
});
