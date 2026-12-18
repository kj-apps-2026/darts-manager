/**
 * AI（Claude）に文を渡し、予定の JSON を受け取る部分。
 * Structured Outputs（構造化出力）で、決めた形の JSON しか返らないようにしている。
 */
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { z } from 'zod';

import { buildUserPrompt, CATEGORY_IDS, type ParsedEvent, SYSTEM_PROMPT } from '../src/lib/nl-event.ts';

const ParsedEventSchema = z.object({
  title: z.string(),
  start_datetime: z.string(),
  end_datetime: z.string(),
  location: z.string().nullable(),
  all_day: z.boolean(),
  category: z.enum(CATEGORY_IDS),
});

const MODEL = process.env.LLM_MODEL || 'claude-haiku-5-5';

// ANTHROPIC_API_KEY を環境変数（.env）から読む
const client = new Anthropic();

export class ParseError extends Error {}

export async function parseEventText(text: string, now: Date, timeZone: string): Promise<ParsedEvent> {
  // Haiku には自動の代わりのモデル（fallbacks）がないので、それ以外のときだけ付ける
  const useFallbacks = !MODEL.startsWith('claude-haiku');
  const response = await client.beta.messages.parse({
    model: MODEL,
    max_tokens: 4000,
    ...(useFallbacks ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
    // 簡単な読み取りなので、考える量は少なめにして速く返す
    output_config: { effort: 'low', format: betaZodOutputFormat(ParsedEventSchema) },
    system: SYSTEM_PROMPT,
    messages: [{ role: 'user', content: buildUserPrompt(text, now, timeZone) }],
  });
  if (response.stop_reason === 'refusal') throw new ParseError('この文は読み取れませんでした');
  if (response.stop_reason === 'max_tokens') throw new ParseError('文が長すぎて読み取れませんでした');
  if (!response.parsed_output) throw new ParseError('読み取りに失敗しました');
  return response.parsed_output;
}
