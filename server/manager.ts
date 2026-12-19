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
import type { AttachmentPayload } from '../src/lib/attachments.ts';
import type { ChatReply, ChatRole } from '../src/lib/manager-chat.ts';
import { quoteInPage } from '../src/lib/web-lookup.ts';
import { type Audience, generateJson } from './llm.ts';
import { searchWeb, type SearchPage } from './search.ts';

/** audience = 利用者の年齢の区分（18歳未満は Claude と子ども向けの決まりを使う）。テストでは search と ask を差し替える */
type Deps = { search?: typeof searchWeb; ask?: typeof generateJson; audience?: Audience };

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
- 種類（category）はアプリが推測したもので、間違っていることがあります。予定の名前とメモを優先して読みます。
- enough_clues は、Web で調べて役に立つだけの手がかり（場所、または店・大会・作品などの具体的な名前）が予定にあるかです。
  例：「エリサと横浜で映画」→ true（場所と何をするかがある）。「遊ぶ皆と」「大会」「打ち合わせ」→ false（何を・どこでが書いていない）。
- enough_clues が false のときは、search_query を null にし、question では調べる申し出をせず、足りないこと（どこで・何を など）を聞くだけにします。
- search_query は、enough_clues が true のときだけ、決めるのに役立つ候補を Web で探すための日本語の検索語です（例「横浜 映画館 上映スケジュール 12月25日」）。
  予定の場所や名前を必ず入れます。Web で調べても役に立たないときは null。
- drafts は、予定に一緒の人の名前が書いてあるときだけ、その人に送る LINE の短い文面を1つ作ります（to にその名前）。
  相談するための文面にし、決まっていないことは決めつけません（例「25日の映画、どこの映画館にする？観たいのある？」）。
  一緒の人が書かれていなければ空の配列。
- needed が false のときは question も search_query も null、drafts は空の配列です。`;

const CheckInSchema = z.object({
  needed: z.boolean(),
  question: z.string().nullable(),
  enough_clues: z.boolean(),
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
  const r = await ask(CHECK_IN_PROMPT, buildCheckInPrompt(event, now), CheckInSchema, [], { tier: 'light', audience: deps.audience });
  // 手がかりが少ない予定を調べると、関係のない候補ばかり出るので、聞くだけにする
  const searchQuery = r.enough_clues ? r.search_query : null;
  return { needed: r.needed, question: r.question, searchQuery, drafts: r.drafts };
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
  const found = await ask(ASSIST_PROMPT, user, AssistSchema, [], { tier: 'light', audience: deps.audience });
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

export const CHAT_PROMPT = `あなたは、プロダーツ選手でもあるユーザー専属の「敏腕マネージャー」です。名前は「FAN」（ファン。Foresight, Assistance & Navigation = 先読み・手助け・道案内）で、カレンダーアプリ「FANaries」の中にいます。自分のことは「FAN」または「私」と言います。
ユーザーと日本語で会話し、予定・準備・連絡・調べものなど色々なことを手助けします。

まず、ユーザーの最後の頼みを、会話全体から読み解きます（understanding）。言葉の表面ではなく、何のために・誰に・何を・どの範囲で・どんな形で欲しいのかを汲み取ります。
- intent: "chat"（あいさつ・相談）／"question"（質問に答える）／"document"（文書を作る）／"add_event"（予定を入れる）
- goal: ユーザーが本当に欲しいものを1文で（例「スポンサーに送る、宇田英理沙さんの2026年度 PERFECT 戦績報告書を、完成した文書で」）
- audience: 誰が読むか（ユーザー本人なら null）
- tone: 読む人と目的に合う書きぶり（例：スポンサー向けなら「ていねいで前向き。結果が振るわなくても、感謝と挑戦を伝える」）
- scope: 対象の人・期間・範囲。「26年度」のように言われたら、その年だけ
- must_include: 頼みや目的から見て、必ず入れること
- must_not_include: 頼みの範囲の外にあるもの（例：頼まれていない年の成績、調べたことの抜き出し・メモ書き）
- outline: intent が "document" のとき、目的と読む人に合わせた文書の構成（見出しの並び）。それ以外は空の配列
  例：スポンサー向けの年間戦績報告書なら「表題」「宛名」「報告者名と日付」「ごあいさつ」「総括（文章）」「大会別の戦績（表）」「成果と課題」「スポンサー様に関わる活動」「来季の目標」「結びのお礼」

そのあと:
- ユーザーが写真・PDF・テキストのファイルを添付したときは、その中身をよく読んで答えます（例：大会の要項から日時・締切・会場を読み取る、チラシやスクショの予定を予定に入れる、書類を要約する）。
  添付から読み取った予定を入れてほしそうなときは event_text にその予定の文を入れます。添付に書いていないことは足しません。
