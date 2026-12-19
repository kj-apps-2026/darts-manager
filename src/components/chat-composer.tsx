/**
 * FANの入力欄。Claude アプリと同じつくりと働き：
 * - 角丸の箱の中に、上から「添付した写真・ファイル」「文字」、下の段に左の＋と右のマイク・送信ボタン
 * - ＋を押すと下からメニューが出て、カメラ・写真・ファイルを付けられる（予定の追加もここから）
 * - マイクを押すと録音が始まり、✓で文字にして入力欄に入れる（✕でやめる）
 *   文字にするのは Gemini なので、18歳未満の利用者にはマイクを出さない（Gemini の規約のため。キーボードの音声入力は使える）
 */
import { Image } from 'expo-image';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, TextInput, type TextInputInstance, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Spacing } from '@/constants/theme';
import { type PendingAttachment, useAttachments } from '@/hooks/use-attachments';
import { usePrivacySettings } from '@/hooks/use-privacy-settings';
import { useTheme } from '@/hooks/use-theme';
import { useVoiceInput } from '@/hooks/use-voice-input';
import { type AttachmentPayload, appendTranscript, formatDuration } from '@/lib/attachments';
import { MAX_CHAT_TEXT } from '@/lib/manager-chat';

import { Icon } from './icon';
import { ThemedText } from './themed-text';

export type ComposerSend = {
  text: string;
  attachments: PendingAttachment['info'][];
  files: AttachmentPayload[];
};

export function ChatComposer({
  sending,
  onSend,
  onAddEvent,
}: {
  sending: boolean;
  /** 送る。うまく送り始めたら true を返す（入力欄を空にする） */
  onSend: (m: ComposerSend) => boolean | Promise<boolean>;
  onAddEvent: () => void;
}) {
  const theme = useTheme();
  const [text, setText] = useState('');
  const [menu, setMenu] = useState(false);
  const input = useRef<TextInputInstance>(null);
  const attach = useAttachments();
  const { loaded: settingsLoaded, isMinor } = usePrivacySettings();
  const voiceAllowed = settingsLoaded && !isMinor;
  const voice = useVoiceInput(useCallback((t: string) => setText((cur) => appendTranscript(cur, t).slice(0, MAX_CHAT_TEXT)), []));

  const recording = voice.status === 'recording';
  const transcribing = voice.status === 'transcribing';
  const canSend = (!!text.trim() || attach.items.length > 0) && !sending && voice.status === 'idle';

  const send = async () => {
    if (!canSend) return;
    const ok = await onSend({ text: text.trim(), attachments: attach.items.map((x) => x.info), files: attach.payload() });
    if (ok) {
      setText('');
      attach.clear();
    }
  };

  /** メニューを閉じてから選ぶ画面を開く（iPhone では、閉じきる前に次の画面を開けないため） */
  const choose = (action: () => void | Promise<void>) => {
    setMenu(false);
    setTimeout(() => void action(), 350);
  };

  return (
    // 箱のどこを押しても文字を打てるようにする（Claude アプリと同じ）。＋・マイク・送信は、それぞれのボタンの働きをする
    <Pressable
      onPress={() => input.current?.focus()}
      accessible={false}
      style={[styles.composer, { backgroundColor: theme.background, borderColor: theme.border }]}>
      {attach.items.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.attachments}>
          {attach.items.map((a) => (
            <AttachmentChip key={a.id} item={a} onRemove={() => attach.remove(a.id)} />
          ))}
        </ScrollView>
      )}

      {recording ? (
        <View style={styles.recordingRow} accessibilityLiveRegion="polite">
          <View style={[styles.recDot, { backgroundColor: theme.sunday }]} />
          <ThemedText themeColor="textSecondary">聞いています… {formatDuration(voice.durationMs)}</ThemedText>
        </View>
      ) : transcribing ? (
        <View style={styles.recordingRow}>
          <ActivityIndicator size="small" />
          <ThemedText themeColor="textSecondary">文字にしています…</ThemedText>
        </View>
      ) : (
        <TextInput
          ref={input}
          value={text}
          onChangeText={setText}
          placeholder="FANに話しかける"
          placeholderTextColor={theme.textSecondary}
          style={[styles.input, { color: theme.text }]}
          maxLength={MAX_CHAT_TEXT}
          multiline
          accessibilityLabel="FANに話しかける"
        />
      )}

      <View style={styles.row}>
        <Pressable
          onPress={() => setMenu(true)}
          disabled={recording || transcribing}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel="写真やファイルを付ける"
          style={({ pressed }) => [styles.round, styles.outlined, { borderColor: theme.border }, pressed && { opacity: 0.6 }]}>
          <Icon name={{ ios: 'plus', android: 'add', web: 'add' }} fallback="＋" color={theme.text} size={18} />
        </Pressable>

        <View style={styles.right}>
          {recording ? (
            <>
              <RoundButton label="録音をやめる" onPress={() => voice.stop(false)} color={theme.backgroundSelected}>
                <Icon name={{ ios: 'xmark', android: 'close', web: 'close' }} fallback="✕" color={theme.text} size={16} />
              </RoundButton>
              <RoundButton label="録音を終えて文字にする" onPress={() => voice.stop(true)} color={theme.accent}>
                <Icon name={{ ios: 'checkmark', android: 'check', web: 'check' }} fallback="✓" color={theme.onAccent} size={16} />
              </RoundButton>
            </>
          ) : (
            <>
              {voiceAllowed && (
                <RoundButton label="声で入力する" onPress={voice.start} disabled={transcribing || sending} color="transparent">
                  <Icon name={{ ios: 'mic', android: 'mic', web: 'mic' }} fallback="🎤" color={theme.textSecondary} size={20} />
                </RoundButton>
              )}
              <RoundButton label="送る" onPress={send} disabled={!canSend} color={canSend ? theme.accent : theme.backgroundSelected}>
                <Icon
                  name={{ ios: 'arrow.up', android: 'arrow_upward', web: 'arrow_upward' }}
                  fallback="↑"
                  color={canSend ? theme.onAccent : theme.textSecondary}
                  size={16}
                />
              </RoundButton>
            </>
          )}
        </View>
      </View>

      <AttachMenu
        visible={menu}
        onClose={() => setMenu(false)}
        onCamera={() => choose(attach.takePhoto)}
        onPhotos={() => choose(attach.pickPhotos)}
        onFiles={() => choose(attach.pickFiles)}
        onAddEvent={() => choose(onAddEvent)}
      />
    </Pressable>
  );
}

