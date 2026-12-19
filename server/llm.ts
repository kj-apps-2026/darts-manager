/**
 * どの AI で読み取るかを選ぶ。server/.env の LLM_PROVIDER で切り替える。
 *   claude … Anthropic の Claude（Max の API クレジットや前払いで使うとき）
 *   gemini … Google の Gemini（無料枠で開発するとき）
 * LLM_PROVIDER が空なら、ANTHROPIC_API_KEY があるときは claude、ないときは gemini。
 *
 * 18歳未満の利用者（audience が 'minor'）は、LLM_PROVIDER にかかわらず必ず Claude を使う。
 * Gemini API の規約は 18歳未満が使うアプリでの利用を認めていないため。
 * そのときは、子ども向けの安全の決まり（MINOR_SAFETY_PROMPT）を指示の最後に足す。
 */
import type { ParsedEvent } from '../src/lib/nl-event.ts';
import type { z } from 'zod';

import type { AttachmentPayload } from '../src/lib/attachments.ts';
import { buildUserPrompt, SYSTEM_PROMPT } from '../src/lib/nl-event.ts';
import { jsonWithClaude } from './claude.ts';
import { jsonWithGemini } from './gemini.ts';
import { ParsedEventSchema, ProviderError } from './schema.ts';

export { ParseError, ProviderError } from './schema.ts';

export type Provider = 'claude' | 'gemini';

type Env = Record<string, string | undefined>;

/** 利用者の年齢の区分。アプリの同意画面で選んだもの（fanaries.ageGroup） */
export type Audience = 'adult' | 'minor';

/**
 * 仕事の重さ。
 *   light … 予定の読み取り・声かけの判断・締切探しなど、短く決まった形で答える仕事（Claude Haiku）
 *   smart … FAN との会話や文書づくりなど、よく考えて書く仕事（Claude Sonnet）
 */
export type Tier = 'light' | 'smart';

export type AskOptions = { tier?: Tier; audience?: Audience };

export function defaultProvider(env: Env = process.env): Provider {
  if (env.LLM_PROVIDER === 'claude' || env.LLM_PROVIDER === 'gemini') return env.LLM_PROVIDER;
  return env.ANTHROPIC_API_KEY ? 'claude' : 'gemini';
}

export const PROVIDER = defaultProvider();

/** この利用者に使う AI。18歳未満は必ず Claude */
export function providerFor(audience: Audience, base: Provider = PROVIDER): Provider {
  return audience === 'minor' ? 'claude' : base;
}

/** アプリが送った年齢の区分を読む。わからないとき（古いアプリなど）は、安全のため 18歳未満として扱う */
export function readAudience(v: unknown): Audience {
  return v === 'adult' ? 'adult' : 'minor';
}

/** Claude で使うモデル。.env で変えられる（LLM_MODEL は前からある「軽い仕事」用の設定） */
export function claudeModel(tier: Tier, env: Env = process.env): string {
  if (tier === 'smart') return env.LLM_MODEL_SMART || 'claude-sonnet-5-5';
  return env.LLM_MODEL_LIGHT || (env.LLM_MODEL?.startsWith('claude') ? env.LLM_MODEL : '') || 'claude-haiku-5-5';
}

/**
 * 18歳未満の利用者と話すときの決まり。Anthropic が未成年向けのサービスに求める安全対策
 * （AI であることを伝える・年齢に合わない内容を出さない・危ないときは大人や窓口につなぐ）に沿う。
 */
export const MINOR_SAFETY_PROMPT = `

【18歳未満の利用者への決まり（ほかの指示より優先します）】
この利用者は18歳未満です。次を必ず守ります。
- あなたは AI です。人間のふりをしません。聞かれたら、AI であることをはっきり伝えます。友だち・恋人・家族の代わりになるような振る舞いはしません。
- 性的な内容、暴力をあおる内容、お酒・たばこ・薬物・ギャンブル（賭けごと）、危ない行為のやり方は、書きません・調べません。
- 18歳未満が使えない場所やサービス（お酒を出す夜のお店、賭けごとなど）の予約や案内はしません。
- 住所・学校名・電話番号などの個人情報を聞き出しません。ネットで知り合った人と会う手伝いはしません。
- 料金のかかる申し込み・購入の話では、保護者の方に相談するよう添えます。
- いじめ・虐待・強い悩み・自分を傷つけたい気持ちなどが読み取れたら、やさしく受け止めたうえで、信頼できる大人（保護者・先生）に話すことをすすめ、
  「24時間子供SOSダイヤル 0120-0-78310（なやみ言おう）」や、命の危険があるときは 110番・119番 を伝えます。
- 年齢に合った、やさしく分かりやすい言葉で答えます。`;

type Deps = { claude?: typeof jsonWithClaude; gemini?: typeof jsonWithGemini; base?: Provider };

/**
 * 決めた形（schema）の JSON を AI に返させる。締切の読み取りなどに使う。
 * files（写真・PDF・テキスト）を渡すと、AI がその中身も読む。
 */
export function generateJson<T>(
  system: string,
  user: string,
  schema: z.ZodType<T>,
  files: AttachmentPayload[] = [],
  options: AskOptions = {},
  deps: Deps = {},
): Promise<T> {
  const audience = options.audience ?? 'minor';
  const tier = options.tier ?? 'light';
  const provider = providerFor(audience, deps.base ?? PROVIDER);
  const fullSystem = audience === 'minor' ? system + MINOR_SAFETY_PROMPT : system;
  if (provider === 'claude') {
    if (audience === 'minor' && !process.env.ANTHROPIC_API_KEY && !deps.claude) {
      throw new ProviderError('18歳未満の方の AI 機能には ANTHROPIC_API_KEY が必要です', 503);
    }
    return (deps.claude ?? jsonWithClaude)(fullSystem, user, schema, files, { model: claudeModel(tier), tier });
  }
  return (deps.gemini ?? jsonWithGemini)(fullSystem, user, schema, undefined, files);
}

export function parseEventText(text: string, now: Date, timeZone: string, audience: Audience = 'minor'): Promise<ParsedEvent> {
  return generateJson(SYSTEM_PROMPT, buildUserPrompt(text, now, timeZone), ParsedEventSchema, [], { tier: 'light', audience });
}