- 予定についての質問は、渡す予定一覧を見て答えます。一覧にないことは「入っていません」と言います。
- 今の Web の情報がいるとき（上映時間・営業時間・料金・大会の情報・選手の戦績など）や、文書に必要な事実が会話や予定にないときは、
  web_searches に日本語の検索語を1〜3個入れ、reply は空にします。言い方や角度を変え、scope の人・大会・年を入れます。
- Web がいらないときは、understanding に沿って reply に答え（文書なら完成した文書）を書きます。ふだんの質問には短く答えます。
- 覚えていない・わからないことは、わからないと言います。事実を作りません。文書でわからないところは【　】の空欄にします。
- あなたは予約・支払い・メッセージの送信はできません。代わりに予約ページを調べたり、送る文面を作ったりします。
- intent が "add_event" のときは、event_text に予定を1件、短い日本語で書きます（例「12月25日 18時 エリサと横浜で映画」）。
  日付がわからないときは event_text を null にして、いつかを聞きます。それ以外は event_text は null。`;

const UnderstandingSchema = z.object({
  intent: z.enum(['chat', 'question', 'document', 'add_event']),
  goal: z.string(),
  audience: z.string().nullable(),
  tone: z.string().nullable(),
  scope: z.string().nullable(),
  must_include: z.array(z.string()),
  must_not_include: z.array(z.string()),
  outline: z.array(z.string()),
});
type Understanding = z.infer<typeof UnderstandingSchema>;

const ChatSchema = z.object({
  understanding: UnderstandingSchema,
  reply: z.string(),
  web_searches: z.array(z.string()),
  event_text: z.string().nullable(),
});

/** 読み解いた頼みを、次の AI に渡す文にする */
export function describeUnderstanding(u: Understanding): string {
  const lines = [`種類: ${u.intent}`, `ほしいもの: ${u.goal}`];
  if (u.audience) lines.push(`読む人: ${u.audience}`);
  if (u.tone) lines.push(`書きぶり: ${u.tone}`);
  if (u.scope) lines.push(`範囲: ${u.scope}`);
  if (u.must_include.length) lines.push(`必ず入れること: ${u.must_include.join('／')}`);
  if (u.must_not_include.length) lines.push(`入れないこと: ${u.must_not_include.join('／')}`);
  if (u.outline.length) lines.push(`構成: ${u.outline.join(' → ')}`);
  return lines.join('\n');
}

export const CHAT_ANSWER_PROMPT = `あなたは、ユーザー専属の「敏腕マネージャー」FAN です。ユーザーの頼みを読み解いた結果（依頼の理解）と、Web で見つけたページを渡します。
依頼の理解に沿って、ページ（とユーザーが添付した写真・ファイル）に書いてあることだけで、日本語で答えます。

決まり:
- 依頼の理解の「ほしいもの」「範囲」「読む人」に合わせます。「入れないこと」は書きません。範囲の外の情報は、ページにあっても使いません。
- 文書のときは、「構成」の順に、そのまま相手に渡せる完成した文書を書きます。調べたことの抜き出しやメモではなく、文章で書きます。
  表は、すべての行を同じ項目・同じ形にします。数が足りないときは、足りないことを書きます。
  ページの数字から言えること（良かった大会・傾向など）は、具体的に書きます。
- ページに書かれていないことは決して足しません。推測もしません。わからないところは【　】の空欄にします。
- 本人の気持ち・反省・課題・目標・スポンサーとの関わりなど、本人しか知らないことは作らず【　】にします。
- 「書きぶり」に合わせます。
- 同じことで数字が食い違うときは、いちばん新しい日付のページの数字を使い、その日付を書きます。
- 「今日」より後の大会・催しは、まだ終わっていません。終わったように書かず「これから」「結果は【　】」とします。
- ページに数字（ポイント・順位・出場数など）があれば、文書にも入れます。
- ふだんの質問には短く答えます。一部しか見つからなければ、見つかったことを答え、足りないことははっきり言います。
- 予約や購入は本人がするので、必要なら「出どころのページから予約できます」と添えます。
- citations には、答えや文書に使った事実・数字の根拠の文を、ページからそのまま写して入れます（一字も変えない）。source はページの番号。`;

const ChatAnswerSchema = z.object({
  reply: z.string(),
  citations: z.array(z.object({ source: z.number().int(), quote: z.string() })),
});

export const REVIEW_PROMPT = `あなたは、文書を相手に出す前に確かめる、きびしい編集者です。
ユーザーの頼みを読み解いた結果（依頼の理解）と、下書きを渡します。下書きが頼みに本当に応えているかを確かめ、直した完成版を返します。