function RoundButton({
  label,
  onPress,
  disabled,
  color,
  children,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  color: string;
  children: React.ReactNode;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.round, { backgroundColor: color }, pressed && { opacity: 0.7 }, disabled && { opacity: 0.5 }]}>
      {children}
    </Pressable>
  );
}

function AttachmentChip({ item, onRemove }: { item: PendingAttachment; onRemove: () => void }) {
  const theme = useTheme();
  const { info } = item;
  return (
    <View style={[styles.chip, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
      {info.kind === 'image' && info.uri ? (
        <Image source={{ uri: info.uri }} style={styles.thumb} contentFit="cover" accessibilityLabel={info.name} />
      ) : (
        <View style={styles.fileChip}>
          <Icon name={{ ios: 'doc.text', android: 'description', web: 'description' }} fallback="📄" color={theme.textSecondary} size={18} />
          <ThemedText type="small" numberOfLines={2} style={styles.fileName}>
            {info.name}
          </ThemedText>
        </View>
      )}
      <Pressable
        onPress={onRemove}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={`${info.name}を外す`}
        style={[styles.remove, { backgroundColor: theme.text }]}>
        <Icon name={{ ios: 'xmark', android: 'close', web: 'close' }} fallback="✕" color={theme.background} size={10} />
      </Pressable>
    </View>
  );
}

/** ＋を押したときに下から出るメニュー（Claude アプリと同じく、カメラ・写真・ファイルの3つが上に並ぶ） */
function AttachMenu({
  visible,
  onClose,
  onCamera,
  onPhotos,
  onFiles,
  onAddEvent,
}: {
  visible: boolean;
  onClose: () => void;
  onCamera: () => void;
  onPhotos: () => void;
  onFiles: () => void;
  onAddEvent: () => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="閉じる" />
      <View style={[styles.sheet, { backgroundColor: theme.background, paddingBottom: insets.bottom + Spacing.three }]}>
        <View style={[styles.handle, { backgroundColor: theme.border }]} />
        <View style={styles.tiles}>
          <Tile label="カメラ" onPress={onCamera} icon={{ ios: 'camera', android: 'photo_camera', web: 'photo_camera' }} fallback="📷" />
          <Tile label="写真" onPress={onPhotos} icon={{ ios: 'photo.on.rectangle', android: 'image', web: 'image' }} fallback="🖼" />
          <Tile label="ファイル" onPress={onFiles} icon={{ ios: 'doc', android: 'description', web: 'description' }} fallback="📄" />
        </View>
        <Pressable
          onPress={onAddEvent}
          accessibilityRole="button"
          style={({ pressed }) => [styles.menuRow, { borderTopColor: theme.border }, pressed && { opacity: 0.6 }]}>
          <Icon name={{ ios: 'calendar.badge.plus', android: 'event', web: 'event' }} fallback="📅" color={theme.text} size={20} />
          <ThemedText>予定を追加</ThemedText>
        </Pressable>
        <ThemedText type="small" themeColor="textSecondary" style={styles.hint}>
          写真・PDF・テキストのファイルを、FANが読んで答えます
        </ThemedText>
      </View>
    </Modal>
  );
}

function Tile({
  label,
  onPress,
  icon,
  fallback,
}: {
  label: string;
  onPress: () => void;
  icon: React.ComponentProps<typeof Icon>['name'];
  fallback: string;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.tile, { backgroundColor: theme.backgroundElement }, pressed && { opacity: 0.7 }]}>
      <Icon name={icon} fallback={fallback} color={theme.text} size={26} />
      <ThemedText type="small">{label}</ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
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
  attachments: { gap: Spacing.two, paddingTop: Spacing.one, paddingRight: Spacing.one },
  chip: { width: 64, height: 64, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, overflow: 'visible' },
  thumb: { width: '100%', height: '100%', borderRadius: 12 },
  fileChip: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 4, gap: 2 },
  fileName: { fontSize: 10, lineHeight: 12, textAlign: 'center' },
  remove: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: { fontSize: 16, lineHeight: 22, maxHeight: 132, padding: 0, minHeight: 22 },
  recordingRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 22 },
  recDot: { width: 10, height: 10, borderRadius: 5 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  right: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  round: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  outlined: { borderWidth: StyleSheet.hairlineWidth },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.3)' },
  sheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
    gap: Spacing.three,
  },
  handle: { alignSelf: 'center', width: 36, height: 5, borderRadius: 3 },
  tiles: { flexDirection: 'row', gap: Spacing.two },
  tile: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.one, paddingVertical: Spacing.three, borderRadius: 16 },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  hint: { textAlign: 'center' },
});
