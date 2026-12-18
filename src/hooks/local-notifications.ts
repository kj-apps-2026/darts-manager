/**
 * ローカル通知（端末の中だけで予約して鳴らすお知らせ）の共通の道具。
 * 締切のお知らせと、マネージャーの声かけの両方が使う。
 * お互いのお知らせを消さないように、「自分の分」だけを消してから予約し直す。
 */
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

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
export async function ensurePermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted;
}

export type Scheduled = { key: string; at: Date; title: string; body: string; data: Record<string, string> };

/**
 * isMine が true を返す予約だけを消し、items を予約し直す。
 * channel は Android の通知の種類（設定画面で種類ごとにオン・オフできる）。
 */
export async function replaceScheduled(
  isMine: (identifier: string) => boolean,
  items: Scheduled[],
  channel: { id: string; name: string },
): Promise<void> {
  const current = await Notifications.getAllScheduledNotificationsAsync();
  for (const n of current) {
    if (isMine(n.identifier)) await Notifications.cancelScheduledNotificationAsync(n.identifier);
  }
  if (items.length === 0) return;
  if (!(await ensurePermission())) return;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(channel.id, { name: channel.name, importance: AndroidImportance.HIGH });
  }
  for (const r of items) {
    await Notifications.scheduleNotificationAsync({
      identifier: r.key,
      content: { title: r.title, body: r.body, data: r.data },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.at, channelId: channel.id },
    });
  }
}
