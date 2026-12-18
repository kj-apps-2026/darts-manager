/**
 * どの AI で読み取るかを選ぶ。server/.env の LLM_PROVIDER で切り替える。
 *   gemini … Google の Gemini（無料枠で開発するとき）
 *   claude … Anthropic の Claude（Max の API クレジットや前払いで使うとき）
 */
import type { ParsedEvent } from '../src/lib/nl-event.ts';
import type { z } from 'zod';

import type { AttachmentPayload } from '../src/lib/attachments.ts';
import { jsonWithClaude, parseWithClaude } from './claude.ts';
import { jsonWithGemini, parseWithGemini } from './gemini.ts';

export { ParseError, ProviderError } from './schema.ts';

export const PROVIDER = process.env.LLM_PROVIDER === 'claude' ? 'claude' : 'gemini';

export function parseEventText(text: string, now: Date, timeZone: string): Promise<ParsedEvent> {
  return PROVIDER === 'claude' ? parseWithClaude(text, now, timeZone) : parseWithGemini(text, now, timeZone);
}

/**
 * 決めた形（schema）の JSON を AI に返させる。締切の読み取りなどに使う。
 * files（写真・PDF・テキスト）を渡すと、AI がその中身も読む。
 */
export function generateJson<T>(system: string, user: string, schema: z.ZodType<T>, files: AttachmentPayload[] = []): Promise<T> {
  return PROVIDER === 'claude'
    ? jsonWithClaude(system, user, schema, files)
    : jsonWithGemini(system, user, schema, undefined, files);
}
