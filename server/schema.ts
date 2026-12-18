import { z } from 'zod';

import { CATEGORY_IDS } from '../src/lib/nl-event.ts';

/** AI に返させる予定の形（Structured Outputs で使う） */
export const ParsedEventSchema = z.object({
  title: z.string(),
  start_datetime: z.string(),
  end_datetime: z.string().nullable(),
  location: z.string().nullable(),
  all_day: z.boolean(),
  category: z.enum(CATEGORY_IDS),
  deadlines: z.array(
    z.object({
      label: z.string(),
      date: z.string(),
      time: z.string().nullable(),
    }),
  ),
});

/** 読み取りが失敗したとき、アプリに見せてよい理由つきのエラー */
export class ParseError extends Error {}

/** API キーや通信の問題など、サーバー側の設定のエラー */
export class ProviderError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}
