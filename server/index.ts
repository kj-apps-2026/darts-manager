/**
 * 文字入力の予定を読み取る、小さな API（エーピーアイ）サーバー。
 * アプリには AI のキーを入れられないので、キーはこのサーバーだけが持つ。
 *
 *   POST /parse  { "text": "来週水曜の10時から2時間、オンラインで定例MTG", "now": "...", "timeZone": "Asia/Tokyo" }
 *   → { "title": "定例MTG", "start_datetime": "...", "end_datetime": "...", "location": "オンライン", ... }
 *
 *   POST /lookup  { "title": "PERFECT 横浜", "date": "2026-12-19" または null, "location": "パシフィコ横浜" または null }
 *   → Web で見つけた締切と情報の候補（WebLookup）
 *
 *   POST /check-in  { "event": {...}, "now": "2026-12-18T22:20" } → マネージャーの声かけ（いるかどうか・文・検索語・文面案）
 *   POST /assist    { "event": {...}, "question": "...", "searchQuery": "...", "now": "..." } → Web で見つけた候補
 *   POST /chat      { "messages": [...], "events": "予定の一覧", "now": "...", "files": [{ name, mimeType, data(Base64) }] }
 *                   → マネージャーの返事（files は写真・PDF・テキスト。なくてもよい）
 *   POST /transcribe { "audio": { "mimeType": "audio/wav", "data": "Base64" } } → { "text": "文字にした声" }
 *
 * どの API にも "audience": "adult" | "minor"（同意画面で選んだ年齢の区分）を付ける。
 * ないときは 18歳未満として扱い、Claude と子ども向けの決まりを使う（server/llm.ts）。
 */
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';

import { AttachmentError, readAttachments, readAudio } from '../src/lib/attachments.ts';
import { MAX_TEXT_LENGTH } from '../src/lib/nl-event.ts';
import { claudeModel, parseEventText, ParseError, PROVIDER, ProviderError, readAudience } from './llm.ts';
import { assistCheckIn, chatWithManager, type CheckInEvent, judgeCheckIn } from './manager.ts';
import { transcribe } from './transcribe.ts';
import { lookupOnWeb } from './web-lookup.ts';

const PORT = Number(process.env.PORT || 8787);

function send(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    // ブラウザ版（Expo の web）から呼べるようにする
    'access-control-allow-origin': '*',
    'access-control-allow-headers': 'content-type',
  });
  res.end(JSON.stringify(body));
}

/** ふつうに受け取る大きさの上限（文字数）。写真やファイル、音声が付くところだけ大きくする */
const SMALL_BODY = 60_000;
const LARGE_BODY = 20_000_000;

async function readJson(req: IncomingMessage, limit = SMALL_BODY): Promise<unknown> {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > limit) throw new ParseError('送られた内容が大きすぎます');
  }
  try {
    return JSON.parse(raw);
  } catch {
    throw new ParseError('送られた内容が JSON ではありません');
  }
}

function isTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** 文字なら前後の空白を取り、max 文字までにする。空や文字でなければ null */
function str(v: unknown, max: number): string | null {
  return typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null;
}

/** アプリが送る端末の今の時刻 "YYYY-MM-DDTHH:mm"。なければサーバーの時刻 */
function localNow(v: unknown): string {
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v)) return v.slice(0, 16);
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function readCheckInEvent(v: unknown): CheckInEvent | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const title = str(o.title, 200);
  const start = typeof o.start === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(o.start) ? o.start : null;
  if (!title || !start) return null;
  return {
    title,
    start,
    allDay: o.allDay === true,
    location: str(o.location, 200),
    memo: str(o.memo, 1000),
    category: str(o.category, 40) ?? '',
  };
}

function readMessages(v: unknown): { role: 'user' | 'manager'; text: string }[] {
  if (!Array.isArray(v)) return [];
  return v
    .slice(-12)
    .flatMap((m) => {
      const o = m as Record<string, unknown> | null;
      const text = str(o?.text, 1300); // 文（1000文字まで）＋添付のしるし
      const role = o?.role === 'manager' ? 'manager' : o?.role === 'user' ? 'user' : null;
      return text && role ? [{ role, text }] : [];
    });
}

