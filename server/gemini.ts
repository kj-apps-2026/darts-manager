/**
 * Gemini（Google）で読み取る。開発中に無料枠で試すため。
 * responseJsonSchema（構造化出力）で、決めた形の JSON しか返らないようにしている。
 */
import { ApiError, GoogleGenAI, ThinkingLevel } from '@google/genai';
import { z } from 'zod';

import type { AttachmentPayload } from '../src/lib/attachments.ts';
import { buildUserPrompt, type ParsedEvent, SYSTEM_PROMPT } from '../src/lib/nl-event.ts';
import { ParsedEventSchema, ParseError, ProviderError } from './schema.ts';

let client: GoogleGenAI | null = null;
// "$schema" の行は Gemini では不要なので外す
const { $schema: _unused, ...jsonSchema } = z.toJSONSchema(ParsedEventSchema);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** 考える量を最小にすると速い。対応していないモデルでは外してやり直す */
let useThinkingLevel = true;

/**
 * Gemini を呼ぶ。無料枠では「混み合っています」(503) がときどき返るので、少し待って2回までやり直す。
 */
async function generateWithRetry(
  client: GoogleGenAI,
  model: string,
  contents: string | { role: 'user'; parts: ({ text: string } | { inlineData: { mimeType: string; data: string } })[] }[],
  systemInstruction = SYSTEM_PROMPT,
  responseJsonSchema: unknown = jsonSchema,
): Promise<string | undefined> {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await client.models.generateContent({
        model,
        contents,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseJsonSchema,
          ...(useThinkingLevel ? { thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL } } : {}),
        },
      });
      return response.text;
    } catch (error) {
      if (error instanceof ApiError && error.status === 400 && useThinkingLevel && /think/i.test(error.message)) {
        console.warn('[gemini] このモデルは thinkingLevel を使えないので外します');
        useThinkingLevel = false;
        continue;
      }
      const busy = error instanceof ApiError && (error.status === 503 || error.status === 500);
      if (!busy || attempt >= 2) throw error;
      console.warn(`[gemini] 混み合っているのでやり直します (${attempt + 1}回目)`);
      await sleep(600 * (attempt + 1));
    }
  }
}

export async function parseWithGemini(text: string, now: Date, timeZone: string): Promise<ParsedEvent> {
  return jsonWithGemini(SYSTEM_PROMPT, buildUserPrompt(text, now, timeZone), ParsedEventSchema, jsonSchema);
}

/** 指示（system）と入力（user）を渡し、schema の形の JSON を返させる */
export async function jsonWithGemini<T>(
  system: string,
  user: string,
  schema: z.ZodType<T>,
  precomputedJsonSchema?: unknown,
  files: AttachmentPayload[] = [],
): Promise<T> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new ProviderError('GEMINI_API_KEY がありません', 500);
  // GEMINI_BASE_URL はテスト用（ふだんは空のまま）
  const baseUrl = process.env.GEMINI_BASE_URL;
  // 遅いモデルや混雑で、返事がいつまでも来ないことがあるので、90秒で打ち切る
  client ??= new GoogleGenAI({ apiKey, httpOptions: { timeout: 90_000, ...(baseUrl ? { baseUrl } : {}) } });
  const model = process.env.LLM_MODEL || 'gemini-3.5-flash-lite';
  let responseSchema = precomputedJsonSchema;
  if (!responseSchema) {
    const { $schema: _s, ...rest } = z.toJSONSchema(schema);
    responseSchema = rest;
  }
  let raw: string | undefined;
  try {
    // 添付があれば、写真やファイルの中身（inlineData）を文の前に並べて渡す
    const contents = files.length
      ? [
          {
            role: 'user' as const,
            parts: [
              ...files.map((f) => ({ inlineData: { mimeType: f.mimeType, data: f.data } })),
              { text: user },
            ],
          },
        ]
      : user;
    raw = await generateWithRetry(client, model, contents, system, responseSchema);
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 429) throw new ProviderError('Gemini の無料枠の回数上限です', 429);
      if (error.status === 400 || error.status === 401 || error.status === 403) {
        throw new ProviderError(`Gemini のキーか設定が正しくありません (${error.status}): ${error.message}`, 500);
      }
      if (error.status === 503) throw new ProviderError('Gemini が混み合っています', 503);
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
  const result = schema.safeParse(data);
  if (!result.success) throw new ParseError('読み取りに失敗しました');
  return result.data;
}
