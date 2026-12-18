/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { toLocalIso } from '../src/lib/date';
import { buildUserPrompt, isParsedEvent, toEventInput, utcOffset } from '../src/lib/nl-event';

// 2026-12-18(金) 20:55 JST
const NOW = new Date('2026-12-18T20:55:00+09:00');

describe('utcOffset', () => {
  it('gives the offset of a time zone', () => {
    assert.equal(utcOffset(NOW, 'Asia/Tokyo'), '+09:00');
    assert.equal(utcOffset(NOW, 'UTC'), '+00:00');
    assert.equal(utcOffset(NOW, 'America/New_York'), '-05:00');
  });
});

describe('buildUserPrompt', () => {
  const p = buildUserPrompt('  来週水曜の10時から2時間、オンラインで定例MTG ', NOW, 'Asia/Tokyo');
  it('states the reference date-time with offset and weekday', () => {
    assert.match(p, /基準日時: 2026-12-18T20:55:00\+09:00（金曜日/);
  });
  it('lists weeks starting on Monday, so 来週水曜 is 12/23', () => {
    assert.match(p, /今週: 2026-12-14\(月\) .* 2026-12-18\(金\) .* 2026-12-20\(日\)/);
    assert.match(p, /来週: 2026-12-21\(月\) 2026-12-22\(火\) 2026-12-23\(水\)/);
  });
  it('crosses the year end', () => {
    assert.match(p, /再来週: 2026-12-28\(月\) .* 2027-01-03\(日\)/);
  });
  it('uses the date in the given time zone, not UTC', () => {
    // UTC ではまだ 12/18 だが、東京ではもう 12/19(土)
    const q = buildUserPrompt('x', new Date('2026-12-18T16:30:00Z'), 'Asia/Tokyo');
    assert.match(q, /基準日時: 2026-12-19T01:30:00\+09:00（土曜日/);
  });
  it('ends with the trimmed input', () => {
    assert.ok(p.endsWith('入力:\n来週水曜の10時から2時間、オンラインで定例MTG'));
  });
});

describe('toEventInput', () => {
  it('turns the example into an event', () => {
    const { input, errors } = toEventInput({
      title: '定例MTG',
      start_datetime: '2026-12-23T10:00:00+09:00',
      end_datetime: '2026-12-23T12:00:00+09:00',
      location: 'オンライン',
      all_day: false,
      category: 'work',
    });
    assert.deepEqual(errors, []);
    // 端末の時間帯に直す（日本の端末なら 2026-12-23T10:00）
    assert.equal(input.start, toLocalIso(new Date('2026-12-23T10:00:00+09:00')));
    assert.equal(input.end, toLocalIso(new Date('2026-12-23T12:00:00+09:00')));
    assert.equal(input.location, 'オンライン');
    assert.equal(input.categoryId, 'work');
    assert.equal(input.status, 'planned');
  });
  it('leaves the end empty (end = start) when no end was written', () => {
    const { input, errors } = toEventInput({
      title: '食事',
      start_datetime: '2026-12-19T19:00:00+09:00',
      end_datetime: null,
      location: '横浜',
      all_day: false,
      category: 'play',
    });
    assert.deepEqual(errors, []);
    assert.equal(input.end, input.start);
  });
  it('keeps the calendar date for all-day events', () => {
    const { input } = toEventInput({
      title: '静岡大会',
      start_datetime: '2027-01-10T00:00:00+09:00',
      end_datetime: '2027-01-11T00:00:00+09:00',
      location: null,
      all_day: true,
      category: 'tournament',
    });
    assert.equal(input.allDay, true);
    assert.equal(input.start, '2027-01-10T00:00');
    assert.equal(input.end, '2027-01-11T00:00');
    assert.equal(input.location, undefined);
  });
  it('reports unreadable or reversed times', () => {
    const bad = toEventInput({
      title: 'x',
      start_datetime: '来週',
      end_datetime: '2026-12-23T12:00:00+09:00',
      location: '',
      all_day: false,
      category: 'work',
    });
    assert.ok(bad.errors.includes('開始の日時を読み取れませんでした'));
    const reversed = toEventInput({
      title: 'x',
      start_datetime: '2026-12-23T12:00:00+09:00',
      end_datetime: '2026-12-23T10:00:00+09:00',
      location: null,
      all_day: false,
      category: 'work',
    });
    assert.equal(reversed.input.end, reversed.input.start);
    assert.equal(reversed.errors.length, 1);
  });
});

describe('toEventInput deadlines', () => {
  const base = {
    title: '静岡大会',
    start_datetime: '2027-01-10T00:00:00+09:00',
    end_datetime: null,
    location: null,
    all_day: true,
    category: 'tournament' as const,
  };
  it('keeps written deadlines with their time', () => {
    const { input, errors } = toEventInput({
      ...base,
      deadlines: [
        { label: '申込締切', date: '2026-12-25', time: null },
        { label: '分担金の支払い', date: '2026-12-28', time: '18:00' },
      ],
    });
    assert.deepEqual(errors, []);
    assert.equal(input.deadlines?.length, 2);
    assert.deepEqual(
      input.deadlines?.map((d) => [d.label, d.date, d.time]),
      [
        ['申込締切', '2026-12-25', undefined],
        ['分担金の支払い', '2026-12-28', '18:00'],
      ],
    );
  });
  it('adds no deadlines when none were written (and accepts old servers)', () => {
    assert.equal(toEventInput({ ...base, deadlines: [] }).input.deadlines, undefined);
    assert.equal(toEventInput(base).input.deadlines, undefined);
  });
  it('reports an unreadable deadline date and drops it', () => {
    const { input, errors } = toEventInput({ ...base, deadlines: [{ label: '申込締切', date: '来週', time: null }] });
    assert.equal(input.deadlines, undefined);
    assert.ok(errors.includes('締切の日付を読み取れませんでした'));
  });
});

describe('isParsedEvent', () => {
  it('checks the shape', () => {
    assert.ok(
      isParsedEvent({ title: 'a', start_datetime: 'b', end_datetime: 'c', location: null, all_day: false, category: 'work' }),
    );
    assert.ok(
      isParsedEvent({ title: 'a', start_datetime: 'b', end_datetime: null, location: null, all_day: false, category: 'work' }),
    );
    assert.ok(!isParsedEvent({ title: 'a' }));
    assert.ok(!isParsedEvent(null));
  });
});
