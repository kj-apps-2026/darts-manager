/**
 * ホーム画面ウィジェットに渡す中身を決める、純粋な道具（ウィジェットの見た目・通信には触らない）。
 *
 * - 今日の予定の件数は、「今日」画面と同じ eventsOnDay で数える（数え方を二重に持たない）
 * - 「要確認」は、済んでいない締切のうち 期限超過・今日・3日以内のもの と、
 *   いま出ているマネージャーの声かけ（準備の確認）。済んだ・消した予定のものは入らない
 * - 並び順：期限超過 → 本日締切 → 3日以内 → その他（声かけ）
 * - 読み込めていないときは件数を null にして、0件と見せない
 */
import { checkInMoment, dueCheckIns, isOpenCheckIn } from './check-in';
import { addDays, parseLocal, startOfDay, toDateKey, toTime } from './date';
import { daysUntil, deadlineMoment } from './deadlines';
import { eventsOnDay } from './events';
import type { CalendarEvent } from './types';
import { isWeatherReading, type WeatherCondition, type WeatherState } from './weather';

/** 「3日以内」の日数（今日から3日後の終わりまで） */
export const ATTENTION_DAYS = 3;
/** 先まで作っておくウィジェットの時間割（日数）と、その最大件数 */
export const TIMELINE_DAYS = 7;
export const MAX_TIMELINE_ENTRIES = 40;

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];

/** アプリの中の行き先（既にある画面だけ） */
export const WIDGET_URLS = {
  today: 'dartsmanager://',
  review: 'dartsmanager://review',
  manager: 'dartsmanager://manager',
} as const;

export type AttentionItem = {
  id: string;
  kind: 'deadline' | 'checkIn';
  /** 0 期限超過 / 1 本日締切 / 2 3日以内 / 3 その他 */
  rank: 0 | 1 | 2 | 3;
  /** 例「期限超過」「本日締切」「明日締切」「12/22 締切」「準備の確認」 */
  label: string;
  title: string;
  /** 締切の時刻 "HH:mm"。時刻のない締切・声かけは空 */
  time: string;
  /** 並べるための締切の瞬間（ms）。ないものは null */
  dueMs: number | null;
  /** タップしたときに開く画面 */
  url: string;
};

export type WidgetWeather = {
  status: 'available' | 'stale' | 'unavailable';
  /** 背景の種類。stale・unavailable は unknown（中立の背景） */
  key: WeatherCondition | 'unknown';
  /** 例「晴れ」「天気更新待ち」「天気未取得」「位置情報オフ」 */
  label: string;
  /** 大きな天気の絵（絵文字）。ないときは空 */
  symbol: string;
  /** 例「12°」「-3°」。ないときは「—」 */
  temp: string;
  /** 例「降水40%」。今日の分が取れていなければ空 */
  rain: string;
};

/** ウィジェットに渡す中身。すべて JSON にできる値だけ */
export type WidgetProps = {
  v: 1;
  /** 例「12/19（土）」 */
  dateLabel: string;
  /** 時計（その日の 0:00 から数える）に使う、その日の始まりと終わり（ms） */
  dayStartMs: number;
  dayEndMs: number;
  /** 今日の予定の件数。読み込めていなければ null */
  eventCount: number | null;
  /** 要確認の件数。読み込めていなければ null */
  attentionCount: number | null;
  /** 優先順の上位2件 */
  items: Pick<AttentionItem, 'id' | 'kind' | 'label' | 'title' | 'time' | 'url'>[];
  weather: WidgetWeather;
  urls: typeof WIDGET_URLS;
};

/** 予定が読み込めていないとき（アプリをまだ開いていないとき）の中身 */
export function emptyWidgetProps(now: Date): WidgetProps {
  return buildWidgetProps(null, null, now);
}

