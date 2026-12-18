/**
 * 締切のお知らせ（ローカル通知）を、予定に合わせて iPhone / Android に予約し直す。
 * ローカル通知は端末の中だけで予約して鳴らすので、サーバーもお金もいらず、Expo Go でも動く。
 */
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { replaceScheduled } from '@/hooks/local-notifications';
import { CHECK_IN_PREFIX } from '@/lib/check-in';
import { planReminders } from '@/lib/deadlines';
import type { CalendarEvent } from '@/lib/types';

/** 予定を変えるたびに何度も予約し直さないよう、少し待ってからまとめて行う */
const SYNC_DELAY_MS = 800;

async function syncReminders(events: CalendarEvent[]): Promise<void> {
  const reminders = planReminders(events, new Date());
  // 声かけのお知らせ（checkin/ で始まる）は残し、締切の分だけ予約し直す
  await replaceScheduled(
    (id) => !id.startsWith(CHECK_IN_PREFIX),
    reminders.map((r) => ({ key: r.key, at: r.at, title: r.title, body: r.body, data: { eventId: r.eventId } })),
    { id: 'deadlines', name: '締切のお知らせ' },
  );
}

/** 予定が変わったらお知らせを予約し直し、お知らせを押したらその予定（声かけならマネージャー画面）を開く */
export function useDeadlineReminders(events: CalendarEvent[], loaded: boolean) {
  useEffect(() => {
    if (!loaded || Platform.OS === 'web') return;
    const timer = setTimeout(() => {
      syncReminders(events).catch((e) => console.warn('締切のお知らせを予約できませんでした', e));
    }, SYNC_DELAY_MS);
    return () => clearTimeout(timer);
  }, [events, loaded]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const open = (response: Notifications.NotificationResponse | null) => {
      const data = response?.notification.request.content.data;
      const id = data?.eventId;
      if (typeof id !== 'string') return;
      if (data?.kind === 'check-in') router.push({ pathname: '/manager', params: { checkIn: id } });
      else router.push({ pathname: '/event/[id]', params: { id } });
    };
    // アプリが閉じていたときに押されたお知らせ
    Notifications.getLastNotificationResponseAsync()
      .then((r) => {
        open(r);
        return Notifications.clearLastNotificationResponseAsync();
      })
      .catch(() => {});
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => sub.remove();
  }, []);
}
