import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { newId } from './events';
import type { CalendarEvent, EventInput } from './types';

const STORAGE_KEY = 'darts-manager/events/v1';

type EventStore = {
  events: CalendarEvent[];
  loaded: boolean;
  getEvent: (id: string) => CalendarEvent | undefined;
  addEvent: (input: EventInput) => CalendarEvent;
  updateEvent: (id: string, input: Partial<EventInput>) => void;
  deleteEvent: (id: string) => void;
};

const EventStoreContext = createContext<EventStore | null>(null);

/**
 * 予定を端末内に保存する。試作品の段階ではサーバーを持たず、
 * 後でアカウントと同期を足すときもこのインターフェースを保つ。
 */
export function EventStoreProvider({ children }: { children: ReactNode }) {
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (raw) setEvents(JSON.parse(raw) as CalendarEvent[]);
      })
      .catch((e) => console.warn('予定の読み込みに失敗しました', e))
      .finally(() => setLoaded(true));
  }, []);

  useEffect(() => {
    if (!loaded) return;
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(events)).catch((e) =>
      console.warn('予定の保存に失敗しました', e),
    );
  }, [events, loaded]);

  const getEvent = useCallback((id: string) => events.find((e) => e.id === id), [events]);

  const addEvent = useCallback((input: EventInput) => {
    const now = new Date().toISOString();
    const event: CalendarEvent = { ...input, id: newId(), createdAt: now, updatedAt: now };
    setEvents((prev) => [...prev, event]);
    return event;
  }, []);

  const updateEvent = useCallback((id: string, input: Partial<EventInput>) => {
    const now = new Date().toISOString();
    setEvents((prev) => prev.map((e) => (e.id === id ? { ...e, ...input, updatedAt: now } : e)));
  }, []);

  const deleteEvent = useCallback((id: string) => {
    setEvents((prev) => prev.filter((e) => e.id !== id));
  }, []);

  const value = useMemo(
    () => ({ events, loaded, getEvent, addEvent, updateEvent, deleteEvent }),
    [events, loaded, getEvent, addEvent, updateEvent, deleteEvent],
  );

  return <EventStoreContext.Provider value={value}>{children}</EventStoreContext.Provider>;
}

export function useEventStore(): EventStore {
  const store = useContext(EventStoreContext);
  if (!store) throw new Error('useEventStore は EventStoreProvider の中で使ってください');
  return store;
}
