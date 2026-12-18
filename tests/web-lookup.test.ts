/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { buildLookupPrompt, dayTable, lookupOnWeb } from '../server/web-lookup';
import { buildQuery, type FoundItem, infoToMemoLine, keepVerified, quoteInPage } from '../src/lib/web-lookup';

// PERFECT の大会概要ページ（2026 最終戦 横浜）の一部を写したもの
const PAGE = `2026 PERFECT 最終戦 横浜
開催日 2026年12月19日（土）
パシフィコ横浜 ホールB
エントリー期間
［開始］2026年11月18日（水）15:00
［終了］2026年12月9日（水）15:00
開場予定時間：午前8:00
受付締切時間：午前9:30
開催日直前の金曜日15時までにお振込みいただければ、出場は可能です。`;
const URL1 = 'https://www.prodarts.jp/archives/outline/20261219/';

const item = (over: Partial<FoundItem>): FoundItem => ({
  kind: 'deadline',
  label: 'エントリー締切',
  date: '2026-12-09',
  time: '15:00',
  text: null,
  quote: '［終了］2026年12月9日（水）15:00',
  sourceUrl: URL1,
  sourceTitle: 'PERFECT',
  ...over,
});

describe('quoteInPage / keepVerified', () => {
  const pages = new Map([[URL1, PAGE]]);
  it('ignores spaces and full/half width differences', () => {
    assert.ok(quoteInPage('［終了］ 2026年12月9日（水） 15:00', PAGE));
    assert.ok(quoteInPage('開場予定時間:午前8:00', PAGE));
    assert.ok(!quoteInPage('［終了］2026年12月10日', PAGE));
    assert.ok(!quoteInPage('15', PAGE), 'too short to count');
  });
  it('drops items whose quote is not on the page, or with bad dates', () => {
    const kept = keepVerified(
      [
        item({}),
        item({ label: '作り話', quote: '申込締切は12月1日です' }),
        item({ label: '日付なし', date: null }),
        item({ label: '時刻が変', time: '25:00' }),
        item({ label: '別のページ', sourceUrl: 'https://example.com/' }),
        item({ kind: 'info', label: '開場', date: null, time: null, text: '午前8:00', quote: '開場予定時間：午前8:00' }),
        item({}), // 重なり
      ],
      pages,
    );
    assert.deepEqual(
      kept.map((k) => k.label),
      ['エントリー締切', '開場'],
    );
  });
});

describe('helpers', () => {
  it('builds a search query with place and date', () => {
    assert.equal(buildQuery('PERFECT 最終戦', '2026-12-19', 'パシフィコ横浜'), 'PERFECT 最終戦 パシフィコ横浜 2026年12月19日');
    assert.equal(buildQuery('映画 ○○', null, null), '映画 ○○');
  });
  it('turns info into a memo line with the site name', () => {
    assert.equal(
      infoToMemoLine(item({ kind: 'info', label: '開場', text: '午前8:00' })),
      '開場：午前8:00（prodarts.jp）',
    );
  });
  it('gives a weekday table around the event day', () => {
    const t = dayTable('2026-12-19');
    assert.ok(t.includes('2026-12-18(金)'));
    assert.ok(t.startsWith('2026-11-28(土)'));
  });
  it('numbers pages in the prompt', () => {
    const p = buildLookupPrompt({ title: 'x', date: null, location: null }, [{ title: 'A', url: URL1, text: 'abc' }], '2026-12-18');
    assert.match(p, /\[1\] A\nURL: https/);
    assert.match(p, /予定の日付: （不明）/);
  });
});

describe('lookupOnWeb (with fake search and AI)', () => {
  it('maps sources and keeps only verified items', async () => {
    let query = '';
    const result = await lookupOnWeb({ title: 'PERFECT 横浜', date: '2026-12-19', location: null }, new Date(2026, 11, 18), {
      search: async (q) => {
        query = q;
        return [{ title: 'PERFECT 最終戦', url: URL1, text: PAGE }];
      },
      ask: (async () => ({
        items: [
          { kind: 'deadline', label: 'エントリー締切', date: '2026-12-09', time: '15:00', text: null, quote: '［終了］2026年12月9日（水）15:00', source: 1 },
          { kind: 'deadline', label: '分担金の支払い期限', date: '2026-12-18', time: '15:00', text: null, quote: '開催日直前の金曜日15時までにお振込みいただければ', source: 1 },
          { kind: 'deadline', label: 'うそ', date: '2026-12-01', time: null, text: null, quote: 'どこにもない文です', source: 1 },
          { kind: 'info', label: '開場', date: null, time: null, text: '午前8:00', quote: '開場予定時間：午前8:00', source: 2 },
        ],
      })) as never,
    });
    assert.equal(query, 'PERFECT 横浜 2026年12月19日');
    assert.deepEqual(
      result.items.map((i) => i.label),
      ['エントリー締切', '分担金の支払い期限'],
    );
    assert.equal(result.items[0].sourceUrl, URL1);
    assert.equal(result.note, null);
  });
  it('says so when nothing is found', async () => {
    const result = await lookupOnWeb({ title: 'x', date: null, location: null }, new Date(), { search: async () => [] });
    assert.equal(result.items.length, 0);
    assert.equal(result.note, 'Web で見つかりませんでした');
  });
});

describe('searchWeb (Tavily, with fake fetch)', () => {
  it('sends the query and returns page texts', async () => {
    const { searchWeb } = await import('../server/search');
    process.env.TAVILY_API_KEY = 'tvly-test';
    let sent: { url: string; body: Record<string, unknown>; auth: string } | null = null;
    const fake = (async (url: string, init: RequestInit) => {
      sent = { url, body: JSON.parse(String(init.body)), auth: (init.headers as Record<string, string>).authorization };
      return new Response(
        JSON.stringify({
          results: [
            { title: 'A', url: 'https://a.example/', content: 'short', raw_content: 'long text' },
            { title: 'B', url: 'https://b.example/', content: 'only snippet', raw_content: null },
            { title: 'C', url: 'https://c.example/', content: '', raw_content: '' },
          ],
        }),
        { status: 200 },
      );
    }) as unknown as typeof fetch;
    const pages = await searchWeb('PERFECT 横浜', 3, fake);
    assert.equal(sent!.auth, 'Bearer tvly-test');
    assert.equal(sent!.body.query, 'PERFECT 横浜');
    assert.equal(sent!.body.include_raw_content, 'text');
    // basic だと人名の検索で辞書や動画ばかり返るので advanced
    assert.equal(sent!.body.search_depth, 'advanced');
    assert.deepEqual(
      pages.map((p) => [p.url, p.text]),
      [
        ['https://a.example/', 'long text'],
        ['https://b.example/', 'only snippet'],
      ],
    );
  });
});
