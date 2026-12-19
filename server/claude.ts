/**
 * Claude（Anthropic）で読み取る。
 * Structured Outputs（構造化出力）で、決めた形の JSON しか返らないようにしている。
 */
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import type { z } from 'zod';

import { type AttachmentPayload, isImageType, isTextType } from '../src/lib/attachments.ts';
import { ParseError, ProviderError } from './schema.ts';

let client: Anthropic | null = null;

/** 添付を Claude に渡す形（写真は image、PDF は document、テキストは文字のまま）にする */
function attachmentBlocks(files: AttachmentPayload[]): Anthropic.Beta.BetaContentBlockParam[] {
  return files.map((f): Anthropic.Beta.BetaContentBlockParam => {
    if (isImageType(f.mimeType)) {
      return {
        type: 'image',
        source: { type: 'base64', media_type: f.mimeType as 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp', data: f.data },
      };
    }
    if (isTextType(f.mimeType)) {
      return { type: 'text', text: `添付ファイル「${f.name}」:\n${Buffer.from(f.data, 'base64').toString('utf8')}` };
    }
    return { type: 'document', title: f.name, source: { type: 'base64', media_type: 'application/pdf', data: f.data } };
  });
}

export type ClaudeOptions = {
  /** 使うモデル。なければ Claude Haiku */
  model?: string;
  /** light = 短く決まった形の仕事（考える量は少なめ）、smart = 会話や文書（ほどほどに考える） */
  tier?: 'light' | 'smart';
};

/** 指示（system）と入力（user）を渡し、schema の形の JSON を返させる */
export async function jsonWithClaude<T>(
  system: string,
  user: string,
  schema: z.ZodType<T>,
  files: AttachmentPayload[] = [],
  options: ClaudeOptions = {},
): Promise<T> {
  if (!process.env.ANTHROPIC_API_KEY) throw new ProviderError('ANTHROPIC_API_KEY がありません', 500);
  // 文書づくりは時間がかかるので、2分で打ち切る（SDK が混雑時に2回までやり直す）
  client ??= new Anthropic({ timeout: 120_000 });
  const model = options.model || 'claude-haiku-5-5';
  const smart = options.tier === 'smart';
  // Haiku には自動の代わりのモデル（fallbacks）がないので、それ以外のときだけ付ける
  const useFallbacks = !model.startsWith('claude-haiku');
  try {
    const response = await client.beta.messages.parse({
      model,
      // 文書（戦績報告書など）は長くなるので、会話では多めに
      max_tokens: smart ? 16000 : 4000,
      ...(useFallbacks ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
      // 簡単な読み取りは考える量を少なめにして速く返す。会話や文書はほどほどに考える
      output_config: { effort: smart ? 'medium' : 'low', format: betaZodOutputFormat(schema) },
      system,
      messages: [
        { role: 'user', content: files.length ? [...attachmentBlocks(files), { type: 'text', text: user }] : user },
      ],
    });
    if (response.stop_reason === 'refusal') throw new ParseError('この内容にはお答えできませんでした');
    if (response.stop_reason === 'max_tokens') throw new ParseError('文が長すぎて読み取れませんでした');
    if (!response.parsed_output) throw new ParseError('読み取りに失敗しました');
    return response.parsed_output as T;
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) throw new ProviderError('ANTHROPIC_API_KEY が正しくありません', 500);
    if (error instanceof Anthropic.RateLimitError) throw new ProviderError('Claude の利用回数の上限です', 429);
    if (error instanceof Anthropic.APIError) throw new ProviderError(`Claude の API エラー ${error.status}: ${error.message}`, 502);
    throw error;
  }
}
