/**
 * 「AI マネージャー」のサーバー側。3 つの仕事をする。
 *
 * 1. judgeCheckIn  … 予定を見て、前もって決めること・準備があるかを判断し、声かけの文と検索語と連絡の文面案を作る
 * 2. assistCheckIn … 声かけを開いたとき、検索語で Web を調べ、上映スケジュールや予約ページなどの候補を返す
 * 3. chatWithManager … マネージャー画面での会話。必要なら Web を調べてから答える
 *
 * どれも「書かれていないことは足さない・推測しない」。予約や支払い、送信は本人がする。
 */
import { z } from 'zod';

import {
  type AssistOption,
  type CheckInJudgement,
  keepVerifiedOptions,
} from '../src/lib/check-in.ts';
import type { ChatReply, ChatRole } from '../src/lib/manager-chat.ts';
import { quoteInPage } from '../src/lib/web-lookup.ts';
import { generateJson } from './llm.ts';
import { searchWeb, type SearchPage } from './search.ts';

type Deps = { search?: typeof searchWeb; ask?: typeof generateJson };

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];

/** "YYYY-MM-DDTHH:mm" → "2026-12-25(金) 18:00"。時刻が 00:00 の終日予定は日付だけ */
export function describeLocal(iso: string, allDay = false): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}:\d{2}))?/.exec(iso);
  if (!m) return iso;
  const wd = WEEKDAYS[new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay()];
  return `${m[1]}-${m[2]}-${m[3]}(${wd})${!allDay && m[4] ? ` ${m[4]}` : ''}`;
}

export type CheckInEvent = {
  title: string;
  start: string;
  allDay: boolean;
  location: string | null;
  memo: string | null;
  category: string;
};

// ---------------------------------------------------------------- 1. 声かけの判断

export const CHECK_IN_PROMPT = `あなたは、ユーザー専属の「敏腕マネージャー」です。カレンダーの予定を1件見て、
予定の約1週間前に「あれは決まりましたか？」と声をかけるべきかを判断し、JSON で返します。

needed を true にするのは、予定の文から見て、本人が前もって決めること・手配することがまだ残っていそうなときです。例:
- 映画（映画館や観る作品が書かれていない）→ 映画館・作品・上映時間・座席の予約
- 食事・飲み会（お店が書かれていない）→ お店選び・予約
- 旅行・遠征・遠くの大会（宿や交通が書かれていない）→ 宿・交通の手配
- ライブ・イベント・スポーツ観戦 → チケット
- 誕生日・記念日 → プレゼント、お店
- 誰かと会う予定で、時間や待ち合わせ場所が書かれていない → 待ち合わせ
needed を false にするのは、いつもの練習・仕事・会議・通院など前もって決めることがないもの、
または必要なことがすでに予定やメモに書いてあるときです。

決まり:
- 予定やメモに書いてあることは聞きません（例：映画館が書いてあれば、映画館は聞かない）。
- 予定に書かれていないことを事実のように書きません。推測で名前・お店・作品・時間を足しません。
- question は、マネージャーとして丁寧に、短く1〜2文で。日付は「25日の」のように日にちで、一緒の人は「エリサさん」のように「さん」を付けます。
  最後に、こちらで手伝えることを申し出ます（例「上映スケジュールや予約のページまでお調べしましょうか？」）。
  例：「25日のエリサさんとの横浜での映画、映画館と観る作品は決まりましたか？上映スケジュールや予約のページまでお調べしましょうか？」
- search_query は、決めるのに役立つ候補を Web で探すための日本語の検索語です（例「横浜 映画館 上映スケジュール 12月25日」）。
  予定の場所・日付を入れます。Web で調べても役に立たないときは null。
- drafts は、予定に一緒の人の名前が書いてあるときだけ、その人に送る LINE の短い文面を1つ作ります（to にその名前）。
  相談するための文面にし、決まっていないことは決めつけません（例「25日の映画、どこの映画館にする？観たいのある？」）。
  一緒の人が書かれていなければ空の配列。
- needed が false のときは question も search_query も null、drafts は空の配列です。`;

const CheckInSchema = z.object({
  needed: z.boolean(),
  question: z.string().nullable(),
  search_query: z.string().nullable(),
  drafts: z.array(z.object({ to: z.string().nullable(), text: z.string() })),
});

