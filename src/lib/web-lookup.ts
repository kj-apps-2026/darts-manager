/**
 * 「Webで調べる」機能の、アプリとサーバーで共通の部分。
 * 予定の名前で Web を検索し、見つけたページから締切や役立つ情報を AI に取り出させる。
 * 取り出したものは「候補」で、本人が押したものだけ予定に入れる。外部ライブラリは使わない。
 */

export type FoundItem = {
  /** deadline = 締切（お知らせする）、info = 開場時間・持ち物・料金などのメモ */
  kind: 'deadline' | 'info';
  /** 例「エントリー締切」「開場」「持ち物」 */
  label: string;
  /** deadline のとき "YYYY-MM-DD"、info では null */
  date: string | null;
  /** "HH:mm" か null */
  time: string | null;
  /** info の中身（例「午前8:00」「1,500円」）。deadline では null でもよい */
  text: string | null;
  /** ページに書いてあった元の文（本当に書いてあるかの確かめに使う） */
  quote: string;
  /** 見つけたページ */
  sourceUrl: string;
  sourceTitle: string;
};

export type WebLookup = {
  items: FoundItem[];
  /** 読んだページ */
  sources: { title: string; url: string }[];
  /** 何も見つからなかったときなどの、画面に出す一言 */
  note: string | null;
};

/** 比べるために、空白と全角・半角・大文字小文字の違いをならす */
export function normalizeForMatch(s: string): string {
  return s.normalize('NFKC').replace(/\s+/g, '').toLowerCase();
}

/** AI が「ページにこう書いてあった」と言う文が、本当にページにあるか */
export function quoteInPage(quote: string, pageText: string): boolean {
  const q = normalizeForMatch(quote);
  return q.length >= 4 && normalizeForMatch(pageText).includes(q);
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * ページにない文を根拠にしたもの、日付・時刻の形がおかしいもの、同じものの重なりを捨てる。
 * pages は sourceUrl → そのページの文字。
 */
export function keepVerified(items: FoundItem[], pages: Map<string, string>): FoundItem[] {
  const seen = new Set<string>();
  return items.filter((it) => {
    const page = pages.get(it.sourceUrl);
    if (!page || !quoteInPage(it.quote, page)) return false;
    if (it.kind === 'deadline' && (!it.date || !DATE_RE.test(it.date))) return false;
    if (it.date !== null && !DATE_RE.test(it.date)) return false;
    if (it.time !== null && !TIME_RE.test(it.time)) return false;
    if (it.kind === 'info' && !it.text?.trim()) return false;
    const key = `${it.kind}/${normalizeForMatch(it.label)}/${it.date}/${it.time}/${it.text}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** 検索する言葉。名前・場所・開催日を足すと、同じ名前の別の催しが混ざりにくい */
export function buildQuery(title: string, date: string | null, location: string | null): string {
  const parts = [title.trim()];
  if (location?.trim()) parts.push(location.trim());
  if (date && DATE_RE.test(date)) {
    const [y, m, d] = date.split('-').map(Number);
    parts.push(`${y}年${m}月${d}日`);
  }
  return parts.join(' ');
}

/** 見つけた info を、予定のメモに足す1行にする。例「開場：午前8:00（prodarts.jp）」 */
export function infoToMemoLine(it: FoundItem): string {
  let host = '';
  try {
    host = new URL(it.sourceUrl).hostname.replace(/^www\./, '');
  } catch {}
  return `${it.label}：${it.text ?? ''}${host ? `（${host}）` : ''}`;
}

/** サーバーの答えが WebLookup の形か */
export function isWebLookup(v: unknown): v is WebLookup {
  if (!v || typeof v !== 'object') return false;
  const o = v as Record<string, unknown>;
  return Array.isArray(o.items) && Array.isArray(o.sources) && (o.note === null || typeof o.note === 'string');
}
