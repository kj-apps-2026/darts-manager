/**
 * アプリから「予定の読み取りサーバー」(server/) を呼ぶ部分。
 * AI のキーはアプリに入れず、サーバーだけが持つ。
 */
import Constants from 'expo-constants';

import { isParsedEvent, type ParsedEvent } from './nl-event';
import { isWebLookup, type WebLookup } from './web-lookup';

const PORT = 8787;

/**
 * サーバーの場所（URL）。
 * EXPO_PUBLIC_PARSER_URL があればそれを使い、なければ開発中に Metro が動いている PC と同じ場所を使う。
 */
export function parserUrl(): string | null {
  const fromEnv = process.env.EXPO_PUBLIC_PARSER_URL;
  if (fromEnv) return fromEnv.replace(/\/$/, '');
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  if (host) return `http://${host}:${PORT}`;
  if (typeof window !== 'undefined' && window.location?.hostname) return `http://${window.location.hostname}:${PORT}`;
  return null;
}

function deviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Tokyo';
  } catch {
    return 'Asia/Tokyo';
  }
}

/** 打ち直しなどで、前の読み取りを取り消したときのエラー（画面には出さない） */
export class ParseCancelled extends Error {}

/**
 * 文をサーバーに送り、読み取った予定を返す。失敗したら日本語のメッセージで Error を投げる。
 * signal で取り消すと ParseCancelled を投げる。
 */
export async function requestParse(text: string, signal?: AbortSignal): Promise<ParsedEvent> {
  const base = parserUrl();
  if (!base) throw new Error('読み取りサーバーの場所がわかりません');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);
  signal?.addEventListener('abort', () => controller.abort());
  let res: Response;
  try {
    res = await fetch(`${base}/parse`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text, now: new Date().toISOString(), timeZone: deviceTimeZone() }),
      signal: controller.signal,
    });
  } catch {
    if (signal?.aborted) throw new ParseCancelled();
    throw new Error('読み取りサーバーにつながりません。PC でサーバーが動いているか確かめてください');
  } finally {
    clearTimeout(timer);
  }
  const body: unknown = await res.json().catch(() => null);
  if (signal?.aborted) throw new ParseCancelled();
  if (!res.ok) {
    const message = (body as { error?: unknown } | null)?.error;
    throw new Error(typeof message === 'string' ? message : `読み取りに失敗しました (${res.status})`);
  }
  if (!isParsedEvent(body)) throw new Error('サーバーの答えの形が正しくありません');
  return body;
}

/**
 * 予定の名前（と日付・場所）で Web を調べてもらい、締切や情報の候補を返す。
 * 失敗したら日本語のメッセージで Error を投げる。
 */
export async function requestLookup(event: { title: string; date: string | null; location: string | null }): Promise<WebLookup> {
  const base = parserUrl();
  if (!base) throw new Error('サーバーの場所がわかりません');
  // 検索とページの読み取りで時間がかかるので、長めに待つ
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60_000);
  let res: Response;
  try {
    res = await fetch(`${base}/lookup`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(event),
      signal: controller.signal,
    });
  } catch {
    throw new Error('サーバーにつながりません。PC でサーバーが動いているか確かめてください');
  } finally {
    clearTimeout(timer);
  }
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const message = (body as { error?: unknown } | null)?.error;
    throw new Error(typeof message === 'string' ? message : `調べられませんでした (${res.status})`);
  }
  if (!isWebLookup(body)) throw new Error('サーバーの答えの形が正しくありません');
  return body;
}
