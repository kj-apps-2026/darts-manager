import { useEffect, useState } from 'react';

import { ParseCancelled, requestParse } from '@/lib/nl-client';
import { toEventInput } from '@/lib/nl-event';
import type { EventInput } from '@/lib/types';

/** 打つのが止まってから読み取りを始めるまでの待ち時間（ミリ秒）。短すぎると AI の回数を使いすぎる */
const PAUSE_MS = 800;

export type LiveParse =
  | { state: 'empty' }
  | { state: 'loading'; input: EventInput | null }
  | { state: 'done'; input: EventInput; warnings: string[] }
  | { state: 'error'; message: string; input: EventInput | null };

/**
 * 文字を打つたびに、少し止まったところで AI に読み取らせる。
 * 新しく打ったら前の読み取りは取り消すので、古い結果で上書きされることはない。
 */
export function useLiveParse(text: string): LiveParse {
  const [result, setResult] = useState<LiveParse>({ state: 'empty' });
  const trimmed = text.trim();

  useEffect(() => {
    if (!trimmed) {
      setResult({ state: 'empty' });
      return;
    }
    // 読み取り中も、前の結果は薄く表示したままにする
    setResult((r) => ({ state: 'loading', input: 'input' in r ? r.input : null }));
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const { input, errors } = toEventInput(await requestParse(trimmed, controller.signal));
        setResult({ state: 'done', input, warnings: errors });
      } catch (e) {
        if (e instanceof ParseCancelled || controller.signal.aborted) return;
        setResult((r) => ({
          state: 'error',
          message: e instanceof Error ? e.message : '読み取りに失敗しました',
          input: 'input' in r ? r.input : null,
        }));
      }
    }, PAUSE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [trimmed]);

  return result;
}
