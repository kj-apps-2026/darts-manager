/**
 * どの AI で読み取るかを選ぶ。server/.env の LLM_PROVIDER で切り替える。
 *   gemini … Google の Gemini（無料枠で開発するとき）
 *   claude … Anthropic の Claude（Max の API クレジットや前払いで使うとき）
 */
import type { ParsedEvent } from '../src/lib/nl-event.ts';
import { parseWithClaude } from './claude.ts';
import { parseWithGemini } from './gemini.ts';

export { ParseError, ProviderError } from './schema.ts';

export const PROVIDER = process.env.LLM_PROVIDER === 'claude' ? 'claude' : 'gemini';

export function parseEventText(text: string, now: Date, timeZone: string): Promise<ParsedEvent> {
  return PROVIDER === 'claude' ? parseWithClaude(text, now, timeZone) : parseWithGemini(text, now, timeZone);
}
