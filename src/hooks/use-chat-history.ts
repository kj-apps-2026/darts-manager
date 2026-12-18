/**
 * マネージャーとの会話を、端末の中（AsyncStorage）に残す。
 * アプリを閉じても、次に開いたとき続きから話せる。
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

import { newId } from '@/lib/events';
import type { ChatMessage } from '@/lib/manager-chat';

const STORAGE_KEY = 'darts-manager/manager-chat/v1';
/** 残す会話の数。多すぎると保存と読み込みが重くなる */
const KEEP = 200;

export function useChatHistory() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (raw) setMessages(JSON.parse(raw) as ChatMessage[]);
      })
      .catch((e) => console.warn('会話の読み込みに失敗しました', e))
      .finally(() => setLoaded(true));
  }, []);

  useEffect(() => {
    if (!loaded) return;
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-KEEP))).catch((e) =>
      console.warn('会話の保存に失敗しました', e),
    );
  }, [messages, loaded]);

  /** 会話を1つ足し、足した後の会話の全部を返す */
  const append = useCallback((m: Omit<ChatMessage, 'id' | 'at'>): ChatMessage => {
    const message: ChatMessage = { ...m, id: newId(), at: new Date().toISOString() };
    setMessages((prev) => [...prev, message]);
    return message;
  }, []);

  const clear = useCallback(() => setMessages([]), []);

  return { messages, loaded, append, clear };
}
