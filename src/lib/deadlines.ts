/**
 * 締切のお知らせを決める、純粋な道具（画面や通知の仕組みには触らない）。
 * どの締切を、いつ、どんな文でお知らせするかをここで決め、node:test で確かめる。
 * サーバー（server/）からも nl-event.ts 経由で読み込まれるので、React などは使わない。
 */
import { isValidTime, parseLocal } from './date';
import { newId } from './events';
import type { CalendarEvent, Deadline } from './types';

/** お知らせする時刻。締切の何日前の何時か */
export const REMINDER_PLAN: { daysBefore: number; hour: number; minute: number }[] = [
  { daysBefore: 3, hour: 9, minute: 0 },
  { daysBefore: 1, hour: 9, minute: 0 },
  { daysBefore: 0, hour: 8, minute: 0 },
];

/** iPhone は予約できるお知らせが 64 件までなので、少し余裕を残す */
export const MAX_SCHEDULED = 60;

/** 「もうすぐ」とみなす日数（確認画面に出す範囲） */
export const UPCOMING_DAYS = 14;

/** 締切の瞬間。時刻がなければその日の終わり（23:59） */
export function deadlineMoment(d: Pick<Deadline, 'date' | 'time'>): Date | null {
  const day = parseLocal(d.date);
  if (!day) return null;
  if (d.time && isValidTime(d.time)) {
    const [h, m] = d.time.split(':').map(Number);
    return new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m);
  }
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), 23, 59);
}

/** 締切まであと何日か（暦の日で数える。今日なら 0、過ぎていればマイナス） */
export function daysUntil(d: Pick<Deadline, 'date'>, now: Date): number | null {
  const day = parseLocal(d.date);
  if (!day) return null;
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const target = Date.UTC(day.getFullYear(), day.getMonth(), day.getDate());
  return Math.round((target - today) / 86400000);
}

/** 「あと3日」「明日」「今日」「2日過ぎ」 */
export function formatDaysLeft(days: number): string {
  if (days === 0) return '今日';
  if (days === 1) return '明日';
  if (days > 1) return `あと${days}日`;
  return `${-days}日過ぎ`;
}

/** 締切日の表示。例 "12/25(金)" や "12/25(金) 18:00" */
export function formatDeadlineDate(d: Pick<Deadline, 'date' | 'time'>): string {
  const day = parseLocal(d.date);
  if (!day) return d.date;
  const wd = ['日', '月', '火', '水', '木', '金', '土'][day.getDay()];
  return `${day.getMonth() + 1}/${day.getDate()}(${wd})${d.time ? ` ${d.time}` : ''}`;
}

export type DeadlineItem = { event: CalendarEvent; deadline: Deadline; days: number };

/**
 * 「確認」画面に出す、まだ済んでいない締切。過ぎたものも、済ませるまで残す。
 * 近い順に並べる。
 */
export function getOpenDeadlines(events: CalendarEvent[], now: Date, withinDays = UPCOMING_DAYS): DeadlineItem[] {
  const items: DeadlineItem[] = [];
  for (const event of events) {
    for (const deadline of event.deadlines ?? []) {
      if (deadline.doneAt) continue;
      const days = daysUntil(deadline, now);
      if (days === null || days > withinDays) continue;
      items.push({ event, deadline, days });
    }
  }
  return items.sort(
    (a, b) =>
      a.deadline.date.localeCompare(b.deadline.date) ||
      (a.deadline.time ?? '99:99').localeCompare(b.deadline.time ?? '99:99'),
  );
}

export type Reminder = {
  /** 同じお知らせを見分ける名前（予約のやり直しに使う） */
  key: string;
  eventId: string;
  deadlineId: string;
  at: Date;
  title: string;
  body: string;
};

/** ある締切のお知らせ文 */
function reminderText(event: CalendarEvent, deadline: Deadline, daysBefore: number): { title: string; body: string } {
  const label = deadline.label.trim() || '締切';
  const when = daysBefore === 0 ? '今日' : daysBefore === 1 ? '明日' : `${daysBefore}日後`;
  return {
    title: `${label}は${when}です`,
    body: `${event.title}（${formatDeadlineDate(deadline)}まで）。済んだらアプリで「済んだ」を押してください`,
  };
}

/**
 * 予約するお知らせの一覧。済んだ締切・過ぎた時刻は入れない。
 * 締切の時刻がお知らせの時刻より早いとき（例 当日 7:00 締切）は、当日のお知らせを締切の1時間前にする。
 * 近い順に MAX_SCHEDULED 件まで。
 */
export function planReminders(events: CalendarEvent[], now: Date): Reminder[] {
  const reminders: Reminder[] = [];
  for (const event of events) {
    for (const deadline of event.deadlines ?? []) {
      if (deadline.doneAt) continue;
      const due = deadlineMoment(deadline);
      if (!due || due.getTime() <= now.getTime()) continue;
      const seen = new Set<number>();
      for (const plan of REMINDER_PLAN) {
        let at = new Date(due.getFullYear(), due.getMonth(), due.getDate() - plan.daysBefore, plan.hour, plan.minute);
        if (at.getTime() >= due.getTime()) at = new Date(due.getTime() - 3600000);
        if (at.getTime() <= now.getTime() || seen.has(at.getTime())) continue;
        seen.add(at.getTime());
        reminders.push({
          key: `${event.id}/${deadline.id}/${plan.daysBefore}`,
          eventId: event.id,
          deadlineId: deadline.id,
          at,
          ...reminderText(event, deadline, plan.daysBefore),
        });
      }
    }
  }
  return reminders.sort((a, b) => a.at.getTime() - b.at.getTime()).slice(0, MAX_SCHEDULED);
}

/** 締切を「済んだ」にした（または戻した）予定の締切一覧 */
export function setDeadlineDone(deadlines: Deadline[], id: string, done: boolean, now: Date): Deadline[] {
  return deadlines.map((d) => (d.id === id ? { ...d, doneAt: done ? now.toISOString() : undefined } : d));
}

/** 新しい締切。label が空なら「申込締切」 */
export function newDeadline(date: string, label = '申込締切', time?: string): Deadline {
  return { id: newId(), label, date, ...(time ? { time } : {}) };
}

