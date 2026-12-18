/**
 * 「マネージャーからの声かけ」を決める、純粋な道具（画面や通知の仕組みには触らない）。
 *
 * 予定を保存すると、サーバーの AI が「この予定は前もって決めること・準備がいるか」を判断し、
 * いるなら声かけの文（例「映画館と観る作品は決まりましたか？」）と、調べるときの検索語を作る。
 * 声かけは予定の 7 日前の朝 10 時にお知らせし、マネージャー画面にも出す。
 * サーバー（server/）からも読み込まれるので、React などは使わない。
 */
import { parseLocal } from './date';
import { quoteInPage } from './web-lookup';
import type { CalendarEvent } from './types';

/** 連絡の文面案。to は相手の名前（予定に書いてある人だけ）。わからなければ null */
export type MessageDraft = { to: string | null; text: string };

/** 声かけを開いたときに Web で見つけた候補（映画館の上映スケジュール、お店、宿など） */
export type AssistOption = {
  /** 例「109シネマズ川崎」 */
  label: string;
  /** 例「12/25 18:30〜 ○○（字幕）」。ページに書いてあることだけ */
  detail: string;
  /** そのページ（予約や上映スケジュールのページ）。開くと本人が予約できる */
  url: string;
  sourceTitle: string;
  /** ページにそのまま書いてあった文（本当に書いてあるかの確かめに使う） */
  quote: string;
};

export type Assist = {
  options: AssistOption[];
  /** 読んだページ */
  sources: { title: string; url: string }[];
  note: string | null;
  /** 調べた日時（ISO）。同じ声かけで何度も調べて無料枠を使わないように */
  fetchedAt: string;
};

export type CheckIn = {
  /** どの内容の予定に対して作った声かけか（予定を直したら作り直す） */
  basis: string;
  /** 前もって決めること・準備があるか */
  needed: boolean;
  /** マネージャーの声かけ。needed が false なら null */
  question: string | null;
  /** 調べるときの検索語。Web で調べても役に立たないときは null */
  searchQuery: string | null;
  drafts: MessageDraft[];
  madeAt: string;
  /** 本人が「決まった」を押した */
  answeredAt?: string;
  /** 本人が「この声かけはいらない」を押した */
  dismissedAt?: string;
  assist?: Assist;
};

/** 予定の何日前に声をかけるか */
export const CHECK_IN_DAYS_BEFORE = 7;
export const CHECK_IN_HOUR = 10;
/** 声かけのお知らせを予約する最大数（締切のお知らせと合わせて iPhone の上限 64 件に収める） */
export const MAX_CHECK_IN_NOTIFICATIONS = 4;
/** お知らせの名前の頭につける文字。締切のお知らせと見分けて、自分のものだけ消すため */
export const CHECK_IN_PREFIX = 'checkin/';

/** 声かけの判断に使う予定の中身。ここが変わったら作り直す */
export function checkInBasis(e: Pick<CalendarEvent, 'title' | 'start' | 'location' | 'memo'>): string {
  return JSON.stringify([e.title.trim(), e.start, e.location?.trim() ?? '', e.memo?.trim() ?? '']);
}

/** まだ声かけを判断していない（または予定が直された）これからの予定か */
export function needsCheckInJudgement(e: CalendarEvent, now: Date): boolean {
  if (e.status === 'done' || !e.title.trim()) return false;
  const start = parseLocal(e.start);
  if (!start || start.getTime() <= now.getTime()) return false;
  return !e.checkIn || e.checkIn.basis !== checkInBasis(e);
}

/** 声かけの日時。予定の 7 日前の 10:00 */
export function checkInMoment(e: Pick<CalendarEvent, 'start'>): Date | null {
  const start = parseLocal(e.start);
  if (!start) return null;
  return new Date(start.getFullYear(), start.getMonth(), start.getDate() - CHECK_IN_DAYS_BEFORE, CHECK_IN_HOUR, 0);
}

