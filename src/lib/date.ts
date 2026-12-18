/**
 * 日付の小さな道具。予定は端末のローカル時刻で "YYYY-MM-DDTHH:mm" として持つ。
 * 外部ライブラリを使わず、テストしやすい純粋な関数だけを置く。
 */

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];

const pad = (n: number) => String(n).padStart(2, '0');

/** Date → "YYYY-MM-DD" */
export function toDateKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Date → "HH:mm" */
export function toTime(d: Date): string {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Date → "YYYY-MM-DDTHH:mm" */
export function toLocalIso(d: Date): string {
  return `${toDateKey(d)}T${toTime(d)}`;
}

/** "YYYY-MM-DD" または "YYYY-MM-DDTHH:mm" → Date（ローカル時刻）。不正なら null */
export function parseLocal(value: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/.exec(value.trim());
  if (!m) return null;
  const [, y, mo, da, h = '00', mi = '00'] = m;
  const d = new Date(Number(y), Number(mo) - 1, Number(da), Number(h), Number(mi));
  // 2月30日などの繰り上がりを不正として扱う
  if (d.getMonth() !== Number(mo) - 1 || d.getDate() !== Number(da)) return null;
  if (Number(h) > 23 || Number(mi) > 59) return null;
  return d;
}

/** "HH:mm" として正しいか */
export function isValidTime(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value.trim());
}

export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function addDays(d: Date, days: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days, d.getHours(), d.getMinutes());
}

export function addMonths(d: Date, months: number): Date {
  return new Date(d.getFullYear(), d.getMonth() + months, 1);
}

export function isSameDay(a: Date, b: Date): boolean {
  return toDateKey(a) === toDateKey(b);
}

/**
 * 月表示用の日付の並び。日曜始まりで、前後の月の日も含めて 7 の倍数日を返す。
 */
export function monthGrid(month: Date): Date[] {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const gridStart = addDays(first, -first.getDay());
  const last = new Date(month.getFullYear(), month.getMonth() + 1, 0);
  const days = last.getDate() + first.getDay();
  const weeks = Math.ceil(days / 7);
  return Array.from({ length: weeks * 7 }, (_, i) => addDays(gridStart, i));
}

/**
 * 予定 [start, end] が日 day にかかるか。終日予定は end の日を含み、
 * 時刻つき予定は end ちょうど 0:00 に終わるなら翌日を含めない。
 */
export function overlapsDay(start: string, end: string, allDay: boolean, day: Date): boolean {
  const s = parseLocal(start);
  const e = parseLocal(end);
  if (!s || !e) return false;
  const dayStart = startOfDay(day).getTime();
  const dayEnd = addDays(startOfDay(day), 1).getTime();
  if (allDay) {
    return startOfDay(s).getTime() < dayEnd && startOfDay(e).getTime() >= dayStart;
  }
  if (s.getTime() === e.getTime()) return s.getTime() >= dayStart && s.getTime() < dayEnd;
  return s.getTime() < dayEnd && e.getTime() > dayStart;
}

/** "12月18日(金)" */
export function formatDayLabel(d: Date): string {
  return `${d.getMonth() + 1}月${d.getDate()}日(${WEEKDAYS[d.getDay()]})`;
}

/** "2026年12月" */
export function formatMonthLabel(d: Date): string {
  return `${d.getFullYear()}年${d.getMonth() + 1}月`;
}

export function weekdayLabels(): string[] {
  return [...WEEKDAYS];
}

/** 予定一覧での時刻表示。"終日" / "18:00〜20:00" / "18:00〜"（終了なし） / "18:00〜12/19 10:00" */
export function formatRange(start: string, end: string, allDay: boolean): string {
  const s = parseLocal(start);
  const e = parseLocal(end);
  if (!s || !e) return '';
  if (allDay) {
    return isSameDay(s, e) ? '終日' : `終日〜${e.getMonth() + 1}/${e.getDate()}`;
  }
  if (s.getTime() === e.getTime()) return `${toTime(s)}〜`;
  if (isSameDay(s, e)) return `${toTime(s)}〜${toTime(e)}`;
  return `${toTime(s)}〜${e.getMonth() + 1}/${e.getDate()} ${toTime(e)}`;
}

/**
 * 開始を動かしたとき、終了も同じだけ動かして予定の長さを保つ（よくあるカレンダーの動き）。
 * どれかが読めないときは終了をそのまま返す。
 */
export function shiftEnd(oldStart: string, newStart: string, end: string): string {
  const a = parseLocal(oldStart);
  const b = parseLocal(newStart);
  const e = parseLocal(end);
  if (!a || !b || !e) return end;
  return toLocalIso(new Date(e.getTime() + (b.getTime() - a.getTime())));
}
