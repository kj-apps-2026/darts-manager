/**
 * Gemini（Google）で読み取る。開発中に無料枠で試すため。
 * responseJsonSchema（構造化出力）で、決めた形の JSON しか返らないようにしている。
 */
import { ApiError, GoogleGenAI } from '@google/genai';
import { z } from 'zod';

import { buildUserPrompt, type ParsedEvent, SYSTEM_PROMPT } from '../src/lib/nl-event.ts';
import { ParsedEventSchema, ParseError, ProviderError } from './schema.ts';

let client: GoogleGenAI | null = null;
// "$schema" の行は Gemini では不要なので外す
const { $schema: _unused, ...jsonSchema } = z.toJSONSchema(ParsedEventSchema);

export async function parseWithGemini(text: string, now: Date, timeZone: string): Promise<ParsedEvent> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new ProviderError('GEMINI_API_KEY がありません', 500);
  // GEMINI_BASE_URL はテスト用（ふだんは空のまま）
  const baseUrl = process.env.GEMINI_BASE_URL;
  client ??= new GoogleGenAI({ apiKey, ...(baseUrl ? { httpOptions: { baseUrl } } : {}) });
  const model = process.env.LLM_MODEL || 'gemini-3.5-flash-lite';
  let raw: string | undefined;
  try {
    const response = await client.models.generateContent({
      model,
      contents: buildUserPrompt(text, now, timeZone),
      config: {
        systemInstruction: SYSTEM_PROMPT,
        responseMimeType: 'application/json',
        responseJsonSchema: jsonSchema,
      },
    });
    raw = response.text;
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 429) throw new ProviderError('Gemini の無料枠の回数上限です', 429);
      if (error.status === 400 || error.status === 401 || error.status === 403) {
        throw new ProviderError(`Gemini のキーか設定が正しくありません (${error.status}): ${error.message}`, 500);
      }
      throw new ProviderError(`Gemini の API エラー ${error.status}: ${error.message}`, 502);
    }
    throw error;
  }
  if (!raw) throw new ParseError('この文は読み取れませんでした');
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new ParseError('読み取りに失敗しました');
  }
  const result = ParsedEventSchema.safeParse(data);
  if (!result.success) throw new ParseError('読み取りに失敗しました');
  return result.data;
}
