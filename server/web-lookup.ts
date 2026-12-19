/**
 * 予定の名前で Web を調べ、締切や役立つ情報の候補を返す。
 *
 * 1. 予定の名前・場所・日付で検索し、上位のページの中身をもらう
 * 2. AI（無料の Gemini など）にページを読ませ、この予定に関係する締切と情報を取り出させる
 * 3. AI が「ページにこう書いてあった」と言う文（quote）が本当にそのページにあるかを確かめ、なければ捨てる
 *
 * 返すのは「候補」だけ。入れるかどうかは本人が決める。
 */
import { z } from 'zod';

import { buildQuery, type FoundItem, keepVerified, type WebLookup } from '../src/lib/web-lookup.ts';
import { type Audience, generateJson } from './llm.ts';
import { searchWeb, type SearchPage } from './search.ts';

export const LOOKUP_PROMPT = `あなたはカレンダーアプリの手伝いです。ユーザーの予定について Web で見つけたページを読み、
その予定に関係する「締切」と「役立つ情報」だけを取り出して JSON で返します。

決まり:
- まず、ページがこの予定のことか確かめます。名前・日付・場所が合わないページ（別の年、別の会場、別の催し）からは何も取り出しません。
- kind "deadline" は、本人が期限までに何かしないといけないもの: 申込・エントリー・応募・予約・チケット発売や抽選の申込・支払い・キャンセル期限・当日の受付締切など。
  date は "YYYY-MM-DD"、time は "HH:mm"（24時間制、なければ null）、text は null。
- kind "info" は、当日に役立つ情報: 開場・開演・受付の時刻、上映時間、料金、持ち物、服装、入場方法、会場の住所など。
  date と time は null、text に短く中身を書きます（例「午前8:00」「1,500円」）。
- label は短く「エントリー締切」「チケット一般発売」「開場」「持ち物」のように書きます。
- 「直前の金曜日」のような書き方は、渡す予定の日付と日付の早見表から日付を決めます。
- quote には、根拠の文をページからそのまま写します（一字も変えない。長ければその部分だけ）。
- source には、そのページの番号（[1] なら 1）を入れます。
- ページに書かれていないことは、決して足しません。推測もしません。何もなければ items は空の配列にします。
- 多すぎないように、大事なものから最大で締切5件・情報5件までにします。`;

const ItemsSchema = z.object({
  items: z.array(
    z.object({
      kind: z.enum(['deadline', 'info']),
      label: z.string(),
      date: z.string().nullable(),
      time: z.string().nullable(),
      text: z.string().nullable(),
      quote: z.string(),
      source: z.number().int(),
    }),
  ),
});

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];
const pad = (n: number) => String(n).padStart(2, '0');

/** 予定の日の前3週間と後1週間の、日付と曜日の早見表 */
export function dayTable(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const days: string[] = [];
  for (let i = -21; i <= 7; i++) {
    const t = new Date(Date.UTC(y, m - 1, d + i));
    days.push(`${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}(${WEEKDAYS[t.getUTCDay()]})`);
  }
  return days.join(' ');
}

export function buildLookupPrompt(
  event: { title: string; date: string | null; location: string | null },
  pages: SearchPage[],
  today: string,
): string {
  const head = [
    `今日: ${today}`,
    `予定の名前: ${event.title}`,
    `予定の日付: ${event.date ?? '（不明）'}`,
    `予定の場所: ${event.location ?? '（不明）'}`,
    event.date ? `日付の早見表: ${dayTable(event.date)}` : '',
  ].filter(Boolean);
  const body = pages.map((p, i) => `[${i + 1}] ${p.title}\nURL: ${p.url}\n${p.text}`).join('\n\n=====\n\n');
  return `${head.join('\n')}\n\n見つけたページ:\n\n${body}`;
}

type Deps = { search?: typeof searchWeb; ask?: typeof generateJson; audience?: Audience };

export async function lookupOnWeb(
  event: { title: string; date: string | null; location: string | null },
  now: Date,
  deps: Deps = {},
): Promise<WebLookup> {
  const search = deps.search ?? searchWeb;
  const ask = deps.ask ?? generateJson;
  const pages = await search(buildQuery(event.title, event.date, event.location));
  const sources = pages.map((p) => ({ title: p.title, url: p.url }));
  if (pages.length === 0) return { items: [], sources, note: 'Web で見つかりませんでした' };

  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const found = await ask(LOOKUP_PROMPT, buildLookupPrompt(event, pages, today), ItemsSchema, [], { tier: 'light', audience: deps.audience });
  const items: FoundItem[] = found.items.flatMap((it) => {
    const page = pages[it.source - 1];
    if (!page) return [];
    const { source: _s, ...rest } = it;
    return [{ ...rest, sourceUrl: page.url, sourceTitle: page.title }];
  });
  const verified = keepVerified(items, new Map(pages.map((p) => [p.url, p.text])));
  return {
    items: verified,
    sources,
    note: verified.length ? null : 'この予定の締切や情報は見つかりませんでした',
  };
}
