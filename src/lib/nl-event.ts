/**
 * 文字入力（自然言語）から予定を作るための、純粋な道具。
 * アプリ（結果を予定の形に直す）とサーバー（AI に渡す指示文を作る）の両方から使う。
 * 外部ライブラリを使わないので、node:test でそのまま試せる。
 */
import { Categories } from './categories';
import { isValidTime, parseLocal, toLocalIso } from './date';
import { newDeadline } from './deadlines';
import type { CategoryId, Deadline, EventInput } from './types';

/** AI が返す締切の形 */
export type ParsedDeadline = {
  /** 何の締切か。例「申込締切」「エントリー締切」「分担金の支払い」 */
  label: string;
  /** "YYYY-MM-DD" */
  date: string;
  /** "HH:mm"。書かれていなければ null */
  time: string | null;
};

/** AI が返す形。キー名は KJ さんの指定どおり（snake_case）。 */
export type ParsedEvent = {
  title: string;
  /** ISO 8601、時差つき。例 "2026-12-23T10:00:00+09:00" */
  start_datetime: string;
  /** ISO 8601、時差つき。start_datetime 以降。終わりが書かれていなければ null */
  end_datetime: string | null;
  /** 場所がなければ null */
  location: string | null;
  /** 時刻のない予定（例「明日 静岡大会」）なら true */
  all_day: boolean;
  /** 予定の種類の推測 */
  category: CategoryId;
  /** 文に書かれた締切。なければ空の配列（締切に対応する前のサーバーは返さない） */
  deadlines?: ParsedDeadline[];
};

export const CATEGORY_IDS = Categories.map((c) => c.id) as [CategoryId, ...CategoryId[]];

export const MAX_TEXT_LENGTH = 500;

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];
const pad = (n: number) => String(n).padStart(2, '0');

type Wall = { y: number; mo: number; d: number; h: number; mi: number; wd: number };

/** ある瞬間が、その時間帯（例 Asia/Tokyo）で何年何月何日何時何分か */
function wallClock(at: Date, timeZone: string): Wall {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(at);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const y = get('year');
  const mo = get('month');
  const d = get('day');
  return { y, mo, d, h: get('hour'), mi: get('minute'), wd: new Date(Date.UTC(y, mo - 1, d)).getUTCDay() };
}

