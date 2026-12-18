/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  daysUntil,
  deadlineMoment,
  formatDaysLeft,
  formatDeadlineDate,
  getOpenDeadlines,
  MAX_SCHEDULED,
  planReminders,
  setDeadlineDone,
} from '../src/lib/deadlines';
import type { CalendarEvent, Deadline } from '../src/lib/types';

const make = (deadlines: Deadline[], over: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id: 'e1',
  title: '静岡大会',
  categoryId: 'tournament',
  status: 'planned',
  allDay: true,
  start: '2027-01-10T00:00',
  end: '2027-01-10T00:00',
  deadlines,
  createdAt: '',
  updatedAt: '',
  ...over,
});
const dl = (over: Partial<Deadline> = {}): Deadline => ({ id: 'd1', label: '申込締切', date: '2026-12-25', ...over });
const now = new Date(2026, 11, 18, 22, 0); // 12/18(金) 22:00

describe('deadline dates', () => {
  it('treats a deadline without time as the end of that day', () => {
    assert.deepEqual(deadlineMoment(dl()), new Date(2026, 11, 25, 23, 59));
    assert.deepEqual(deadlineMoment(dl({ time: '18:00' })), new Date(2026, 11, 25, 18, 0));
    assert.equal(deadlineMoment(dl({ date: 'x' })), null);
  });
  it('counts calendar days', () => {
    assert.equal(daysUntil(dl(), now), 7);
    assert.equal(daysUntil(dl({ date: '2026-12-18' }), now), 0);
    assert.equal(daysUntil(dl({ date: '2026-12-16' }), now), -2);
    assert.deepEqual([0, 1, 3, -2].map(formatDaysLeft), ['今日', '明日', 'あと3日', '2日過ぎ']);
  });
  it('formats with weekday and optional time', () => {
    assert.equal(formatDeadlineDate(dl()), '12/25(金)');
    assert.equal(formatDeadlineDate(dl({ time: '18:00' })), '12/25(金) 18:00');
  });
});

describe('planReminders', () => {
  it('reminds 3 days before, the day before and on the morning', () => {
    const r = planReminders([make([dl()])], now);
    assert.deepEqual(
      r.map((x) => x.at),
      [new Date(2026, 11, 22, 9, 0), new Date(2026, 11, 24, 9, 0), new Date(2026, 11, 25, 8, 0)],
    );
    assert.equal(r[0].title, '申込締切は3日後です');
    assert.equal(r[2].title, '申込締切は今日です');
    assert.match(r[0].body, /静岡大会（12\/25\(金\)まで）/);
    assert.equal(r[0].eventId, 'e1');
  });
  it('skips times already past and done deadlines', () => {
    const soon = planReminders([make([dl({ date: '2026-12-20' })])], now);
    assert.deepEqual(
      soon.map((x) => x.at),
      [new Date(2026, 11, 19, 9, 0), new Date(2026, 11, 20, 8, 0)],
    );
    assert.equal(planReminders([make([dl({ doneAt: '2026-12-18T00:00:00Z' })])], now).length, 0);
    assert.equal(planReminders([make([dl({ date: '2026-12-17' })])], now).length, 0);
  });
  it('moves the same-day reminder before an early deadline', () => {
    const r = planReminders([make([dl({ time: '07:00' })])], now);
    assert.deepEqual(r[2].at, new Date(2026, 11, 25, 6, 0));
  });
  it('keeps at most MAX_SCHEDULED, nearest first', () => {
    const many = Array.from({ length: 40 }, (_, i) =>
      make([dl({ id: `d${i}`, date: `2027-02-${String((i % 28) + 1).padStart(2, '0')}` })], { id: `e${i}` }),
    );
    const r = planReminders(many, now);
    assert.equal(r.length, MAX_SCHEDULED);
    for (let i = 1; i < r.length; i++) assert.ok(r[i - 1].at <= r[i].at);
  });
});

describe('getOpenDeadlines', () => {
  it('lists open deadlines within two weeks, overdue included, nearest first', () => {
    const items = getOpenDeadlines(
      [
        make([dl({ id: 'a', date: '2026-12-25' }), dl({ id: 'b', date: '2027-02-01' })]),
        make([dl({ id: 'c', date: '2026-12-16' }), dl({ id: 'd', date: '2026-12-20', doneAt: 'x' })], { id: 'e2' }),
      ],
      now,
    );
    assert.deepEqual(
      items.map((i) => [i.deadline.id, i.days]),
      [
        ['c', -2],
        ['a', 7],
      ],
    );
  });
  it('marks one deadline done', () => {
    const out = setDeadlineDone([dl({ id: 'a' }), dl({ id: 'b' })], 'a', true, now);
    assert.equal(out[0].doneAt, now.toISOString());
    assert.equal(out[1].doneAt, undefined);
    assert.equal(setDeadlineDone(out, 'a', false, now)[0].doneAt, undefined);
  });
});
