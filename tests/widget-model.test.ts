/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { checkInBasis, type CheckIn } from '../src/lib/check-in';
import { setDeadlineDone } from '../src/lib/deadlines';
import type { CalendarEvent, Deadline } from '../src/lib/types';
import type { WeatherReading } from '../src/lib/weather';
import {
  buildWidgetProps,
  buildWidgetTimeline,
  emptyWidgetProps,
  getAttentionItems,
  MAX_TIMELINE_ENTRIES,
  toWidgetWeather,
  WIDGET_URLS,
} from '../src/lib/widget-model';

const ev = (over: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id: 'e1',
  title: '練習',
  categoryId: 'practice',
  status: 'planned',
  allDay: false,
  start: '2026-12-19T10:00',
  end: '2026-12-19T11:00',
  createdAt: '',
  updatedAt: '',
  ...over,
});
const dl = (id: string, date: string, time?: string, over: Partial<Deadline> = {}): Deadline => ({
  id,
  label: '申込締切',
  date,
  ...(time ? { time } : {}),
  ...over,
});
// 2026/12/19(土) 01:10（端末のローカル時刻）
const now = new Date(2026, 11, 19, 1, 10);

describe('date label and clock range', () => {
  it('shows the local date and weekday, and the day range for the clock', () => {
    const p = buildWidgetProps([], null, now);
    assert.equal(p.dateLabel, '12/19（土）');
    assert.equal(p.dayStartMs, new Date(2026, 11, 19).getTime());
    assert.equal(p.dayEndMs, new Date(2026, 11, 20).getTime());
  });
  it('rolls over at midnight, month end and year end', () => {
    assert.equal(buildWidgetProps([], null, new Date(2026, 11, 20, 0, 0)).dateLabel, '12/20（日）');
    assert.equal(buildWidgetProps([], null, new Date(2026, 11, 31, 23, 59)).dateLabel, '12/31（木）');
    assert.equal(buildWidgetProps([], null, new Date(2027, 0, 1, 0, 0)).dateLabel, '1/1（金）');
    assert.equal(buildWidgetProps([], null, new Date(2027, 1, 28, 12, 0)).dateLabel, '2/28（日）');
    assert.equal(buildWidgetProps([], null, new Date(2027, 2, 1, 0, 0)).dateLabel, '3/1（月）');
  });
});

describe('today event count (same rule as the 今日 screen)', () => {
  it('counts events that touch today once, including all-day and overnight', () => {
    const events = [
      ev({ id: 'a' }),
      ev({
        id: 'overnight',
        start: '2026-12-18T23:00',
        end: '2026-12-19T01:00',
      }),
      ev({
        id: 'ends-midnight',
        start: '2026-12-18T20:00',
        end: '2026-12-19T00:00',
      }),
      ev({
        id: 'allday',
        allDay: true,
        start: '2026-12-19T00:00',
        end: '2026-12-19T00:00',
      }),
      ev({
        id: 'multi',
        allDay: true,
        start: '2026-12-17T00:00',
        end: '2026-12-21T00:00',
      }),
      ev({
        id: 'tomorrow',
        start: '2026-12-20T10:00',
        end: '2026-12-20T11:00',
      }),
      ev({ id: 'a' }), // 同じ id は1件
    ];
    assert.equal(buildWidgetProps(events, null, now).eventCount, 4);
  });
  it('shows "not loaded" instead of 0 before the store is loaded', () => {
    const p = emptyWidgetProps(now);
    assert.equal(p.eventCount, null);
    assert.equal(p.attentionCount, null);
    assert.deepEqual(p.items, []);
    const loaded = buildWidgetProps([], null, now);
    assert.equal(loaded.eventCount, 0);
    assert.equal(loaded.attentionCount, 0);
  });
});

