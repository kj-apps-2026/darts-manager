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
import { SafeAreaView } from 'react-native-safe-area-context';

import { AdSlot } from '@/components/ad-slot';
import { CheckInCard } from '@/components/check-in-card';
import { TabSwipe } from '@/components/tab-swipe';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useChatHistory } from '@/hooks/use-chat-history';
import { useTabBarSpace } from '@/hooks/use-tab-bar-space';
import { useTheme } from '@/hooks/use-theme';
import { dueCheckIns } from '@/lib/check-in';
import { useEventStore } from '@/lib/event-store';
import { MAX_CHAT_TEXT, type ChatMessage } from '@/lib/manager-chat';
import { requestChat } from '@/lib/nl-client';

/** 何を話せばいいか迷わないよう、押すだけで話しかけられる例 */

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
  // 下のタブ（iPhone では浮いている）に入力欄が隠れないよう、タブの高さ分を空ける
  const tabSpace = useTabBarSpace();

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
      <TabSwipe tab="manager">
      <SafeAreaView style={styles.safe} edges={['top']}>
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          {/* いちばん上は小さな広告（AdMob バナー 320×50）。見出しの文字は置かない（KJ さん 2026-12-19） */}
          <View style={styles.top}>
            <AdSlot slot="manager-top" seed={new Date().getDate()} />
          </View>
          {messages.length > 0 && (
            <Pressable onPress={clear} hitSlop={8} accessibilityRole="button" style={styles.clear}>
              <ThemedText type="small" themeColor="textSecondary">
                会話を消す
              </ThemedText>
            </Pressable>
          )}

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

          {/* 入力欄は Claude アプリと同じつくり：角丸の箱の中に、上に文字、下の段に左の＋と右の送信ボタン */}
          <View style={[styles.inputArea, { paddingBottom: keyboard ? Spacing.two : tabSpace + Spacing.two }]}>
            <View style={[styles.composer, { backgroundColor: theme.background, borderColor: theme.border }]}>
              <TextInput
                value={text}
                onChangeText={setText}
                placeholder="アリエスに話しかける"
                placeholderTextColor={theme.textSecondary}
                style={[styles.input, { color: theme.text }]}
                maxLength={MAX_CHAT_TEXT}
                multiline
                accessibilityLabel="アリエスに話しかける"
              />
              <View style={styles.composerRow}>
                <Pressable
                  onPress={() => router.push('/event/new')}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel="予定を追加"
                  style={({ pressed }) => [styles.plus, { borderColor: theme.border }, pressed && { opacity: 0.6 }]}>
                  <ThemedText style={[styles.plusText, { color: theme.text }]}>＋</ThemedText>
                </Pressable>
                <Pressable
                  onPress={() => send(text)}
                  disabled={!text.trim() || sending}
                  accessibilityRole="button"
                  accessibilityLabel="送る"
                  style={({ pressed }) => [
                    styles.send,
                    { backgroundColor: text.trim() && !sending ? theme.accent : theme.backgroundSelected },
                    pressed && { opacity: 0.8 },
                  ]}>
                  <ThemedText style={[styles.sendText, { color: text.trim() && !sending ? theme.onAccent : theme.textSecondary }]}>
                    ↑
                  </ThemedText>
                </Pressable>
              </View>
            </View>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
      </TabSwipe>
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
  // Web ではタブが上に重なるので、その分を空ける
  top: { paddingTop: Platform.OS === 'web' ? 88 : Spacing.one },
  clear: { alignSelf: 'flex-end', paddingHorizontal: Spacing.three, paddingBottom: Spacing.one },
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
  inputArea: { paddingHorizontal: Spacing.two, paddingTop: Spacing.one },
  composer: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 24,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.two,
    gap: Spacing.two,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  input: { fontSize: 16, lineHeight: 22, maxHeight: 132, padding: 0, minHeight: 22 },
  composerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  plus: { width: 32, height: 32, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  plusText: { fontSize: 18, lineHeight: 22 },
  send: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  sendText: { fontSize: 18, lineHeight: 22, fontWeight: 700 },
});
