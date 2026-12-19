/**
 * 音声入力：アプリで録った声を、Gemini で文字にする（文字起こし）。
 * Expo Go には端末の音声認識の部品が入っていないので、録音だけをアプリでして、文字にするのはサーバーでする。
 * Claude は音声を読めないので、LLM_PROVIDER が claude でも、ここは Gemini を使う。
 * ただし Gemini API の規約は 18歳未満の利用を認めていないので、18歳未満の利用者には使わない
 * （アプリはマイクのボタンを出さず、キーボードの音声入力を案内する）。
 */
import { z } from 'zod';

import { jsonWithGemini } from './gemini.ts';
import type { Audience } from './llm.ts';
import { ProviderError } from './schema.ts';

export const TRANSCRIBE_PROMPT = `あなたは、文字起こしの係です。渡す音声は、ユーザーが自分のマネージャー（AI）に話しかけた声です。
話したことを、そのまま日本語の文にして text に入れます。

決まり:
- 言ったことだけを書きます。言っていないことは足さず、まとめたり言い換えたりもしません。
- 「えー」「あのー」などの言いよどみは消し、句読点（、。？）を付けて読みやすくします。
- 数字・日付・時刻は、ふつう文で書く形（例「12月25日の18時」）にします。
- 声が聞き取れない・何も話していないときは、text を空にします。`;

const TranscriptSchema = z.object({ text: z.string() });

export async function transcribe(
  audio: { mimeType: string; data: string },
  deps: { ask?: typeof jsonWithGemini; audience?: Audience } = {},
): Promise<string> {
  if (deps.audience !== 'adult') {
    throw new ProviderError('18歳未満の方は、FAN の音声入力を使えません。キーボードのマイクで話して入力してください', 403);
  }
  const ask = deps.ask ?? jsonWithGemini;
  const r = await ask(TRANSCRIBE_PROMPT, 'この音声を文字にしてください。', TranscriptSchema, undefined, [
    { name: '音声', mimeType: audio.mimeType, data: audio.data },
  ]);
  return r.text.trim();
}
