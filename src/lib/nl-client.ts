/**
 * アプリから「予定の読み取りサーバー」(server/) を呼ぶ部分。
 * AI のキーはアプリに入れず、サーバーだけが持つ。
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';

import type { AttachmentPayload } from './attachments';
import { Categories } from './categories';
import { type CheckInJudgement, isAssist, isCheckInJudgement } from './check-in';
import { toLocalIso } from './date';
import { type ChatMessage, type ChatReply, eventsContext, historyForServer, isChatReply } from './manager-chat';
import { isParsedEvent, type ParsedEvent } from './nl-event';
import { AGE_GROUP_KEY, type AgeGroup, toAudience } from './privacy-settings';
import type { CalendarEvent } from './types';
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

/**
 * サーバーに送る年齢の区分（同意画面で選んだもの）。読めなければ 18歳未満として扱う。
 * サーバーは 18歳未満には必ず Claude と子ども向けの決まりを使う（Gemini の規約のため）。
 */
async function audience(): Promise<AgeGroup> {
  try {
    return toAudience(await AsyncStorage.getItem(AGE_GROUP_KEY));
  } catch {
    return 'minor';
  }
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
      body: JSON.stringify({ text, now: new Date().toISOString(), timeZone: deviceTimeZone(), audience: await audience() }),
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
      body: JSON.stringify({ ...event, audience: await audience() }),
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

/** サーバーに JSON を送り、答えを check で確かめて返す。失敗したら日本語のメッセージで Error を投げる */
async function postJson<T>(path: string, payload: Record<string, unknown>, check: (v: unknown) => v is T, timeoutMs: number): Promise<T> {
  const base = parserUrl();
  if (!base) throw new Error('サーバーの場所がわかりません');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(`${base}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...payload, audience: await audience() }),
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
    throw new Error(typeof message === 'string' ? message : `うまくいきませんでした (${res.status})`);
  }
  if (!check(body)) throw new Error('サーバーの答えの形が正しくありません');
  return body;
}

/** 声かけの判断や Web の手伝いに送る、予定の中身 */
function eventPayload(e: CalendarEvent) {
  return {
    title: e.title,
    start: e.start,
    allDay: e.allDay,
    location: e.location ?? null,
    memo: e.memo ?? null,
    category: Categories.find((c) => c.id === e.categoryId)?.label ?? e.categoryId,
  };
}

/** この予定に、前もって決めることがあるか（マネージャーの声かけ）を AI に判断してもらう */
export function requestCheckIn(event: CalendarEvent): Promise<CheckInJudgement> {
  return postJson('/check-in', { event: eventPayload(event), now: toLocalIso(new Date()) }, isCheckInJudgement, 30_000);
}

/** 声かけについて Web で調べ、候補（上映スケジュールや予約ページなど）をもらう */
export function requestAssist(event: CalendarEvent, question: string, searchQuery: string) {
  return postJson(
    '/assist',
    { event: eventPayload(event), question, searchQuery, now: toLocalIso(new Date()) },
    isAssist,
    60_000,
  );
}

/** マネージャーと話す。files は最後の話しかけに付けた写真・ファイル */
export function requestChat(messages: ChatMessage[], events: CalendarEvent[], files: AttachmentPayload[] = []): Promise<ChatReply> {
  const now = new Date();
  return postJson(
    '/chat',
    {
      messages: historyForServer(messages),
      events: eventsContext(events, now),
      now: toLocalIso(now),
      ...(files.length ? { files } : {}),
    },
    isChatReply,
    // 添付があると、送るのも AI が読むのも時間がかかる
    files.length ? 120_000 : 60_000,
  );
}

/** 録った声をサーバーに送り、文字にしてもらう */
export async function requestTranscript(audio: { mimeType: string; data: string }): Promise<string> {
  const r = await postJson(
    '/transcribe',
    { audio },
    (v): v is { text: string } => !!v && typeof (v as { text?: unknown }).text === 'string',
    60_000,
  );
  return r.text;
}