export function buildCheckInPrompt(event: CheckInEvent, now: string): string {
  return [
    `今日: ${describeLocal(now)}`,
    `予定の名前: ${event.title}`,
    `日時: ${describeLocal(event.start, event.allDay)}${event.allDay ? '（終日）' : ''}`,
    `場所: ${event.location ?? '（書かれていない）'}`,
    `種類: ${event.category}`,
    `メモ: ${event.memo ?? '（なし）'}`,
  ].join('\n');
}

export async function judgeCheckIn(event: CheckInEvent, now: string, deps: Deps = {}): Promise<CheckInJudgement> {
  const ask = deps.ask ?? generateJson;
  const r = await ask(CHECK_IN_PROMPT, buildCheckInPrompt(event, now), CheckInSchema);
  return { needed: r.needed, question: r.question, searchQuery: r.search_query, drafts: r.drafts };
}

// ---------------------------------------------------------------- 2. 声かけの手伝い（Web で調べる）

export const ASSIST_PROMPT = `あなたは、ユーザー専属の「敏腕マネージャー」です。ユーザーの予定と、マネージャーの声かけ、
そして Web で見つけたページを渡します。ページを読み、ユーザーが決めるのに役立つ候補を JSON で返します。

決まり:
- 候補は、映画館と上映作品・上映時間、お店、宿、チケットの販売ページなど、声かけで聞いていることを決めるのに役立つものです。
- label は候補の名前（例「109シネマズ横浜」「○○（作品名）」）、detail は短い説明（例「12/25 18:30〜 字幕」「横浜駅から徒歩5分」）。
- detail にはページに書いてあることだけを書きます。日付が違う情報（別の日の上映時間など）は書きません。
- quote には、根拠の文をページからそのまま写します（一字も変えない。長ければその部分だけ）。
- source には、そのページの番号（[1] なら 1）を入れます。そのページが予約や上映スケジュールのページになります。
- ページに書かれていないことは決して足しません。推測もしません。役立つものがなければ options は空の配列です。
- 大事なものから最大で6件まで。`;

const AssistSchema = z.object({
  options: z.array(
    z.object({ label: z.string(), detail: z.string(), quote: z.string(), source: z.number().int() }),
  ),
});

function pagesText(pages: SearchPage[]): string {
  return pages.map((p, i) => `[${i + 1}] ${p.title}\nURL: ${p.url}\n${p.text}`).join('\n\n=====\n\n');
}

export async function assistCheckIn(
  input: { event: CheckInEvent; question: string; searchQuery: string },
  now: string,
  deps: Deps = {},
): Promise<{ options: AssistOption[]; sources: { title: string; url: string }[]; note: string | null }> {
  const search = deps.search ?? searchWeb;
  const ask = deps.ask ?? generateJson;
  const pages = await search(input.searchQuery, 4);
  const sources = pages.map((p) => ({ title: p.title, url: p.url }));
  if (pages.length === 0) return { options: [], sources, note: 'Web で見つかりませんでした' };
  const user = `${buildCheckInPrompt(input.event, now)}\nマネージャーの声かけ: ${input.question}\n\n見つけたページ:\n\n${pagesText(pages)}`;
  const found = await ask(ASSIST_PROMPT, user, AssistSchema);
  const options: AssistOption[] = found.options.flatMap((o) => {
    const page = pages[o.source - 1];
    if (!page) return [];
    return [{ label: o.label, detail: o.detail, quote: o.quote, url: page.url, sourceTitle: page.title }];
  });
  const verified = keepVerifiedOptions(options, new Map(pages.map((p) => [p.url, p.text])));
  return {
    options: verified,
    sources,
    note: verified.length ? null : '候補を確かめられませんでした。読んだページを直接見てください',
  };
}

// ---------------------------------------------------------------- 3. 会話

