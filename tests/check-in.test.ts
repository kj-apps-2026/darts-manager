/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { assistCheckIn, buildCheckInPrompt, chatWithManager, describeLocal, judgeCheckIn } from '../server/manager';
import {
  checkInBasis,
  checkInMoment,
  dueCheckIns,
  isCheckInJudgement,
  keepVerifiedOptions,
  lineShareUrl,
  needsCheckInJudgement,
  planCheckInNotifications,
  toCheckIn,
} from '../src/lib/check-in';
import { eventsContext, historyForServer } from '../src/lib/manager-chat';
import type { CalendarEvent } from '../src/lib/types';

const movie = (over: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id: 'm1',
  title: 'エリサと映画',
  categoryId: 'play',
  status: 'planned',
  allDay: true,
  start: '2026-12-25T00:00',
  end: '2026-12-25T00:00',
  location: '横浜',
  createdAt: '2026-12-18T00:00:00.000Z',
  updatedAt: '2026-12-18T00:00:00.000Z',
  ...over,
});

const U = { intent: 'chat' as const, goal: '', audience: null, tone: null, scope: null, must_include: [], must_not_include: [], outline: [] };

const QUESTION = '25日のエリサさんとの横浜での映画、映画館と観る作品は決まりましたか？上映スケジュールや予約のページまでお調べしましょうか？';
const judged = (e: CalendarEvent, now = new Date(2026, 11, 18, 22, 0)) =>
  ({
    ...e,
    checkIn: toCheckIn(
      e,
      { needed: true, question: QUESTION, searchQuery: '横浜 映画館 上映スケジュール 12月25日', drafts: [{ to: 'エリサ', text: '25日の映画、どこにする？' }] },
      now,
    ),
  }) satisfies CalendarEvent;

describe('声かけの判断がいるか', () => {
  const now = new Date(2026, 11, 18, 22, 0);
  it('まだ判断していない先の予定はいる', () => assert.equal(needsCheckInJudgement(movie(), now), true));
  it('判断済みならいらない', () => assert.equal(needsCheckInJudgement(judged(movie()), now), false));
  it('予定を直したら（場所やメモが変わったら）また判断する', () => {
    const e = judged(movie());
    assert.equal(needsCheckInJudgement({ ...e, memo: '109シネマズで○○を観る' }, now), true);
    assert.notEqual(checkInBasis(e), checkInBasis({ ...e, location: '川崎' }));
  });
  it('過ぎた予定・確認済みの予定はいらない', () => {
    assert.equal(needsCheckInJudgement(movie({ start: '2026-12-01T00:00' }), now), false);
    assert.equal(needsCheckInJudgement(movie({ status: 'done' }), now), false);
  });
});

describe('声かけの時期', () => {
  it('予定の7日前の10:00', () => {
    assert.deepEqual(checkInMoment(movie()), new Date(2026, 11, 18, 10, 0));
  });
  it('時期が来た声かけだけマネージャー画面に出す', () => {
    const e = judged(movie());
    assert.deepEqual(dueCheckIns([e], new Date(2026, 11, 18, 9, 59)), []);
    assert.equal(dueCheckIns([e], new Date(2026, 11, 18, 10, 0)).length, 1);
  });
  it('「決まった」「いらない」を押した声かけ、声かけのない予定は出さない', () => {
    const now = new Date(2026, 11, 20);
    const e = judged(movie());
    assert.equal(dueCheckIns([{ ...e, checkIn: { ...e.checkIn, answeredAt: 'x' } }], now).length, 0);
    assert.equal(dueCheckIns([{ ...e, checkIn: { ...e.checkIn, dismissedAt: 'x' } }], now).length, 0);
    const none = { ...movie(), checkIn: toCheckIn(movie(), { needed: false, question: null, searchQuery: null, drafts: [] }, now) };
    assert.equal(dueCheckIns([none], now).length, 0);
  });
  it('予定の中身が変わった古い声かけは出さない', () => {
    const e = judged(movie());
    assert.equal(dueCheckIns([{ ...e, title: 'エリサと食事' }], new Date(2026, 11, 20)).length, 0);
  });
  it('お知らせは時期がまだ来ていないものだけ予約し、名前に checkin/ を付ける', () => {
    const e = judged(movie({ id: 'a', start: '2027-01-10T00:00', end: '2027-01-10T00:00' }));
    const plan = planCheckInNotifications([e, judged(movie())], new Date(2026, 11, 18, 22, 0));
    assert.equal(plan.length, 1);
    assert.equal(plan[0].key, 'checkin/a');
    assert.deepEqual(plan[0].at, new Date(2027, 0, 3, 10, 0));
    assert.equal(plan[0].body, QUESTION);
  });
});

