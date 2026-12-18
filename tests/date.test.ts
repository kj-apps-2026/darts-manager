/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  formatRange,
  isValidTime,
  monthGrid,
  overlapsDay,
  parseLocal,
  shiftEnd,
  toDateKey,
} from '../src/lib/date';

describe('parseLocal', () => {
  it('reads dates and date-times as local time', () => {
    assert.equal(toDateKey(parseLocal('2026-12-18')!), '2026-12-18');
    assert.equal(parseLocal('2026-12-18T18:30')!.getHours(), 18);
  });
  it('rejects impossible dates and times', () => {
    assert.equal(parseLocal('2026-02-30'), null);
    assert.equal(parseLocal('2026-12-18T24:00'), null);
    assert.equal(parseLocal('12/18'), null);
  });
});

describe('isValidTime', () => {
  it('accepts HH:mm only', () => {
    assert.ok(isValidTime('09:05'));
    assert.ok(!isValidTime('9:05'));
    assert.ok(!isValidTime('25:00'));
  });
});

describe('monthGrid', () => {
  it('starts on Sunday and covers whole weeks', () => {
    const grid = monthGrid(new Date(2026, 11, 1)); // 2026-12-01 is a Tuesday
    assert.equal(grid.length % 7, 0);
    assert.equal(grid[0].getDay(), 0);
    assert.equal(toDateKey(grid[0]), '2026-11-29');
    assert.ok(grid.some((d) => toDateKey(d) === '2026-12-31'));
  });
});

describe('overlapsDay', () => {
  const day = (s: string) => parseLocal(s)!;
  it('includes every day of a multi-day all-day event', () => {
    assert.ok(overlapsDay('2026-12-19T00:00', '2026-12-20T00:00', true, day('2026-12-20')));
    assert.ok(!overlapsDay('2026-12-19T00:00', '2026-12-20T00:00', true, day('2026-12-21')));
  });
  it('does not spill a timed event ending at midnight into the next day', () => {
    assert.ok(!overlapsDay('2026-12-18T22:00', '2026-12-19T00:00', false, day('2026-12-19')));
    assert.ok(overlapsDay('2026-12-18T22:00', '2026-12-19T01:00', false, day('2026-12-19')));
  });
});

describe('formatRange', () => {
  it('formats same-day, overnight and all-day events', () => {
    assert.equal(formatRange('2026-12-18T18:00', '2026-12-18T20:00', false), '18:00〜20:00');
    assert.equal(formatRange('2026-12-18T22:00', '2026-12-19T02:00', false), '22:00〜12/19 02:00');
    assert.equal(formatRange('2026-12-18T00:00', '2026-12-18T00:00', true), '終日');
  });
  it('shows only the start when there is no end time', () => {
    assert.equal(formatRange('2026-12-19T19:00', '2026-12-19T19:00', false), '19:00〜');
  });
});

describe('shiftEnd', () => {
  it('keeps the event length when the start moves', () => {
    assert.equal(shiftEnd('2026-12-18T10:00', '2026-12-20T13:30', '2026-12-18T11:00'), '2026-12-20T14:30');
  });
  it('carries over midnight', () => {
    assert.equal(shiftEnd('2026-12-18T10:00', '2026-12-18T23:30', '2026-12-18T11:00'), '2026-12-19T00:30');
  });
  it('leaves the end alone when a value is unreadable', () => {
    assert.equal(shiftEnd('bad', '2026-12-18T10:00', '2026-12-18T11:00'), '2026-12-18T11:00');
  });
});
