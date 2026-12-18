/**
 * マネージャー画面の会話の、アプリとサーバーで共通の部分（純粋な道具）。
 * 外部ライブラリを使わないので、node:test でそのまま試せる。
 */
import { Categories } from './categories';
import { formatRange, parseLocal } from './date';
import { formatDeadlineDate } from './deadlines';
import type { CalendarEvent } from './types';

export type ChatRole = 'user' | 'manager';

export type ChatMessage = {
  id: string;
  role: ChatRole;
  text: string;
  /** 送った日時（ISO） */
  at: string;
  /** マネージャーが Web で調べて答えたときの出どころ */
  sources?: { title: string; url: string }[];
  /** マネージャーが「予定に入れましょうか」と出した、予定の文（押すと追加画面に入る） */
  eventText?: string;
  /** うまく答えられなかったときのお知らせ（AI には送らない） */
  failed?: boolean;
};

/** サーバーへ送る会話の長さ（長いほど AI の無料枠を使う） */
export const CHAT_HISTORY_LIMIT = 12;
export const MAX_CHAT_TEXT = 1000;
/** AI に見せる予定の範囲（今日から何日先まで） */
export const CONTEXT_DAYS = 60;
const MAX_CONTEXT_EVENTS = 60;

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];

/**
 * AI に渡す「この人の予定」。昨日から CONTEXT_DAYS 日先まで、近い順。
 * 例「12/25(金) 終日 エリサと映画 [遊び] 場所:横浜 / 声かけ中:映画館と作品は決まりましたか？」
 */
export function eventsContext(events: CalendarEvent[], now: Date): string {
  const from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).getTime();
  const to = new Date(now.getFullYear(), now.getMonth(), now.getDate() + CONTEXT_DAYS).getTime();
  const lines = events
    .map((e) => ({ e, start: parseLocal(e.start) }))
    .filter(({ start }) => start && start.getTime() >= from && start.getTime() < to)
    .sort((a, b) => a.e.start.localeCompare(b.e.start))
    .slice(0, MAX_CONTEXT_EVENTS)
    .map(({ e, start }) => {
      const day = `${start!.getMonth() + 1}/${start!.getDate()}(${WEEKDAYS[start!.getDay()]})`;
      const category = Categories.find((c) => c.id === e.categoryId)?.label ?? e.categoryId;
      const parts = [`${day} ${formatRange(e.start, e.end, e.allDay)} ${e.title} [${category}]`];
      if (e.status === 'candidate') parts.push('（候補・未決定）');
      if (e.location) parts.push(`場所:${e.location}`);
      if (e.memo) parts.push(`メモ:${e.memo.replace(/\s+/g, ' ').slice(0, 120)}`);
      for (const d of e.deadlines ?? []) {
        if (!d.doneAt) parts.push(`${d.label}:${formatDeadlineDate(d)}まで`);
      }
      const c = e.checkIn;
      if (c?.needed && c.question && !c.answeredAt && !c.dismissedAt) parts.push(`/ 声かけ中:${c.question}`);
      return parts.join(' ');
    });
  return lines.length ? lines.join('\n') : '（予定はありません）';
}

/** サーバーへ送る会話。最後の CHAT_HISTORY_LIMIT 件だけ */
export function historyForServer(messages: ChatMessage[]): { role: ChatRole; text: string }[] {
  return messages
    .filter((m) => !m.failed)
    .slice(-CHAT_HISTORY_LIMIT)
    .map((m) => ({ role: m.role, text: m.text.slice(0, MAX_CHAT_TEXT) }));
}

export type ChatReply = {
  reply: string;
  sources: { title: string; url: string }[];
  /** 「予定に入れて」と言われたときの予定の文。なければ null */
  eventText: string | null;
};

export function isChatReply(v: unknown): v is ChatReply {
  if (!v || typeof v !== 'object') return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.reply === 'string' && Array.isArray(o.sources) && (o.eventText === null || typeof o.eventText === 'string')
  );
}
