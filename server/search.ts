/**
 * Web 検索。Tavily（タビリー）の検索 API を使う（無料で毎月 1,000 回、カード登録なし）。
 * キーは server/.env の TAVILY_API_KEY。アプリには入れない。
 */
import { fetchPageText, looksGarbled } from './page-text.ts';
import { ProviderError } from './schema.ts';

export type SearchPage = { title: string; url: string; text: string };

/** これより短い中身は「抜き出しだけ」とみなし、ページを直接開いて読み直す */
const SHORT_TEXT = 500;

/** 1ページあたり AI に渡す文字の上限（長すぎると AI の無料枠を早く使い切る） */
const MAX_PAGE_CHARS = 20_000;

export async function searchWeb(query: string, maxPages = 3, fetcher: typeof fetch = fetch): Promise<SearchPage[]> {
  const key = process.env.TAVILY_API_KEY;
  if (!key) throw new ProviderError('TAVILY_API_KEY がありません', 500);
  let res: Response;
  try {
    res = await fetcher(process.env.TAVILY_BASE_URL || 'https://api.tavily.com/search', {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        query,
        // basic（1クレジット）だと、人の名前や「戦績」のような検索で辞書や動画ばかり返ることがあるので
        // advanced（1回 = 2クレジット。無料枠なら月500回）にする
        search_depth: 'advanced',
        max_results: Math.max(5, maxPages + 2),
        include_raw_content: 'text', // ページの中身も一緒にもらう
        country: 'japan',
      }),
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new ProviderError('検索サービスにつながりませんでした', 502);
  }
  if (res.status === 401) throw new ProviderError('TAVILY_API_KEY が正しくありません', 500);
  if (res.status === 429 || res.status === 432 || res.status === 433) {
    throw new ProviderError('検索の無料枠の回数上限です', 429);
  }
  if (!res.ok) throw new ProviderError(`検索サービスのエラー ${res.status}`, 502);
  const body = (await res.json()) as { results?: { title?: string; url?: string; content?: string; raw_content?: string | null }[] };
  const pages = (body.results ?? [])
    .filter((r) => typeof r.url === 'string')
    .map((r) => ({
      title: r.title ?? r.url!,
      url: r.url!,
      text: r.raw_content || r.content || '',
    }))
    .filter((p) => p.text.length > 0)
    .slice(0, maxPages);
  // 文字化けしたページ（古い文字コードの日本語サイト）や、中身が短い抜き出ししか来なかったページは、
  // サーバーが直接開いて全文を読み直す（成績の表などは抜き出しに入らないため）
  return Promise.all(
    pages.map(async (p) => {
      const garbled = looksGarbled(p.text);
      if (!garbled && p.text.length >= SHORT_TEXT) return { ...p, text: p.text.slice(0, MAX_PAGE_CHARS) };
      const fixed = await fetchPageText(p.url, fetcher);
      const better = fixed && (garbled || fixed.length > p.text.length) ? fixed : p.text;
      return { ...p, text: better.slice(0, MAX_PAGE_CHARS) };
    }),
  );
}