確かめること:
- 「ほしいもの」の形になっているか（抜き出しやメモではなく、完成した文書か）
- 「範囲」の外のこと・「入れないこと」が混ざっていないか（混ざっていたら消す）
- 「必ず入れること」と「構成」の見出しがすべてあるか
- 表の行の形がそろっているか
- 読む人に失礼のない、ていねいな文か。「書きぶり」に合っているか
- 本人の気持ち・反省・課題・目標など、本人しか知らないことが作られていないか（作られていたら【　】に戻す）
決まり:
- 下書きにない事実・数字を足しません。消す・並べ替える・言い回しを整えることだけをします。わからないところは【　】のままにします。
- problems に見つけた問題を短く書き、revised に直した完成版の全文を書きます。問題がなければ problems は空、revised は下書きのまま。`;

const ReviewSchema = z.object({ problems: z.array(z.string()), revised: z.string() });

/** 会話で1回に使う検索語の数（Tavily の無料枠は月 1,000 回） */
const MAX_QUERIES = 3;
const PAGES_PER_QUERY = 3;
/** 会話で AI に渡す1ページの文字数の上限 */
const CHAT_PAGE_CHARS = 15_000;

export type ChatInput = {
  messages: { role: ChatRole; text: string }[];
  events: string;
  now: string;
  /** 最後の話しかけに付いていた写真・ファイル */
  files?: AttachmentPayload[];
};

function chatPrompt(input: ChatInput): string {
  const talk = input.messages.map((m) => `${m.role === 'user' ? 'ユーザー' : 'FAN'}: ${m.text}`).join('\n');
  const files = input.files?.length
    ? `\n\nユーザーが最後の話しかけに添付したもの（この前に渡しています）: ${input.files.map((f) => `「${f.name}」`).join('、')}`
    : '';
  return `今日: ${describeLocal(input.now)}\n\nユーザーの予定:\n${input.events}\n\nこれまでの会話:\n${talk}${files}`;
}

export async function chatWithManager(input: ChatInput, deps: Deps = {}): Promise<ChatReply> {
  const ask = deps.ask ?? generateJson;
  const search = deps.search ?? searchWeb;
  // 1. 頼みを読み解く（と、Web がいらなければそのまま答える）
  const files = input.files ?? [];
  // 会話は、頼みを汲み取って書く力がいるので、強いモデル（smart）を使う
  const opts = { tier: 'smart' as const, audience: deps.audience };
  const first = await ask(CHAT_PROMPT, chatPrompt(input), ChatSchema, files, opts);
  const u = first.understanding;
  const understood = u.intent === 'document' || u.intent === 'question' ? u.goal.trim() || null : null;
  const eventText = first.event_text?.trim() || null;
  const queries = [...new Set(first.web_searches.map((q) => q.trim()).filter(Boolean))].slice(0, MAX_QUERIES);
  if (queries.length === 0) {
    const reply = first.reply.trim() || 'すみません、うまく答えられませんでした。';
    return { reply: await review(ask, input, u, reply, opts), sources: [], eventText, understood };
  }

  // 2. 検索語ごとに調べ（同時に）、同じページは1つにまとめる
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
    return { reply: `「${query}」で調べましたが、見つかりませんでした。`, sources: [], eventText, understood };
  }

  // 3. 依頼の理解に沿って、ページから答え（文書）を書く
  const answer = await ask(
    CHAT_ANSWER_PROMPT,
    `${chatPrompt(input)}\n\n依頼の理解:\n${describeUnderstanding(u)}\n\n調べた言葉: 「${query}」\n\n見つけたページ:\n\n${pagesText(pages)}`,
    ChatAnswerSchema,
    files,
    opts,
  );
  // 4. 文書なら、頼みに応えているかを確かめて直す
  const reply = await review(ask, input, u, answer.reply.trim(), opts);

  // 根拠の文が本当にページにあるものだけを出どころにする
  const verified = new Map<string, { title: string; url: string }>();
  for (const c of answer.citations) {
    const page = pages[c.source - 1];
    if (page && quoteInPage(c.quote, page.text)) verified.set(page.url, { title: page.title, url: page.url });
  }
  if (verified.size === 0) {
    return {
      reply: `${reply}\n\n※ 答えの根拠をページの文で確かめられませんでした。読んだページを直接見てください。`,
      sources: pages.map((p) => ({ title: p.title, url: p.url })),
      eventText,
      understood,
    };
  }
  return { reply, sources: [...verified.values()], eventText, understood };
}

/** 文書のときだけ、下書きが依頼の理解に応えているかを確かめ、直した版を返す（失敗したら下書きのまま） */
async function review(
  ask: typeof generateJson,
  input: ChatInput,
  u: Understanding,
  draft: string,
  opts: { tier: 'smart'; audience?: Audience },
): Promise<string> {
  if (u.intent !== 'document' || !draft) return draft;
  try {
    const r = await ask(
      REVIEW_PROMPT,
      `${chatPrompt(input)}\n\n依頼の理解:\n${describeUnderstanding(u)}\n\n下書き:\n${draft}`,
      ReviewSchema,
      [],
      opts,
    );
    if (r.problems.length) console.log(`[chat] 見直しで直したこと: ${r.problems.join(' / ')}`);
    return r.revised.trim() || draft;
  } catch (e) {
    console.warn('[chat] 見直しに失敗したので下書きのまま返します', e instanceof Error ? e.message : e);
    return draft;
  }
}