/** その時間帯の UTC からの時差。例 "+09:00" */
export function utcOffset(at: Date, timeZone: string): string {
  const w = wallClock(at, timeZone);
  const asUtc = Date.UTC(w.y, w.mo - 1, w.d, w.h, w.mi);
  const minutes = Math.round((asUtc - Math.floor(at.getTime() / 60000) * 60000) / 60000);
  const sign = minutes < 0 ? '-' : '+';
  const abs = Math.abs(minutes);
  return `${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

/** AI への指示（毎回同じ部分）。日付の決まりや既定値をここに書く。 */
export const SYSTEM_PROMPT = `あなたはカレンダーアプリの入力欄に書かれた日本語の文から、予定を1件取り出す係です。
文を読み、指定の JSON の形だけを返してください。

決まり:
- 日付は、入力と一緒に渡す「基準日時」と「日付の早見表」から決めます。自分で曜日を計算せず、必ず早見表を見てください。
- 「今日」「明日」「明後日」は基準日の0日・1日・2日後です。
- 週は月曜始まりです。「今週」「来週」「再来週」は早見表の週の欄に従います。「水曜」「金曜」のように週の指定がなければ、基準日以降で最も近いその曜日です（基準日がその曜日なら基準日）。
- 年のない日付（例「1/5」）が基準日より前なら、翌年とみなします。
- 時刻は24時間制で考えます。「夜7時」「19時」は19:00、「朝9時」は9:00、「昼」は12:00、「夕方」だけなら17:00 です。
- 終了は、長さ（例「2時間」）か終わりの時刻（例「〜12時」）が書かれているときだけ入れます。書かれていなければ end_datetime は null にします。自分で長さを決めてはいけません。
- 時刻がまったく書かれていなければ all_day を true にし、start_datetime はその日の 00:00 にします。複数日（例「1/10〜1/12」）なら end_datetime を最終日の 00:00 にし、1日だけなら null にします。
- start_datetime と end_datetime（null でないとき）は "YYYY-MM-DDTHH:mm:ss" に基準日時と同じ時差（例 +09:00）を付けた ISO 8601 で書きます。
- title は予定の名前を短く書きます。日付・時刻・長さ・場所の言葉は title に入れません（例「来週水曜の10時から2時間、オンラインで定例MTG」→「定例MTG」）。一緒にいる人の名前は title に残します（例「明日19時からエリサとこはくと横浜で食事」→「エリサとこはくと食事」）。title には入力にない言葉を足しません。
- location は場所・会場・店名・「オンライン」などです。書かれていなければ null にします。
- category は次から最も近いものを選びます: tournament=ダーツの大会・試合, appearance=店舗出演・ゲスト・イベント出演, practice=練習, travel=移動・宿泊・遠征, work=仕事・会議・打ち合わせ, private=通院・用事など私用, play=遊び・飲み会・食事, event=催事・展示会・お祭り。迷ったら work か private にします。
- deadlines には、文に書かれた締切（申込・エントリー・応募・支払い・提出などの期限）だけを入れます。例「申込締切12/25」→ {"label":"申込締切","date":"2026-12-25","time":null}。「12/25 18時まで」なら time は "18:00" です。label は文の言葉を短く使い、締切という言葉がなければ「申込締切」のように補います。締切が書かれていなければ空の配列 [] にします。自分で締切を考えて足してはいけません。締切の日付は予定の日付ではないので、start_datetime には使いません。
- 文が予定に見えなくても、できるだけ予定として読み取ります。`;

/**
 * AI への指示（毎回変わる部分）。基準日時と、前後の日付と曜日の早見表を付ける。
 * 早見表があると「来週水曜」のような言い方の日付間違いが減る。
 */
export function buildUserPrompt(text: string, now: Date, timeZone: string): string {
  const w = wallClock(now, timeZone);
  const offset = utcOffset(now, timeZone);
  // 基準日を含む週の月曜（UTC の暦の上で計算し、時間帯の影響を受けないようにする）
  const base = Date.UTC(w.y, w.mo - 1, w.d);
  const monday = base - ((w.wd + 6) % 7) * 86400000;
  const weekNames = ['先週', '今週', '来週', '再来週', '3週間後', '4週間後'];
  const lines: string[] = [];
  for (let week = -1; week <= 4; week++) {
    const days: string[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(monday + (week * 7 + i) * 86400000);
      const key = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
      days.push(`${key}(${WEEKDAYS[d.getUTCDay()]})`);
    }
    lines.push(`${weekNames[week + 1]}: ${days.join(' ')}`);
  }
  const nowText = `${w.y}-${pad(w.mo)}-${pad(w.d)}T${pad(w.h)}:${pad(w.mi)}:00${offset}`;
  return `基準日時: ${nowText}（${WEEKDAYS[w.wd]}曜日、時間帯 ${timeZone}）

日付の早見表（月曜始まり）:
${lines.join('\n')}

入力:
${text.trim()}`;
}

/** 時差つき ISO 8601 → この端末のローカル時刻の "YYYY-MM-DDTHH:mm"。読めなければ null */
function toDeviceLocal(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(value.trim())) return null;
  const d = new Date(value.trim());
  return Number.isNaN(d.getTime()) ? null : toLocalIso(d);
}

/**
 * AI の結果を、アプリの予定の形（EventInput）に直す。
 * 読めない値があれば errors に日本語で入れる（そのときは画面で直してもらう）。
 */
export function toEventInput(parsed: ParsedEvent): { input: EventInput; errors: string[] } {
  const errors: string[] = [];
  const category = CATEGORY_IDS.includes(parsed.category) ? parsed.category : 'private';
  let start: string | null;
  let end: string | null;
  if (parsed.all_day) {
    // 終日はその日付のまま使う（時差で日付がずれないように）
    const day = (s: string) => (parseLocal(s.slice(0, 10)) ? `${s.slice(0, 10)}T00:00` : null);
    start = day(parsed.start_datetime);
    end = parsed.end_datetime === null ? null : day(parsed.end_datetime);
  } else {
    start = toDeviceLocal(parsed.start_datetime);
    end = parsed.end_datetime === null ? null : toDeviceLocal(parsed.end_datetime);
  }
  if (!start) errors.push('開始の日時を読み取れませんでした');
  if (parsed.end_datetime !== null && !end) errors.push('終了の日時を読み取れませんでした');
  const s = start ?? toLocalIso(new Date());
  // 終了が書かれていないときは開始と同じにする（＝終了時刻なし。表示は「19:00〜」）
  let e = end ?? s;
  if (e < s) {
    errors.push('終了が開始より前だったので、開始に合わせました');
    e = s;
  }
  const deadlines: Deadline[] = [];
  for (const d of parsed.deadlines ?? []) {
    const date = d.date?.slice(0, 10) ?? '';
    if (!parseLocal(date)) {
      errors.push('締切の日付を読み取れませんでした');
      continue;
    }
    const time = d.time && isValidTime(d.time) ? d.time : undefined;
    deadlines.push(newDeadline(date, d.label?.trim() || '締切', time));
  }
  return {
    input: {
      title: parsed.title.trim(),
      categoryId: category,
      status: 'planned',
      allDay: parsed.all_day,
      start: s,
      end: e,
      location: parsed.location?.trim() || undefined,
      ...(deadlines.length ? { deadlines } : {}),
    },
    errors,
  };
}

/** サーバーの答えが ParsedEvent の形かを確かめる（通信の途中で壊れていないか） */
export function isParsedEvent(v: unknown): v is ParsedEvent {
  if (!v || typeof v !== 'object') return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.title === 'string' &&
    typeof o.start_datetime === 'string' &&
    (o.end_datetime === null || typeof o.end_datetime === 'string') &&
    (o.location === null || typeof o.location === 'string') &&
    typeof o.all_day === 'boolean' &&
    typeof o.category === 'string' &&
    // 締切に対応する前のサーバーは deadlines を返さないので、なくてもよい
    (o.deadlines === undefined || (Array.isArray(o.deadlines) && o.deadlines.every(isParsedDeadline)))
  );
}

function isParsedDeadline(v: unknown): v is ParsedDeadline {
  if (!v || typeof v !== 'object') return false;
  const o = v as Record<string, unknown>;
  return typeof o.label === 'string' && typeof o.date === 'string' && (o.time === null || typeof o.time === 'string');
}