function formatShortDate(d: Date): string {
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

/** いま確認すべきことを、優先順に並べる */
export function getAttentionItems(events: CalendarEvent[], now: Date): AttentionItem[] {
  const items: AttentionItem[] = [];
  const seen = new Set<string>();
  for (const event of events) {
    for (const deadline of event.deadlines ?? []) {
      if (deadline.doneAt) continue;
      const id = `${event.id}/${deadline.id}`;
      if (seen.has(id)) continue;
      const due = deadlineMoment(deadline);
      const days = daysUntil(deadline, now);
      if (!due || days === null) continue; // 日付が読めない締切は勝手に作らない
      let rank: AttentionItem['rank'];
      let label: string;
      if (due.getTime() <= now.getTime()) {
        rank = 0;
        label = '期限超過';
      } else if (days === 0) {
        rank = 1;
        label = '本日締切';
      } else if (days <= ATTENTION_DAYS) {
        rank = 2;
        label = days === 1 ? '明日締切' : `${formatShortDate(due)} 締切`;
      } else {
        continue; // 4日以上先の締切は「要確認」に入れない（確認画面には出る）
      }
      seen.add(id);
      const what = deadline.label.trim() || '締切';
      items.push({
        id,
        kind: 'deadline',
        rank,
        label,
        title: `${what}：${event.title}`,
        time: deadline.time ?? '',
        dueMs: due.getTime(),
        url: WIDGET_URLS.review,
      });
    }
  }
  for (const event of dueCheckIns(events, now)) {
    const id = `checkin/${event.id}`;
    if (seen.has(id)) continue;
    seen.add(id);
    items.push({
      id,
      kind: 'checkIn',
      rank: 3,
      label: '準備の確認',
      title: event.title,
      time: '',
      dueMs: null,
      url: WIDGET_URLS.manager,
    });
  }
  const startOf = (it: AttentionItem) => {
    if (it.dueMs !== null) return it.dueMs;
    const ev = events.find((e) => `checkin/${e.id}` === it.id);
    return parseLocal(ev?.start ?? '')?.getTime() ?? Number.MAX_SAFE_INTEGER;
  };
  return items.sort((a, b) => a.rank - b.rank || startOf(a) - startOf(b) || a.id.localeCompare(b.id));
}

/** 天気の表示。古い・取れていない天気を、いまの天気のように見せない */
export function toWidgetWeather(state: WeatherState | undefined, now: Date): WidgetWeather {
  const none: WidgetWeather = {
    status: 'unavailable',
    key: 'unknown',
    label: '天気未取得',
    symbol: '',
    temp: '—',
    rain: '',
  };
  if (!state) return none;
  if (!isWeatherReading(state)) {
    return {
      ...none,
      label: state.failed === 'permission-denied' ? '位置情報オフ' : '天気未取得',
    };
  }
  const observed = Date.parse(state.observedAt);
  const expires = Date.parse(state.expiresAt);
  if (!Number.isFinite(observed) || !Number.isFinite(expires) || !Number.isFinite(state.temperatureC)) return none;
  if (expires <= now.getTime()) return { ...none, status: 'stale', label: '天気更新待ち' };
  if (observed > now.getTime() + 30 * 60000) return none;
  const names: Record<WeatherCondition, [string, string]> = {
    clear: ['晴れ', '☀️'],
    partlyCloudy: ['晴れ時々曇り', '🌤️'],
    cloudy: ['曇り', '☁️'],
    rain: ['雨', '🌧️'],
    snow: ['雪', '🌨️'],
    thunder: ['雷雨', '⛈️'],
  };
  const known = names[state.condition];
  if (!known) return { ...none, label: '天気不明' };
  const rounded = Math.round(state.temperatureC);
  const rainOk =
    state.precipitationForDate === toDateKey(now) &&
    typeof state.precipitationChancePct === 'number' &&
    state.precipitationChancePct >= 0 &&
    state.precipitationChancePct <= 100;
  return {
    status: 'available',
    key: state.condition,
    label: known[0],
    symbol: known[1],
    temp: `${Object.is(rounded, -0) ? 0 : rounded}°`,
    rain: rainOk ? `降水${state.precipitationChancePct}%` : '',
  };
}

/**
 * ある時刻に表示するウィジェットの中身。
 * events が null（まだ読み込めていない）なら、件数は null にする。
 */
export function buildWidgetProps(
  events: CalendarEvent[] | null,
  weather: WeatherState | undefined,
  now: Date,
): WidgetProps {
  const dayStart = startOfDay(now);
  const dayEnd = new Date(dayStart.getFullYear(), dayStart.getMonth(), dayStart.getDate() + 1);
  let eventCount: number | null = null;
  let attention: AttentionItem[] | null = null;
  if (events) {
    eventCount = new Set(eventsOnDay(events, now).map((e) => e.id)).size;
    attention = getAttentionItems(events, now);
  }
  return {
    v: 1,
    dateLabel: `${now.getMonth() + 1}/${now.getDate()}（${WEEKDAYS[now.getDay()]}）`,
    dayStartMs: dayStart.getTime(),
    dayEndMs: dayEnd.getTime(),
    eventCount,
    attentionCount: attention ? attention.length : null,
    items: (attention ?? []).slice(0, 2).map(({ id, kind, label, title, time, url }) => ({
      id,
      kind,
      label,
      title,
      time,
      url,
    })),
    weather: toWidgetWeather(weather, now),
    urls: WIDGET_URLS,
  };
}

/**
 * ウィジェットの時間割。表示が変わる時刻ごとに中身を作っておく
 * （日付が変わる 0:00、締切を過ぎる瞬間、声かけが出る時刻、天気が古くなる時刻）。
 * アプリを開かない日が続いても、日付と「期限超過」は正しく切り替わる。
 */
export function buildWidgetTimeline(
  events: CalendarEvent[],
  weather: WeatherState | undefined,
  now: Date,
): { date: Date; props: WidgetProps }[] {
  const end = addDays(startOfDay(now), TIMELINE_DAYS).getTime();
  const moments = new Set<number>([now.getTime()]);
  const add = (t: number | null | undefined) => {
    if (t != null && Number.isFinite(t) && t > now.getTime() && t <= end) moments.add(t);
  };
  for (let i = 1; i <= TIMELINE_DAYS; i++) add(addDays(startOfDay(now), i).getTime());
  for (const e of events) {
    for (const d of e.deadlines ?? []) {
      if (d.doneAt) continue;
      // 締切の瞬間を過ぎたら「期限超過」に変わる
      const due = deadlineMoment(d);
      if (due) add(due.getTime() + 1000);
    }
    if (isOpenCheckIn(e, now)) {
      add(checkInMoment(e)?.getTime());
      add(parseLocal(e.start)?.getTime());
    }
  }
  if (isWeatherReading(weather ?? null)) add(Date.parse((weather as { expiresAt: string }).expiresAt));
  return [...moments]
    .sort((a, b) => a - b)
    .slice(0, MAX_TIMELINE_ENTRIES)
    .map((t) => {
      const date = new Date(t);
      return { date, props: buildWidgetProps(events, weather, date) };
    });
}

/** テスト・確認用：時刻の表示（ウィジェットではシステムの時計を使う） */
export function clockLabel(now: Date): string {
  return toTime(now);
}