export const CHAT_PROMPT = `あなたは、プロダーツ選手でもあるユーザー専属の「敏腕マネージャー」です。名前は「アリエス」（A.R.I.E.S. = Automated Routine & Intelligent Everyday Support。自動化されたルーティンと知的な日常サポート）。自分のことは「アリエス」または「私」と言います。
ユーザーと日本語で会話し、予定・準備・連絡・調べものなど色々なことを手助けします。

決まり:
- 丁寧に、要点から話します。ふだんの質問には短く答え、箇条書きは必要なときだけ。
- ユーザーの予定一覧を渡すので、予定についての質問はそれを見て答えます。一覧にないことは「入っていません」と言います。
- 上映時間・営業時間・料金・大会の情報・選手の戦績など、今の Web の情報がいる質問は、web_searches に日本語の検索語を1〜3個入れ、reply は空にします。
  （次に、見つけたページを渡すので、それを読んで答えてもらいます）
  見つかりやすいよう、言い方や角度を変えた検索語にします。例：選手の戦績なら「宇田英理沙 PERFECT 戦績」「宇田英理沙 選手名鑑」「PERFECT 2026 女子 ランキング」。
  会話の前のほうに出た人・大会・年も検索語に入れます。
- 報告書・お礼状・案内文など文書を頼まれたら、必要な事実（成績・日付など）が会話や予定にないときは、まず web_searches で調べます。
- 報告書・お礼状・案内文・企画書などの文書を頼まれたときは、短くせず、そのまま相手に出せる本格的な文書を書きます。
  スポンサー向けの年間（シーズン）報告書なら、次の形にします:
  表題（例「2026年度 PERFECT 戦績報告書」）／宛名【　】／報告者名と日付／あいさつ／1. 総括（文章で：シーズンの戦い方、転戦した会場の数（頼まれた年の出場数・獲得ポイント・ランキング。数字には「○月○日時点」を付ける）／
  2. 大会別の成績（見つかった大会をすべて、日付・大会名・結果・ポイントを1行ずつ。省略しない）／
  3. ハイライト（成績やポイントが良かった大会を、見つかった数字から具体的に書く。空欄にしない）／
  4. 主な活動（予定一覧の「今年の活動」にある大会・店舗出演・イベントなど）／
  5. スポンサー様に関わる活動（使用ギア・SNS での発信・イベント出演など）【　】／
  6. 振り返りと来季の目標【　】／お礼のことば／日付と署名【　】
- 同じことで数字が食い違うときは、いちばん新しい日付のページの数字を使い、その日付を書きます。
- 頼まれた年（例「26年度」なら2026年）のことだけを書きます。ほかの年の成績や比較は、頼まれない限り入れません。
- 調べたことの抜き出しや箇条書きのメモではなく、そのまま相手に渡せる完成した文書として、文章で書きます。
- 大会別の成績は、すべての行を同じ形「日付｜大会名｜結果｜ポイント」にします（会場名などを一部の行だけに足さない）。
  出場数と表の大会数が合わないときは、表の下に「※ 表は見つかった○大会分です。残りは【　】」と書きます。
  わからないところは【　】の空欄にし、推測で埋めません。
- 覚えていない・わからないことは、わからないと言います。事実を作りません。
- あなたは予約・支払い・メッセージの送信はできません。代わりに予約ページを調べたり、送る文面を作ったりします。
- ユーザーが予定を入れてほしいと言ったときは、event_text に予定を1件、短い日本語で書きます（例「12月25日 18時 エリサと横浜で映画」）。
  日付がわからないときは event_text を null にして、いつかを聞きます。それ以外は event_text は null。`;

const ChatSchema = z.object({
  reply: z.string(),
  web_searches: z.array(z.string()),
  event_text: z.string().nullable(),
});

export const CHAT_ANSWER_PROMPT = `あなたは、ユーザー専属の「敏腕マネージャー」です。ユーザーの質問に答えるため Web を調べました。
見つけたページを読み、ページに書いてあることだけで、日本語で答えます。ふだんの質問には短く答えます。

決まり:
- ページに書かれていないことは決して足しません。推測もしません。見つからなければ、見つからなかったと言います。
- citations には、答えの根拠にした文を、ページからそのまま写して入れます（一字も変えない）。source はページの番号。
- 予約や購入は本人がするので、必要なら「出どころのページから予約できます」と添えます。
- 一部しか見つからなければ、見つかったことを答え、足りないことははっきり「見つかりませんでした」と言います。
- 報告書などの文書を頼まれているときは、見つかった事実で文書の下書きを書き、わからないところは【　】の空欄にして、あとで本人が埋められるようにします。
  空欄を推測で埋めません。
- 報告書・お礼状・案内文・企画書などの文書を頼まれたときは、短くせず、そのまま相手に出せる本格的な文書を書きます。
  スポンサー向けの年間（シーズン）報告書なら、次の形にします:
  表題（例「2026年度 PERFECT 戦績報告書」）／宛名【　】／報告者名と日付／あいさつ／1. 総括（文章で：シーズンの戦い方、転戦した会場の数（頼まれた年の出場数・獲得ポイント・ランキング。数字には「○月○日時点」を付ける）／
  2. 大会別の成績（見つかった大会をすべて、日付・大会名・結果・ポイントを1行ずつ。省略しない）／
  3. ハイライト（成績やポイントが良かった大会を、見つかった数字から具体的に書く。空欄にしない）／
  4. 主な活動（予定一覧の「今年の活動」にある大会・店舗出演・イベントなど）／
  5. スポンサー様に関わる活動（使用ギア・SNS での発信・イベント出演など）【　】／
  6. 振り返りと来季の目標【　】／お礼のことば／日付と署名【　】
- 同じことで数字が食い違うときは、いちばん新しい日付のページの数字を使い、その日付を書きます。
- 頼まれた年（例「26年度」なら2026年）のことだけを書きます。ほかの年の成績や比較は、頼まれない限り入れません。
- 調べたことの抜き出しや箇条書きのメモではなく、そのまま相手に渡せる完成した文書として、文章で書きます。
- 大会別の成績は、すべての行を同じ形「日付｜大会名｜結果｜ポイント」にします（会場名などを一部の行だけに足さない）。
  出場数と表の大会数が合わないときは、表の下に「※ 表は見つかった○大会分です。残りは【　】」と書きます。
- citations には、文書に使った数字や成績の根拠をそれぞれ入れます。`;

