import { overlapsDay, parseLocal } from './date';
import type { CalendarEvent, EventInput } from './types';

/** 終日予定を先に、その後は開始時刻順に並べる */
export function compareEvents(a: CalendarEvent, b: CalendarEvent): number {
  if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
  return a.start.localeCompare(b.start) || a.title.localeCompare(b.title);
}

export function eventsOnDay(events: CalendarEvent[], day: Date): CalendarEvent[] {
  return events.filter((e) => overlapsDay(e.start, e.end, e.allDay, day)).sort(compareEvents);
}

/** 入力の誤りを日本語で返す。問題がなければ空配列 */
export function validateEvent(input: EventInput): string[] {
  const errors: string[] = [];
  if (!input.title.trim()) errors.push('タイトルを入れてください');
  const s = parseLocal(input.start);
  const e = parseLocal(input.end);
  if (!s) errors.push('開始の日時が正しくありません');
  if (!e) errors.push('終了の日時が正しくありません');
  if (s && e && e.getTime() < s.getTime()) errors.push('終了は開始より後にしてください');
  return errors;
}

export function newId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
