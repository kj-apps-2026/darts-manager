/**
 * 文字入力の予定を読み取る、小さな API（エーピーアイ）サーバー。
 * アプリには AI のキーを入れられないので、キーはこのサーバーだけが持つ。
 *
 *   POST /parse  { "text": "来週水曜の10時から2時間、オンラインで定例MTG", "now": "...", "timeZone": "Asia/Tokyo" }
 *   → { "title": "定例MTG", "start_datetime": "...", "end_datetime": "...", "location": "オンライン", ... }
 *
 *   POST /lookup  { "title": "PERFECT 横浜", "date": "2026-12-19" または null, "location": "パシフィコ横浜" または null }
 *   → Web で見つけた締切と情報の候補（WebLookup）
 */
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';

import { MAX_TEXT_LENGTH } from '../src/lib/nl-event.ts';
import { parseEventText, ParseError, PROVIDER, ProviderError } from './llm.ts';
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

async function readJson(req: IncomingMessage): Promise<unknown> {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 10_000) throw new ParseError('送られた内容が大きすぎます');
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

const server = createServer(async (req, res) => {
  if (req.method === 'OPTIONS') return send(res, 204, null);
  if (req.method === 'GET' && req.url === '/health') return send(res, 200, { ok: true });
  if (req.method !== 'POST' || (req.url !== '/parse' && req.url !== '/lookup')) {
    return send(res, 404, { error: '見つかりません' });
  }

  try {
    if (req.url === '/lookup') {
      const body = (await readJson(req)) as { title?: unknown; date?: unknown; location?: unknown };
      const title = typeof body.title === 'string' ? body.title.trim().slice(0, 200) : '';
      if (!title) return send(res, 400, { error: '予定の名前を入れてください' });
      const date = typeof body.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.date) ? body.date : null;
      const location = typeof body.location === 'string' ? body.location.trim().slice(0, 200) || null : null;
      const started = Date.now();
      const result = await lookupOnWeb({ title, date, location }, new Date());
      console.log(`[lookup] ${Date.now() - started}ms ${JSON.stringify(title)} → ${result.items.length}件`);
      return send(res, 200, result);
    }

    const body = (await readJson(req)) as { text?: unknown; now?: unknown; timeZone?: unknown };
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    if (!text) return send(res, 400, { error: '文を入れてください' });
    if (text.length > MAX_TEXT_LENGTH) return send(res, 400, { error: `${MAX_TEXT_LENGTH}文字以内にしてください` });
    const now = typeof body.now === 'string' && !Number.isNaN(Date.parse(body.now)) ? new Date(body.now) : new Date();
    const timeZone = typeof body.timeZone === 'string' && isTimeZone(body.timeZone) ? body.timeZone : 'Asia/Tokyo';

    const started = Date.now();
    const event = await parseEventText(text, now, timeZone);
    console.log(`[parse] ${Date.now() - started}ms ${JSON.stringify(text)} → ${JSON.stringify(event)}`);
    return send(res, 200, event);
  } catch (error) {
    if (error instanceof ParseError) return send(res, 422, { error: error.message });
    if (error instanceof ProviderError) {
      console.error(`[parse] ${error.message}${error.status === 500 ? '（server/.env を確認してください）' : ''}`);
      if (error.status === 429) return send(res, 429, { error: `${error.message}。少し待ってください` });
      if (error.status === 500) return send(res, 500, { error: 'サーバーの AI の設定に問題があります' });
      if (error.status === 503) return send(res, 503, { error: 'AI が混み合っています。もう一度打ち直すか、少し待ってください' });
      return send(res, 502, { error: 'AI からの返事に失敗しました' });
    }
    console.error('[parse]', error);
    return send(res, 500, { error: 'サーバーでエラーが起きました' });
  }
});

const keyName = PROVIDER === 'claude' ? 'ANTHROPIC_API_KEY' : 'GEMINI_API_KEY';
if (!process.env[keyName]) {
  console.warn(`${keyName} がありません。server/.env.example を .env にコピーしてキーを入れてください`);
}
if (!process.env.TAVILY_API_KEY) {
  console.warn('TAVILY_API_KEY がありません。「Webで調べる」を使うときは server/.env に入れてください');
}
// 0.0.0.0 = 同じ Wi-Fi の iPhone からもつながるようにする
server.listen(PORT, '0.0.0.0', () => console.log(`予定の読み取りサーバー: http://0.0.0.0:${PORT}（AI: ${PROVIDER}）`));