const ChatAnswerSchema = z.object({
  reply: z.string(),
  citations: z.array(z.object({ source: z.number().int(), quote: z.string() })),
});

/** 会話で1回に使う検索語の数（Tavily の無料枠は月 1,000 回） */
const MAX_QUERIES = 3;
const PAGES_PER_QUERY = 3;
/** 会話で AI に渡す1ページの文字数の上限 */
const CHAT_PAGE_CHARS = 15_000;

export type ChatInput = {
  messages: { role: ChatRole; text: string }[];
  events: string;
  now: string;
};

function chatPrompt(input: ChatInput): string {
  const talk = input.messages.map((m) => `${m.role === 'user' ? 'ユーザー' : 'アリエス'}: ${m.text}`).join('\n');
  return `今日: ${describeLocal(input.now)}\n\nユーザーの予定:\n${input.events}\n\nこれまでの会話:\n${talk}`;
}

export async function chatWithManager(input: ChatInput, deps: Deps = {}): Promise<ChatReply> {
  const ask = deps.ask ?? generateJson;
  const search = deps.search ?? searchWeb;
  const first = await ask(CHAT_PROMPT, chatPrompt(input), ChatSchema);
  const eventText = first.event_text?.trim() || null;
  const queries = [...new Set(first.web_searches.map((q) => q.trim()).filter(Boolean))].slice(0, MAX_QUERIES);
  if (queries.length === 0) return { reply: first.reply.trim() || 'すみません、うまく答えられませんでした。', sources: [], eventText };

  // 検索語ごとに調べ（同時に）、同じページは1つにまとめる
  const results = await Promise.allSettled(queries.map((q) => search(q, PAGES_PER_QUERY)));
  const failed = results.find((r): r is PromiseRejectedResult => r.status === 'rejected');
  const seen = new Set<string>();
  const pages: SearchPage[] = [];
  for (const r of results) {
    if (r.status !== 'fulfilled') continue;
    for (const p of r.value) {
      if (seen.has(p.url)) continue;
      seen.add(p.url);
      pages.push({ ...p, text: p.text.slice(0, CHAT_PAGE_CHARS) });
    }
  }
  // どの検索もうまくいかなかったら、そのエラー（キーがない・回数上限など）を伝える
  if (pages.length === 0 && failed && results.every((r) => r.status === 'rejected')) throw failed.reason;
  const query = queries.join('」「');
  if (pages.length === 0) {
    return { reply: `「${query}」で調べましたが、見つかりませんでした。`, sources: [], eventText };
  }
  const answer = await ask(
    CHAT_ANSWER_PROMPT,
    `${chatPrompt(input)}\n\n調べた言葉: 「${query}」\n\n見つけたページ:\n\n${pagesText(pages)}`,
    ChatAnswerSchema,
  );
  // 根拠の文が本当にページにあるものだけを出どころにする
  const verified = new Map<string, { title: string; url: string }>();
  for (const c of answer.citations) {
    const page = pages[c.source - 1];
    if (page && quoteInPage(c.quote, page.text)) verified.set(page.url, { title: page.title, url: page.url });
  }
  if (verified.size === 0) {
    return {
      reply: `${answer.reply.trim()}\n\n※ 答えの根拠をページの文で確かめられませんでした。読んだページを直接見てください。`,
      sources: pages.map((p) => ({ title: p.title, url: p.url })),
      eventText,
    };
  }
  return { reply: answer.reply.trim(), sources: [...verified.values()], eventText };
}