describe('AI の判断を声かけにする', () => {
  const now = new Date(2026, 11, 18);
  it('needed なのに声かけの文がなければ、声かけなし', () => {
    const c = toCheckIn(movie(), { needed: true, question: '  ', searchQuery: 'x', drafts: [{ to: null, text: 'a' }] }, now);
    assert.equal(c.needed, false);
    assert.equal(c.searchQuery, null);
    assert.deepEqual(c.drafts, []);
  });
  it('サーバーの答えの形を確かめる', () => {
    assert.equal(isCheckInJudgement({ needed: false, question: null, searchQuery: null, drafts: [] }), true);
    assert.equal(isCheckInJudgement({ needed: 'yes', question: null, searchQuery: null, drafts: [] }), false);
  });
});

const PAGE = `109シネマズ川崎 上映スケジュール
12月25日(金)
アバター ファイア・アンド・アッシュ 10:00 13:40 18:30
ズートピア2 9:20 12:00`;
const URL1 = 'https://109cinemas.net/kawasaki/schedules/';

describe('Web で見つけた候補を確かめる', () => {
  const option = { label: '109シネマズ川崎', detail: '12/25 18:30〜', url: URL1, sourceTitle: '109', quote: 'アバター ファイア・アンド・アッシュ 10:00 13:40 18:30' };
  it('ページにある文を根拠にした候補だけ残す', () => {
    const pages = new Map([[URL1, PAGE]]);
    assert.equal(keepVerifiedOptions([option], pages).length, 1);
    assert.equal(keepVerifiedOptions([{ ...option, quote: 'ウィキッド 19:00' }], pages).length, 0);
    assert.equal(keepVerifiedOptions([{ ...option, url: 'https://other.example/' }], pages).length, 0);
    assert.equal(keepVerifiedOptions([option, option], pages).length, 1);
  });

  it('assistCheckIn は検索 → AI → 確かめ の順で、ページの URL を候補に付ける', async () => {
    const result = await assistCheckIn(
      { event: { title: 'エリサと映画', start: '2026-12-25T00:00', allDay: true, location: '横浜', memo: null, category: '遊び' }, question: QUESTION, searchQuery: '横浜 映画館 上映スケジュール 12月25日' },
      '2026-12-18T22:00',
      {
        search: async (q) => {
          assert.equal(q, '横浜 映画館 上映スケジュール 12月25日');
          return [{ title: '109シネマズ川崎', url: URL1, text: PAGE }];
        },
        ask: (async (_s: string, user: string) => {
          assert.match(user, /映画館と観る作品は決まりましたか/);
          return {
            options: [
              { label: '109シネマズ川崎', detail: '12/25 18:30〜 アバター', quote: 'アバター ファイア・アンド・アッシュ 10:00 13:40 18:30', source: 1 },
              { label: '作り話の映画館', detail: '12/25 20:00', quote: 'どこにも書いていない文', source: 1 },
              { label: 'ない番号', detail: '', quote: 'ズートピア2 9:20 12:00', source: 5 },
            ],
          };
        }) as never,
      },
    );
    assert.deepEqual(result.options.map((o) => [o.label, o.url]), [['109シネマズ川崎', URL1]]);
    assert.equal(result.note, null);
  });
});

describe('声かけの判断（サーバー）', () => {
  it('AI に渡す文に日付と曜日、書かれていない項目を入れる', () => {
    const p = buildCheckInPrompt({ title: 'エリサと映画', start: '2026-12-25T00:00', allDay: true, location: '横浜', memo: null, category: '遊び' }, '2026-12-18T22:00');
    assert.match(p, /今日: 2026-12-18\(金\) 22:00/);
    assert.match(p, /日時: 2026-12-25\(金\)（終日）/);
    assert.match(p, /メモ: （なし）/);
  });
  it('AI の答えをアプリの形に直す', async () => {
    const j = await judgeCheckIn(
      { title: 'エリサと映画', start: '2026-12-25T00:00', allDay: true, location: '横浜', memo: null, category: '遊び' },
      '2026-12-18T22:00',
      { ask: (async () => ({ needed: true, question: QUESTION, enough_clues: true, search_query: '横浜 映画', drafts: [] })) as never },
    );
    assert.deepEqual(j, { needed: true, question: QUESTION, searchQuery: '横浜 映画', drafts: [] });
  });
  it('手がかりが少ない予定は調べない（聞くだけ）', async () => {
    const j = await judgeCheckIn(
      { title: '遊ぶ皆と', start: '2026-12-25T00:00', allDay: true, location: null, memo: null, category: '大会' },
      '2026-12-19T04:00',
      { ask: (async () => ({ needed: true, question: '25日はどこで何をしますか？', enough_clues: false, search_query: '12月25日 大会', drafts: [] })) as never },
    );
    assert.equal(j.searchQuery, null);
    assert.equal(j.question, '25日はどこで何をしますか？');
  });
  it('describeLocal', () => assert.equal(describeLocal('2026-12-25T18:30'), '2026-12-25(金) 18:30'));
});

