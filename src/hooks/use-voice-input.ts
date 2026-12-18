/**
 * 音声入力。マイクのボタンで録音し、止めるとサーバー（Gemini）で文字にして、入力欄に入れる。
 *
 * Expo Go には端末の音声認識の部品（expo-speech-recognition など）が入っていない。
 * そこで、Expo Go に入っている録音の部品（expo-audio）で声を録り、文字にするのはサーバーに任せる。
 * これなら開発用ビルド（有料の Apple Developer Program）なしで使える。
 */
import {
  AudioQuality,
  IOSOutputFormat,
  type RecordingOptions,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { File } from 'expo-file-system';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Platform } from 'react-native';

import { MAX_RECORDING_SECONDS, mimeTypeFor } from '@/lib/attachments';
import { requestTranscript } from '@/lib/nl-client';

/**
 * 声を文字にするのに十分な、軽い録音の設定（16kHz・1チャンネル）。
 * iPhone は WAV、Android は AAC（どちらも Gemini が読める形式）
 */
const VOICE: RecordingOptions = {
  extension: Platform.OS === 'ios' ? '.wav' : '.aac',
  sampleRate: 16000,
  numberOfChannels: 1,
  bitRate: 64000,
  android: { outputFormat: 'aac_adts', audioEncoder: 'aac' },
  ios: {
    outputFormat: IOSOutputFormat.LINEARPCM,
    audioQuality: AudioQuality.HIGH,
    linearPCMBitDepth: 16,
    linearPCMIsBigEndian: false,
    linearPCMIsFloat: false,
  },
  web: { mimeType: 'audio/webm', bitsPerSecond: 64000 },
};

export type VoiceStatus = 'idle' | 'recording' | 'transcribing';

/** onText には、文字にした声が渡される */
export function useVoiceInput(onText: (text: string) => void) {
  const recorder = useAudioRecorder(VOICE);
  const state = useAudioRecorderState(recorder, 250);
  const [status, setStatus] = useState<VoiceStatus>('idle');
  const busy = useRef(false);

  const start = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('マイクを使えません', '設定アプリで、このアプリ（Expo Go）にマイクの使用を許可してください');
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setStatus('recording');
    } catch (e) {
      console.warn('録音を始められませんでした', e);
      Alert.alert('録音を始められませんでした');
      setStatus('idle');
    } finally {
      busy.current = false;
    }
  }, [recorder]);

  /** 録音を止める。send が false なら、文字にせず捨てる */
  const stop = useCallback(
    async (send = true) => {
      if (busy.current) return;
      busy.current = true;
      try {
        await recorder.stop();
        await setAudioModeAsync({ allowsRecording: false }).catch(() => {});
        const uri = recorder.uri;
        if (!send || !uri) {
          setStatus('idle');
          return;
        }
        setStatus('transcribing');
        const data = await new File(uri).base64();
        const text = await requestTranscript({ mimeType: mimeTypeFor(uri), data });
        if (text) onText(text);
        else Alert.alert('声を聞き取れませんでした', 'もう一度、マイクに近づいて話してください');
      } catch (e) {
        Alert.alert('文字にできませんでした', e instanceof Error ? e.message : undefined);
      } finally {
        setStatus('idle');
        busy.current = false;
      }
    },
    [recorder, onText],
  );

  // 長くなりすぎたら自動で止めて、文字にする
  const stopRef = useRef(stop);
  useEffect(() => {
    stopRef.current = stop;
  }, [stop]);
  useEffect(() => {
    if (status !== 'recording') return;
    const t = setTimeout(() => void stopRef.current(), MAX_RECORDING_SECONDS * 1000);
    return () => clearTimeout(t);
  }, [status]);

  return { status, durationMs: state.durationMillis, start, stop };
}