const server = createServer(async (req, res) => {
  if (req.method === 'OPTIONS') return send(res, 204, null);
  if (req.method === 'GET' && req.url === '/health') return send(res, 200, { ok: true });
  const routes = ['/parse', '/lookup', '/check-in', '/assist', '/chat', '/transcribe'];
  if (req.method !== 'POST' || !routes.includes(req.url ?? '')) {
    return send(res, 404, { error: '見つかりません' });
  }

  try {
    if (req.url === '/transcribe') {
      const body = (await readJson(req, LARGE_BODY)) as Record<string, unknown>;
      const audio = readAudio(body.audio);
      const started = Date.now();
      const text = await transcribe(audio, { audience: readAudience(body.audience) });
      console.log(`[transcribe] ${Date.now() - started}ms → ${JSON.stringify(text.slice(0, 80))}`);
      return send(res, 200, { text });
    }

    if (req.url === '/lookup') {
      const body = (await readJson(req)) as { title?: unknown; date?: unknown; location?: unknown; audience?: unknown };
      const title = typeof body.title === 'string' ? body.title.trim().slice(0, 200) : '';
      if (!title) return send(res, 400, { error: '予定の名前を入れてください' });
      const date = typeof body.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.date) ? body.date : null;
      const location = typeof body.location === 'string' ? body.location.trim().slice(0, 200) || null : null;
      const started = Date.now();
      const result = await lookupOnWeb({ title, date, location }, new Date(), { audience: readAudience(body.audience) });
      console.log(`[lookup] ${Date.now() - started}ms ${JSON.stringify(title)} → ${result.items.length}件`);
      return send(res, 200, result);
    }

    if (req.url === '/check-in' || req.url === '/assist' || req.url === '/chat') {
      const body = (await readJson(req, req.url === '/chat' ? LARGE_BODY : SMALL_BODY)) as Record<string, unknown>;
      const now = localNow(body.now);
      const audience = readAudience(body.audience);
      const started = Date.now();
      if (req.url === '/chat') {
        const messages = readMessages(body.messages);
        if (messages.length === 0 || messages[messages.length - 1].role !== 'user') {
          return send(res, 400, { error: '話しかける文を入れてください' });
        }
        const events = str(body.events, 20_000) ?? '（予定はありません）';
        const files = readAttachments(body.files);
        const reply = await chatWithManager({ messages, events, now, files }, { audience });
        const attached = files.length ? `（添付${files.length}件）` : '';
        console.log(`[chat] ${Date.now() - started}ms ${JSON.stringify(messages[messages.length - 1].text)}${attached} → ${JSON.stringify(reply.reply.slice(0, 80))}`);
        return send(res, 200, reply);
      }
      const event = readCheckInEvent(body.event);
      if (!event) return send(res, 400, { error: '予定の内容が正しくありません' });
      if (req.url === '/check-in') {
        const result = await judgeCheckIn(event, now, { audience });
        console.log(`[check-in] ${Date.now() - started}ms ${JSON.stringify(event.title)} → ${result.needed ? result.question : '声かけなし'}`);
        return send(res, 200, result);
      }
      const question = str(body.question, 500);
      const searchQuery = str(body.searchQuery, 200);
      if (!question || !searchQuery) return send(res, 400, { error: '声かけか検索語がありません' });
      const result = await assistCheckIn({ event, question, searchQuery }, now, { audience });
      console.log(`[assist] ${Date.now() - started}ms ${JSON.stringify(searchQuery)} → ${result.options.length}件`);
      return send(res, 200, result);
    }

    const body = (await readJson(req)) as { text?: unknown; now?: unknown; timeZone?: unknown; audience?: unknown };
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    if (!text) return send(res, 400, { error: '文を入れてください' });
    if (text.length > MAX_TEXT_LENGTH) return send(res, 400, { error: `${MAX_TEXT_LENGTH}文字以内にしてください` });
    const now = typeof body.now === 'string' && !Number.isNaN(Date.parse(body.now)) ? new Date(body.now) : new Date();
    const timeZone = typeof body.timeZone === 'string' && isTimeZone(body.timeZone) ? body.timeZone : 'Asia/Tokyo';

    const started = Date.now();
    const event = await parseEventText(text, now, timeZone, readAudience(body.audience));
    console.log(`[parse] ${Date.now() - started}ms ${JSON.stringify(text)} → ${JSON.stringify(event)}`);
    return send(res, 200, event);
  } catch (error) {
    if (error instanceof ParseError || error instanceof AttachmentError) return send(res, 422, { error: error.message });
    if (error instanceof ProviderError) {
      console.error(`[${req.url?.slice(1)}] ${error.message}${error.status === 500 ? '（server/.env を確認してください）' : ''}`);
      if (error.status === 403 || (error.status === 503 && error.message.includes('18歳未満'))) {
        return send(res, error.status, { error: error.status === 403 ? error.message : '18歳未満の方の AI 機能は、まだ準備中です' });
      }
      if (error.status === 429) return send(res, 429, { error: `${error.message}。少し待ってください` });
      if (error.status === 500 && req.url === '/transcribe' && error.message.includes('GEMINI')) {
        return send(res, 500, { error: '音声入力には、PC の server/.env に Gemini のキー（GEMINI_API_KEY）が必要です' });
      }
      if (error.status === 500 && error.message.includes('TAVILY')) {
        return send(res, 500, { error: 'Web で調べるには、PC の server/.env に Tavily のキー（TAVILY_API_KEY）が必要です' });
      }
      if (error.status === 500) return send(res, 500, { error: 'サーバーの AI の設定に問題があります' });
      if (error.status === 503) return send(res, 503, { error: 'AI が混み合っています。もう一度打ち直すか、少し待ってください' });
      return send(res, 502, { error: 'AI からの返事に失敗しました' });
    }
    console.error(`[${req.url?.slice(1)}]`, error);
    return send(res, 500, { error: 'サーバーでエラーが起きました' });
  }
});

const keyName = PROVIDER === 'claude' ? 'ANTHROPIC_API_KEY' : 'GEMINI_API_KEY';
if (!process.env[keyName]) {
  console.warn(`${keyName} がありません。server/.env.example を .env にコピーしてキーを入れてください`);
}
if (!process.env.ANTHROPIC_API_KEY) {
  console.warn('ANTHROPIC_API_KEY がありません。18歳未満の利用者の AI 機能（必ず Claude を使う）は動きません');
}
if (!process.env.TAVILY_API_KEY) {
  console.warn('TAVILY_API_KEY がありません。「Webで調べる」を使うときは server/.env に入れてください');
}
// 0.0.0.0 = 同じ Wi-Fi の iPhone からもつながるようにする
server.listen(PORT, '0.0.0.0', () => console.log(
    `予定の読み取りサーバー: http://0.0.0.0:${PORT}（AI: ${PROVIDER}` +
      (PROVIDER === 'claude' ? `／軽い仕事 ${claudeModel('light')}・会話 ${claudeModel('smart')}` : '') +
      '。18歳未満は Claude）',
  ));