describe('マネージャーとの会話', () => {
  it('予定の一覧に、声かけ中のことと締切を入れる', () => {
    const e = judged(movie());
    const text = eventsContext(
      [e, movie({ id: 'p', title: 'PERFECT 横浜', categoryId: 'tournament', start: '2026-12-19T09:00', end: '2026-12-19T09:00', allDay: false, deadlines: [{ id: 'd', label: '支払い', date: '2026-12-18', time: '15:00' }] }), movie({ id: 'old', start: '2026-10-01T00:00' })],
      new Date(2026, 11, 18, 22, 0),
    );
    const lines = text.split('\n');
    assert.equal(lines.length, 2);
    assert.match(lines[0], /^12\/19\(土\) 09:00〜 PERFECT 横浜 \[大会\]/);
    assert.match(lines[0], /支払い:12\/18\(金\) 15:00まで/);
    assert.match(lines[1], /声かけ中:25日のエリサさん/);
  });
  it('うまくいかなかった返事は AI に送らない', () => {
    const h = historyForServer([
      { id: '1', role: 'user', text: 'こんにちは', at: '' },
      { id: '2', role: 'manager', text: 'つながりません', at: '', failed: true },
    ]);
    assert.deepEqual(h, [{ role: 'user', text: 'こんにちは' }]);
  });
  const input = { messages: [{ role: 'user' as const, text: '25日に横浜でやってる映画は？' }], events: '（予定はありません）', now: '2026-12-18T22:00' };
  it('Web がいらない質問は1回で答える', async () => {
    let calls = 0;
    const r = await chatWithManager(input, {
      ask: (async () => (calls++, { reply: 'はい', web_searches: [], event_text: null, understanding: U })) as never,
      search: async () => assert.fail('検索しない'),
    });
    assert.equal(calls, 1);
    assert.deepEqual(r, { reply: 'はい', sources: [], eventText: null, understood: null });
  });
  it('Web がいる質問は調べてから答え、確かめられた出どころだけ付ける', async () => {
    let calls = 0;
    const r = await chatWithManager(input, {
      ask: (async () =>
        calls++ === 0
          ? { reply: '', web_searches: ['横浜 映画 上映 12月25日'], event_text: null, understanding: U }
          : { reply: '109シネマズ川崎でアバターが18:30からあります。', citations: [{ source: 1, quote: 'アバター ファイア・アンド・アッシュ 10:00 13:40 18:30' }, { source: 2, quote: 'ない文' }] }) as never,
      search: async () => [
        { title: '109シネマズ川崎', url: URL1, text: PAGE },
        { title: '別のページ', url: 'https://other.example/', text: '関係のない文' },
      ],
    });
    assert.equal(r.reply, '109シネマズ川崎でアバターが18:30からあります。');
    assert.deepEqual(r.sources, [{ title: '109シネマズ川崎', url: URL1 }]);
  });
  it('根拠を確かめられなければ、そう書いて読んだページを全部出す', async () => {
    let calls = 0;
    const r = await chatWithManager(input, {
      ask: (async () => (calls++ === 0 ? { reply: '', web_searches: ['q'], event_text: null, understanding: U } : { reply: 'たぶん18時', citations: [] })) as never,
      search: async () => [{ title: 'A', url: URL1, text: PAGE }],
    });
    assert.match(r.reply, /確かめられませんでした/);
    assert.equal(r.sources.length, 1);
  });
});

