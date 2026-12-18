/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { eventsOnDay, validateEvent } from '../src/lib/events';
import { getReviewItems } from '../src/lib/review';
import type { CalendarEvent } from '../src/lib/types';

const make = (over: Partial<CalendarEvent>): CalendarEvent => ({
  id: Math.random().toString(36),
  title: '予定',
  categoryId: 'tournament',
  status: 'planned',
  allDay: false,
  start: '2026-12-18T10:00',
  end: '2026-12-18T11:00',
  createdAt: '',
  updatedAt: '',
  ...over,
});

describe('getReviewItems', () => {
  const now = new Date(2026, 11, 18, 12, 0);
  it('lists ended planned events and upcoming candidates', () => {
    const ended = make({ title: '終わった' });
    const later = make({ title: '後で', start: '2026-12-18T15:00', end: '2026-12-18T16:00' });
    const candidate = make({ title: '候補', status: 'candidate', start: '2026-12-20T10:00', end: '2026-12-20T11:00' });
    const oldCandidate = make({ title: '古い候補', status: 'candidate', start: '2026-12-01T10:00', end: '2026-12-01T11:00' });
    const done = make({ title: '確認済み', status: 'done' });
    const r = getReviewItems([ended, later, candidate, oldCandidate, done], now);
    assert.deepEqual(r.toConfirm.map((e) => e.title), ['終わった']);
    assert.deepEqual(r.candidates.map((e) => e.title), ['候補']);
    assert.equal(r.total, 2);
  });
  it('treats an all-day event as lasting until the end of its day', () => {
    const allDay = make({ allDay: true, start: '2026-12-18T00:00', end: '2026-12-18T00:00' });
    assert.equal(getReviewItems([allDay], now).toConfirm.length, 0);
  });
});

describe('eventsOnDay', () => {
  it('puts all-day events first, then by start time', () => {
    const a = make({ title: 'A', start: '2026-12-18T15:00', end: '2026-12-18T16:00' });
    const b = make({ title: 'B', start: '2026-12-18T09:00', end: '2026-12-18T10:00' });
    const c = make({ title: 'C', allDay: true, start: '2026-12-18T00:00', end: '2026-12-18T00:00' });
    const titles = eventsOnDay([a, b, c], new Date(2026, 11, 18)).map((e) => e.title);
    assert.deepEqual(titles, ['C', 'B', 'A']);
  });
});

describe('validateEvent', () => {
  it('requires a title and end after start', () => {
    const errors = validateEvent(make({ title: ' ', end: '2026-12-18T09:00' }));
    assert.equal(errors.length, 2);
  });
});
