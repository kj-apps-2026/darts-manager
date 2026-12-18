import { useEffect, useState } from 'react';

import { ParseCancelled, requestParse } from '@/lib/nl-client';
import { toEventInput } from '@/lib/nl-event';
import type { EventInput } from '@/lib/types';

/** 打つのが止まってから読み取りを始めるまでの待ち時間（ミリ秒）。短すぎると AI の回数を使いすぎる */
const PAUSE_MS = 1000;

export type LiveParse =
  | { state: 'empty' }
  | { state: 'loading' }
  | { state: 'done'; input: EventInput; warnings: string[] }
  | { state: 'error'; message: string };

type Finished = Extract<LiveParse, { state: 'done' | 'error' }>;

/**
 * 文字を打つたびに、少し止まったところで AI に読み取らせる。
 * 新しく打ったら前の読み取りは取り消し、結果はどの文の結果かを覚えておくので、
 * 打った文と違う（古い）結果が出ることはない。
 */
export function useLiveParse(text: string): LiveParse {
  const trimmed = text.trim();
  const [finished, setFinished] = useState<{ text: string; result: Finished } | null>(null);

  useEffect(() => {
    if (!trimmed) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const { input, errors } = toEventInput(await requestParse(trimmed, controller.signal));
        setFinished({ text: trimmed, result: { state: 'done', input, warnings: errors } });
      } catch (e) {
        if (e instanceof ParseCancelled || controller.signal.aborted) return;
        const message = e instanceof Error ? e.message : '読み取りに失敗しました';
        setFinished({ text: trimmed, result: { state: 'error', message } });
      }
    }, PAUSE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [trimmed]);

  if (!trimmed) return { state: 'empty' };
  if (finished?.text !== trimmed) return { state: 'loading' };
  return finished.result;
}
