/**
 * 検索サービスが文字化けしたまま返すページ（Shift_JIS や EUC-JP など古い文字コードの日本語サイト）を、
 * サーバーが直接開いて、正しい文字コードで読み直すための道具。
 */

/** 文字化けしているか。読めない文字（�）がめだつと文字化けとみなす */
export function looksGarbled(text: string): boolean {
  const bad = (text.match(/\uFFFD/g) ?? []).length;
  return bad >= 10 && bad / Math.max(text.length, 1) > 0.01;
}

/** サイトが使う、TextDecoder が知らない名前を、知っている名前に直す（例 PHP の "SJIS-win"） */
const CHARSET_ALIASES: Record<string, string> = {
  'sjis-win': 'shift_jis',
  sjis: 'shift_jis',
  cp932: 'shift_jis',
  ms932: 'shift_jis',
  'x-sjis': 'shift_jis',
  'windows-31j': 'shift_jis',
  'eucjp-win': 'euc-jp',
  eucjp: 'euc-jp',
  'cp51932': 'euc-jp',
};

/** 文字コードの名前を探す。HTTP の content-type、なければ HTML の <meta charset> */
export function detectCharset(contentType: string | null, head: Uint8Array): string {
  const fromHeader = /charset=["']?([\w-]+)/i.exec(contentType ?? '')?.[1];
  const ascii = fromHeader ? '' : new TextDecoder('latin1').decode(head.subarray(0, 4096));
  const fromMeta = /<meta[^>]+charset=["']?([\w-]+)/i.exec(ascii)?.[1];
  const name = (fromHeader ?? fromMeta ?? 'utf-8').toLowerCase();
  return CHARSET_ALIASES[name] ?? name;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

/** HTML から、AI に読ませる文字だけを取り出す（表の区切りは「 | 」、行は改行にする） */
export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<\/(td|th)>/gi, ' | ')
    .replace(/<(br|\/p|\/div|\/tr|\/li|\/h\d)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(#\d+|#x[\da-f]+|\w+);/gi, (m, e: string) => {
      if (e[0] === '#') {
        const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(code) ? String.fromCodePoint(code) : m;
      }
      return ENTITIES[e.toLowerCase()] ?? m;
    })
    .replace(/[ \t\u3000]+/g, ' ')
    .replace(/ *\n[\s|]*/g, '\n')
    .trim();
}

/** ページを直接開き、正しい文字コードで文字にする。うまくいかなければ null */
export async function fetchPageText(url: string, fetcher: typeof fetch = fetch): Promise<string | null> {
  try {
    const res = await fetcher(url, { signal: AbortSignal.timeout(10_000), headers: { 'user-agent': 'Mozilla/5.0' } });
    if (!res.ok) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    let charset = detectCharset(res.headers.get('content-type'), bytes);
    let decoder: TextDecoder;
    try {
      decoder = new TextDecoder(charset);
    } catch {
      charset = 'utf-8';
      decoder = new TextDecoder(charset);
    }
    const text = htmlToText(decoder.decode(bytes));
    return text && !looksGarbled(text) ? text : null;
  } catch {
    return null;
  }
}