describe('attention items', () => {
  const events = [
    ev({
      id: 'cup',
      title: 'ダーツ大会',
      start: '2027-01-10T10:00',
      end: '2027-01-10T18:00',
      deadlines: [
        dl('overdue', '2026-12-18', '23:59'),
        dl('today', '2026-12-19', '23:59'),
        dl('third', '2026-12-22'),
        dl('fourth', '2026-12-23', '00:00'),
        dl('done', '2026-12-18', undefined, {
          doneAt: '2026-12-18T10:00:00.000Z',
        }),
        dl('bad', '2026-02-30'),
      ],
    }),
  ];
  it('orders overdue → today → within 3 days, and drops 4+ days, done and unreadable dates', () => {
    const items = getAttentionItems(events, now);
    assert.deepEqual(
      items.map((i) => i.id),
      ['cup/overdue', 'cup/today', 'cup/third'],
    );
    assert.deepEqual(
      items.map((i) => i.label),
      ['期限超過', '本日締切', '12/22 締切'],
    );
    assert.equal(items[0].title, '申込締切：ダーツ大会');
    assert.equal(items[0].url, WIDGET_URLS.review);
  });
  it('says 明日締切 for tomorrow', () => {
    const items = getAttentionItems([ev({ deadlines: [dl('t', '2026-12-20', '18:00')] })], now);
    assert.equal(items[0].label, '明日締切');
    assert.equal(items[0].time, '18:00');
  });
  it('keeps an overdue deadline on later days until it is marked done, then shows the next one', () => {
    const later = new Date(2026, 11, 25, 9, 0);
    let list = [
      ev({
        deadlines: [dl('a', '2026-12-18', '12:00'), dl('b', '2026-12-26')],
      }),
    ];
    let p = buildWidgetProps(list, null, later);
    assert.equal(p.attentionCount, 2);
    assert.equal(p.items[0].label, '期限超過');
    list = [
      {
        ...list[0],
        deadlines: setDeadlineDone(list[0].deadlines!, 'a', true, later),
      },
    ];
    p = buildWidgetProps(list, null, later);
    assert.equal(p.attentionCount, 1);
    assert.equal(p.items[0].id, 'e1/b');
    assert.equal(p.items[0].label, '明日締切');
  });
  it('becomes 期限超過 right after the deadline time passes on the same day', () => {
    const list = [ev({ deadlines: [dl('a', '2026-12-19', '12:00')] })];
    assert.equal(getAttentionItems(list, new Date(2026, 11, 19, 11, 59))[0].label, '本日締切');
    assert.equal(getAttentionItems(list, new Date(2026, 11, 19, 12, 0))[0].label, '期限超過');
  });
  it('adds open manager check-ins after deadlines, linking to the アリエス tab', () => {
    const movie = ev({
      id: 'movie',
      title: '横浜で映画',
      start: '2026-12-25T18:00',
      end: '2026-12-25T21:00',
    });
    const checkIn: CheckIn = {
      basis: checkInBasis(movie),
      needed: true,
      question: '映画館と観る作品は決まりましたか？',
      searchQuery: null,
      drafts: [],
      madeAt: '',
    };
    const list = [{ ...movie, checkIn }, ...events];
    const items = getAttentionItems(list, now);
    assert.equal(items.length, 4);
    assert.equal(items[3].id, 'checkin/movie');
    assert.equal(items[3].label, '準備の確認');
    assert.equal(items[3].url, WIDGET_URLS.manager);
    const answered = [{ ...movie, checkIn: { ...checkIn, answeredAt: 'x' } }];
    assert.equal(getAttentionItems(answered, now).length, 0);
  });
  it('gives the top 2 to the widget and counts the rest', () => {
    const p = buildWidgetProps(events, null, now);
    assert.equal(p.attentionCount, 3);
    assert.equal(p.items.length, 2);
  });
  it('removes items of a deleted event', () => {
    assert.equal(buildWidgetProps([], null, now).attentionCount, 0);
  });
});

describe('weather display', () => {
  const reading = (over: Partial<WeatherReading> = {}): WeatherReading => ({
    provider: 'open-meteo',
    condition: 'snow',
    temperatureC: -12.4,
    precipitationChancePct: 80,
    precipitationForDate: '2026-12-19',
    observedAt: new Date(2026, 11, 19, 1, 0).toISOString(),
    expiresAt: new Date(2026, 11, 19, 3, 0).toISOString(),
    ...over,
  });
  it('shows condition, signed temperature and today’s rain chance', () => {
    const w = toWidgetWeather(reading(), now);
    assert.deepEqual(w, {
      status: 'available',
      key: 'snow',
      label: '雪',
      symbol: '🌨️',
      temp: '-12°',
      rain: '降水80%',
    });
    assert.equal(toWidgetWeather(reading({ temperatureC: -0.3 }), now).temp, '0°');
  });
  it('hides the rain chance when it is for another day', () => {
    assert.equal(toWidgetWeather(reading({ precipitationForDate: '2026-12-20' }), now).rain, '');
  });
  it('never shows expired weather as current', () => {
    const w = toWidgetWeather(reading(), new Date(2026, 11, 19, 3, 0));
    assert.equal(w.status, 'stale');
    assert.equal(w.key, 'unknown');
    assert.equal(w.temp, '—');
    assert.equal(w.label, '天気更新待ち');
  });
  it('shows 天気未取得 / 位置情報オフ without guessing', () => {
    assert.equal(toWidgetWeather(null, now).label, '天気未取得');
    assert.equal(toWidgetWeather({ failed: 'permission-denied', at: '' }, now).label, '位置情報オフ');
    assert.equal(toWidgetWeather({ failed: 'error', at: '' }, now).temp, '—');
  });
});

describe('timeline', () => {
  it('has entries now, at each midnight, when deadlines pass and when weather expires', () => {
    const events = [ev({ deadlines: [dl('a', '2026-12-19', '12:00')] })];
    const weather: WeatherReading = {
      provider: 'open-meteo',
      condition: 'clear',
      temperatureC: 5,
      precipitationChancePct: null,
      precipitationForDate: null,
      observedAt: new Date(2026, 11, 19, 1, 0).toISOString(),
      expiresAt: new Date(2026, 11, 19, 3, 0).toISOString(),
    };
    const t = buildWidgetTimeline(events, weather, now);
    assert.ok(t.length <= MAX_TIMELINE_ENTRIES);
    assert.equal(t[0].date.getTime(), now.getTime());
    const at = (d: Date) => t.find((e) => e.date.getTime() === d.getTime());
    assert.equal(at(new Date(2026, 11, 19, 3, 0))?.props.weather.status, 'stale');
    const afterDue = t.find((e) => e.date.getTime() === new Date(2026, 11, 19, 12, 0, 1).getTime());
    assert.equal(afterDue?.props.items[0].label, '期限超過');
    assert.equal(at(new Date(2026, 11, 20))?.props.dateLabel, '12/20（日）');
    assert.equal(at(new Date(2026, 11, 26))?.props.dateLabel, '12/26（土）');
    for (let i = 1; i < t.length; i++) assert.ok(t[i].date > t[i - 1].date);
  });
});
