/**
 * 締切のお知らせ（ローカル通知）を、予定に合わせて iPhone / Android に予約し直す。
 * ローカル通知は端末の中だけで予約して鳴らすので、サーバーもお金もいらず、Expo Go でも動く。
 */
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { planReminders } from '@/lib/deadlines';
import type { CalendarEvent } from '@/lib/types';

const CHANNEL_ID = 'deadlines';
/** 予定を変えるたびに何度も予約し直さないよう、少し待ってからまとめて行う */
const SYNC_DELAY_MS = 800;

// アプリを開いているときに届いても、上に出す
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

/** お知らせを出してよいか。まだ聞いていなければここで1回だけ聞く */
async function ensurePermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted;
}

async function syncReminders(events: CalendarEvent[]): Promise<void> {
  const reminders = planReminders(events, new Date());
  // このアプリが予約するお知らせは締切だけなので、全部消してから予約し直す
  await Notifications.cancelAllScheduledNotificationsAsync();
  if (reminders.length === 0) return;
  if (!(await ensurePermission())) return;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: '締切のお知らせ',
      importance: AndroidImportance.HIGH,
    });
  }
  for (const r of reminders) {
    await Notifications.scheduleNotificationAsync({
      identifier: r.key,
      content: { title: r.title, body: r.body, data: { eventId: r.eventId } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.at, channelId: CHANNEL_ID },
    });
  }
}

/** 予定が変わったらお知らせを予約し直し、お知らせを押したらその予定を開く */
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
      const id = response?.notification.request.content.data?.eventId;
      if (typeof id === 'string') router.push({ pathname: '/event/[id]', params: { id } });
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
