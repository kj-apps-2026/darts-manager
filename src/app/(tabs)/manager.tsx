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
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AdSlot } from '@/components/ad-slot';
import { ChatComposer, type ComposerSend } from '@/components/chat-composer';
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
import type { ChatMessage } from '@/lib/manager-chat';
import { requestChat } from '@/lib/nl-client';

/** 何を話せばいいか迷わないよう、押すだけで話しかけられる例 */

const SUGGESTIONS = ['今週の予定は？', '次の大会までにやることは？', '明日の予定を教えて'];

/**
 * マネージャー画面（タブの名前は「FAN」）。FANaries の AI マネージャー、FAN と話せる。
 * 上から「これまでの会話」→「マネージャーからの声かけ（予定の約1週間前）」の順に出し、下の入力欄から話しかける。
 */
export default function ManagerScreen() {
  const theme = useTheme();
  const { checkIn: focusId } = useLocalSearchParams<{ checkIn?: string }>();
  const { events, updateEvent } = useEventStore();
  const { messages, append, clear } = useChatHistory();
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

  const send = async (raw: string, attachments: ComposerSend['attachments'] = [], files: ComposerSend['files'] = []) => {
    const body = raw.trim();
    if ((!body && files.length === 0) || sending) return false;
    const mine = append({ role: 'user', text: body, ...(attachments.length ? { attachments } : {}) });
    setSending(true);
    void reply(mine, files);
    return true;
  };
  const sendComposed = (m: ComposerSend) => send(m.text, m.attachments, m.files);

  const reply = async (mine: ChatMessage, files: ComposerSend['files']) => {
    try {
      const reply = await requestChat([...messages, mine], events, files);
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
              text={"FANです。あなたのマネージャーとして、お手伝いします。予定のこと、調べもの、連絡の文面づくりなど、なんでも話しかけてください。大事な予定の前には、こちらから声をかけます。\n\n※ FANは AI（人工知能）です。人ではありません。間違えることもあるので、大事なことは出どころのページなどで確かめてください。"}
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
                FANからの声かけ（{checkIns.length}）
              </ThemedText>
            )}
            {checkIns.map((e) => (
              <CheckInCard key={`${e.id}/${e.checkIn?.madeAt}`} event={e} updateEvent={updateEvent} />
            ))}
          </ScrollView>

          {/* 入力欄は Claude アプリと同じつくりと働き（＋で写真・ファイル、マイクで音声入力） */}
          <View style={[styles.inputArea, { paddingBottom: keyboard ? Spacing.two : tabSpace + Spacing.two }]}>
            <ChatComposer sending={sending} onSend={sendComposed} onAddEvent={() => router.push('/event/new')} />
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
      </TabSwipe>
    </ThemedView>
  );
}

function Bubble({
  role,
  text,
  sources,
  eventText,
  failed,
  understood,
  attachments,
}: Pick<ChatMessage, 'role' | 'text'> & Partial<ChatMessage>) {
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
      {attachments && attachments.length > 0 && (
        <View style={styles.attached}>
          {attachments.map((a, i) =>
            a.kind === 'image' && a.uri ? (
              <Image key={i} source={{ uri: a.uri }} style={styles.attachedImage} contentFit="cover" accessibilityLabel={a.name} />
            ) : (
              <ThemedText key={i} type="small" numberOfLines={1} style={{ color: mine ? theme.onAccent : theme.text }}>
                📄 {a.name}
              </ThemedText>
            ),
          )}
        </View>
      )}
      {!!text && (
        <ThemedText selectable style={{ color: mine ? theme.onAccent : failed ? theme.sunday : theme.text }}>
          {text}
        </ThemedText>
      )}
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
  attached: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.one },
  attachedImage: { width: 120, height: 120, borderRadius: 12 },
});