describe('会話で複数の言葉で調べる', () => {
  const input = { messages: [{ role: 'user' as const, text: '宇田英理沙のPERFECTの戦績' }], events: '', now: '2026-12-18T23:00' };
  it('検索語ごとに調べ、同じページは1回だけ AI に渡す', async () => {
    const asked: string[] = [];
    let calls = 0;
    const r = await chatWithManager(input, {
      ask: (async (_s: string, user: string) => {
        if (calls++ === 0) return { reply: '', web_searches: ['A', 'B', 'A', ' '], event_text: null, understanding: U };
        asked.push(user);
        return { reply: '見つかりました', citations: [{ source: 2, quote: '第18戦 茨城 ベスト8' }] };
      }) as never,
      search: async (q) =>
        q === 'A'
          ? [{ title: 'P1', url: 'https://a/1', text: '関係ない' }]
          : [{ title: 'P1', url: 'https://a/1', text: '関係ない' }, { title: '選手名鑑', url: 'https://a/2', text: '2026年 第18戦 茨城 ベスト8' }],
    });
    assert.equal((asked[0].match(/URL: https:\/\/a\/1/g) ?? []).length, 1);
    assert.match(asked[0], /調べた言葉: 「A」「B」/);
    assert.deepEqual(r.sources, [{ title: '選手名鑑', url: 'https://a/2' }]);
  });
  it('すべての検索が失敗したら、そのエラーを返す', async () => {
    let calls = 0;
    await assert.rejects(
      chatWithManager(input, {
        ask: (async () => (calls++ === 0 ? { reply: '', web_searches: ['A'], event_text: null, understanding: U } : assert.fail())) as never,
        search: async () => {
          throw new Error('TAVILY_API_KEY がありません');
        },
      }),
      /TAVILY/,
    );
  });
});

describe('頼みを読み解いてから書く', () => {
  const input = { messages: [{ role: 'user' as const, text: '宇田英理沙のPERFECTの26年度の戦績報告書をスポンサー向けに' }], events: '', now: '2026-12-19T03:00' };
  const DOC = {
    intent: 'document' as const,
    goal: 'スポンサーに送る2026年度のPERFECT戦績報告書',
    audience: 'スポンサー',
    tone: 'ていねいで前向き',
    scope: '宇田英理沙／2026年',
    must_include: ['年間順位'],
    must_not_include: ['2026年以外の成績'],
    outline: ['表題', '総括', '大会別の戦績'],
  };
  it('読み解いた結果を書く AI と見直す AI に渡し、見直した版を返す', async () => {
    const prompts: string[] = [];
    let calls = 0;
    const r = await chatWithManager(input, {
      ask: (async (system: string, user: string) => {
        prompts.push(user);
        calls++;
        if (calls === 1) return { understanding: DOC, reply: '', web_searches: ['宇田英理沙 PERFECT 2026'], event_text: null };
        if (calls === 2) return { reply: '下書き（2025年は80位）', citations: [{ source: 1, quote: '2026年 第18戦 茨城 ベスト8' }] };
        assert.match(system, /編集者/);
        return { problems: ['範囲外の2025年を消した'], revised: '2026年度 PERFECT 戦績報告書…' };
      }) as never,
      search: async () => [{ title: '選手名鑑', url: 'https://a/2', text: '2026年 第18戦 茨城 ベスト8' }],
    });
    assert.equal(calls, 3);
    assert.match(prompts[1], /入れないこと: 2026年以外の成績/);
    assert.match(prompts[1], /書きぶり: ていねいで前向き/);
    assert.match(prompts[1], /構成: 表題 → 総括 → 大会別の戦績/);
    assert.match(prompts[2], /下書き:\n下書き（2025年は80位）/);
    assert.equal(r.reply, '2026年度 PERFECT 戦績報告書…');
    assert.equal(r.understood, 'スポンサーに送る2026年度のPERFECT戦績報告書');
  });
  it('見直しに失敗しても下書きを返す', async () => {
    let calls = 0;
    const r = await chatWithManager(input, {
      ask: (async () => {
        calls++;
        if (calls === 1) return { understanding: DOC, reply: '報告書の下書き', web_searches: [], event_text: null };
        throw new Error('混み合っています');
      }) as never,
      search: async () => assert.fail(),
    });
    assert.equal(r.reply, '報告書の下書き');
  });
  it('ふだんの会話は見直さない', async () => {
    let calls = 0;
    await chatWithManager(input, {
      ask: (async () => (calls++, { understanding: U, reply: 'こんにちは', web_searches: [], event_text: null })) as never,
      search: async () => assert.fail(),
    });
    assert.equal(calls, 1);
  });
});

it('LINE の送る画面の URL', () => {
  assert.equal(lineShareUrl('映画 どこ?'), 'https://line.me/R/share?text=%E6%98%A0%E7%94%BB%20%E3%81%A9%E3%81%93%3F');
});
