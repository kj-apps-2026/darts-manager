/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { toDateKey } from '../src/lib/date';
import { buildMonthList, monthIndexAt, monthIndexOf, monthWeeks, weeksInMonth } from '../src/lib/month-list';
import { neighborTab } from '../src/lib/tabs';

describe('monthWeeks', () => {
  it('lays out only the days of the month, blank before the 1st', () => {
    // 2026年12月1日は火曜
    const weeks = monthWeeks(new Date(2026, 11, 1));
    assert.equal(weeks.length, 5);
    assert.deepEqual(weeks[0].slice(0, 2), [null, null]);
    assert.equal(toDateKey(weeks[0][2]!), '2026-12-01');
    assert.equal(toDateKey(weeks[4][4]!), '2026-12-31');
    assert.equal(weeks[4][5], null);
  });
  it('counts 4 to 6 weeks', () => {
    assert.equal(weeksInMonth(new Date(2026, 1, 1)), 4); // 2026年2月: 日曜始まりの28日
    assert.equal(weeksInMonth(new Date(2026, 7, 1)), 6); // 2026年8月: 土曜始まりの31日
  });
});

describe('buildMonthList', () => {
  const layout = buildMonthList(new Date(2026, 11, 18), 2, 2, 36, 76);
  it('centers on the given month', () => {
    assert.equal(layout.months.length, 5);
    assert.equal(toDateKey(layout.months[layout.centerIndex]), '2026-12-01');
    assert.equal(toDateKey(layout.months[0]), '2026-10-01');
    assert.equal(toDateKey(layout.months[4]), '2027-02-01');
  });
  it('stacks months by their heights', () => {
    assert.equal(layout.offsets[0], 0);
    assert.equal(layout.heights[0], 36 + 5 * 76); // 2026年10月は5週
    assert.equal(layout.offsets[1], layout.heights[0]);
  });
  it('finds the month at a scroll position', () => {
    assert.equal(monthIndexAt(layout.offsets, 0), 0);
    assert.equal(monthIndexAt(layout.offsets, layout.offsets[2]), 2);
    assert.equal(monthIndexAt(layout.offsets, layout.offsets[2] - 1), 1);
    assert.equal(monthIndexAt(layout.offsets, -50), 0);
    assert.equal(monthIndexAt(layout.offsets, 1e9), 4);
    assert.equal(monthIndexOf(layout, new Date(2027, 0, 9)), 3);
    assert.equal(monthIndexOf(layout, new Date(2030, 0, 1)), -1);
  });
});

describe('neighborTab', () => {
  it('moves along 今日 → 予定表 → 確認 → アリエス and stops at the ends', () => {
    assert.equal(neighborTab('index', 1), 'calendar');
    assert.equal(neighborTab('review', 1), 'manager');
    assert.equal(neighborTab('manager', 1), null);
    assert.equal(neighborTab('calendar', -1), 'index');
    assert.equal(neighborTab('index', -1), null);
  });
});