/** 本人がまだ答えていない、生きている声かけか（予定の中身が変わっていたら古いので出さない） */
export function isOpenCheckIn(e: CalendarEvent, now: Date): boolean {
  const c = e.checkIn;
  if (!c || !c.needed || !c.question || c.answeredAt || c.dismissedAt) return false;
  if (c.basis !== checkInBasis(e) || e.status === 'done') return false;
  const start = parseLocal(e.start);
  return !!start && start.getTime() > now.getTime();
}

/** マネージャー画面に出す声かけ。声かけの日時を過ぎた、答えていないもの。予定の近い順 */
export function dueCheckIns(events: CalendarEvent[], now: Date): CalendarEvent[] {
  return events
    .filter((e) => {
      if (!isOpenCheckIn(e, now)) return false;
      const at = checkInMoment(e);
      return !!at && at.getTime() <= now.getTime();
    })
    .sort((a, b) => a.start.localeCompare(b.start));
}

export type CheckInNotification = { key: string; eventId: string; at: Date; title: string; body: string };

/** 予約する声かけのお知らせ。声かけの日時がまだ来ていないものだけ（過ぎたものは画面に出す） */
export function planCheckInNotifications(events: CalendarEvent[], now: Date): CheckInNotification[] {
  const list: CheckInNotification[] = [];
  for (const e of events) {
    if (!isOpenCheckIn(e, now)) continue;
    const at = checkInMoment(e);
    if (!at || at.getTime() <= now.getTime()) continue;
    list.push({ key: `${CHECK_IN_PREFIX}${e.id}`, eventId: e.id, at, title: 'マネージャーより', body: e.checkIn!.question! });
  }
  return list.sort((a, b) => a.at.getTime() - b.at.getTime()).slice(0, MAX_CHECK_IN_NOTIFICATIONS);
}

/** サーバーが返す、声かけの判断 */
export type CheckInJudgement = {
  needed: boolean;
  question: string | null;
  searchQuery: string | null;
  drafts: MessageDraft[];
};

export function isCheckInJudgement(v: unknown): v is CheckInJudgement {
  if (!v || typeof v !== 'object') return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.needed === 'boolean' &&
    (o.question === null || typeof o.question === 'string') &&
    (o.searchQuery === null || typeof o.searchQuery === 'string') &&
    Array.isArray(o.drafts) &&
    o.drafts.every(
      (d) => d && typeof d === 'object' && typeof (d as MessageDraft).text === 'string',
    )
  );
}

/** AI の判断を、予定に付ける声かけにする。判断がおかしければ「声かけなし」にする */
export function toCheckIn(e: CalendarEvent, j: CheckInJudgement, now: Date): CheckIn {
  const question = j.question?.trim() || null;
  const needed = j.needed && !!question;
  return {
    basis: checkInBasis(e),
    needed,
    question: needed ? question : null,
    searchQuery: needed ? j.searchQuery?.trim() || null : null,
    drafts: needed ? j.drafts.filter((d) => d.text.trim()).slice(0, 2) : [],
    madeAt: now.toISOString(),
  };
}

/** ページにない文を根拠にした候補、ページの URL が違う候補、重なりを捨てる */
export function keepVerifiedOptions(options: AssistOption[], pages: Map<string, string>): AssistOption[] {
  const seen = new Set<string>();
  return options.filter((o) => {
    const page = pages.get(o.url);
    if (!page || !o.label.trim() || !quoteInPage(o.quote, page)) return false;
    const key = `${o.label.trim()}/${o.detail.trim()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function isAssist(v: unknown): v is Omit<Assist, 'fetchedAt'> {
  if (!v || typeof v !== 'object') return false;
  const o = v as Record<string, unknown>;
  return Array.isArray(o.options) && Array.isArray(o.sources) && (o.note === null || typeof o.note === 'string');
}

/** LINE の「送る相手を選ぶ」画面を開く URL。本人が相手を選んで送る */
export function lineShareUrl(text: string): string {
  return `https://line.me/R/share?text=${encodeURIComponent(text)}`;
}
