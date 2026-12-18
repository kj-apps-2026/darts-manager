import { useMemo } from 'react';

import { parseLocal } from './date';
import { getOpenDeadlines, type DeadlineItem } from './deadlines';
import { compareEvents } from './events';
import type { CalendarEvent } from './types';

export type ReviewItems = {
  /** まだ決まっていない予定（これから先のもの） */
  candidates: CalendarEvent[];
  /** 終わったが、本人がまだ確認していない予定 */
  toConfirm: CalendarEvent[];
  total: number;
};

/**
 * 「確認」画面に出すもの。企画書の「活動後にまとめて聞く」に合わせ、
 * 終わった予定は一件ずつ通知せず、ここに貯めておく。
 */
export function getReviewItems(events: CalendarEvent[], now: Date): ReviewItems {
  const t = now.getTime();
  const endOf = (e: CalendarEvent) => {
    const d = parseLocal(e.end);
    if (!d) return 0;
    // 終日予定はその日の終わりまで続くものとして扱う
    return e.allDay ? new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime() : d.getTime();
  };
  const candidates = events
    .filter((e) => e.status === 'candidate' && endOf(e) > t)
    .sort(compareEvents);
  const toConfirm = events
    .filter((e) => e.status === 'planned' && endOf(e) <= t)
    .sort((a, b) => b.start.localeCompare(a.start));
  return { candidates, toConfirm, total: candidates.length + toConfirm.length };
}

export function useReviewItems(events: CalendarEvent[]): ReviewItems {
  return useMemo(() => getReviewItems(events, new Date()), [events]);
}

/** 「確認」画面に出す、まだ済んでいない締切 */
export function useOpenDeadlines(events: CalendarEvent[]): DeadlineItem[] {
  return useMemo(() => getOpenDeadlines(events, new Date()), [events]);
}
