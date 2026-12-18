/**
 * アリエスとの会話に付ける「添付」（写真・ファイル）と「音声入力」の、アプリとサーバーで共通の決まり。
 * 外部ライブラリを使わないので、node:test でそのまま試せる。
 */

/** 会話に残す添付の情報（中身は残さない。保存が重くならないように） */
export type AttachmentInfo = {
  kind: 'image' | 'file';
  name: string;
  mimeType: string;
  /** 写真の小さな表示に使う、端末の中の場所。ファイルにはない */
  uri?: string;
};

/** 送るときの添付。data は中身を Base64（ベースろくじゅうよん：文字だけで表したデータ）にしたもの */
export type AttachmentPayload = { name: string; mimeType: string; data: string };

/** 1回に付けられる数 */
export const MAX_ATTACHMENTS = 5;
/** 1つの大きさの上限（バイト） */
export const MAX_ATTACHMENT_BYTES = 8 * 1024 * 1024;
/** 1回に送る合計の上限（バイト）。Base64 にすると約 4/3 倍になり、AI に一度に渡せる量（約 20MB）に収まるようにする */
export const MAX_TOTAL_ATTACHMENT_BYTES = 12 * 1024 * 1024;
/** 音声入力の長さの上限（秒） */
export const MAX_RECORDING_SECONDS = 120;
/** 音声の大きさの上限（バイト）。16kHz・1チャンネルの WAV で約 2 分 */
export const MAX_AUDIO_BYTES = 6 * 1024 * 1024;

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'image/gif'];
const DOCUMENT_TYPES = ['application/pdf'];
const TEXT_TYPES = ['text/plain', 'text/csv', 'text/markdown', 'text/html', 'application/json'];
export const AUDIO_TYPES = ['audio/wav', 'audio/aac', 'audio/mp4', 'audio/m4a', 'audio/mpeg', 'audio/webm', 'audio/ogg'];

/** 拡張子（ファイル名の最後の「.pdf」など）から種類を当てる。端末が種類を教えてくれないときに使う */
const BY_EXTENSION: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
  gif: 'image/gif',
  pdf: 'application/pdf',
  txt: 'text/plain',
  csv: 'text/csv',
  md: 'text/markdown',
  html: 'text/html',
  htm: 'text/html',
  json: 'application/json',
  wav: 'audio/wav',
  aac: 'audio/aac',
  m4a: 'audio/mp4',
  mp3: 'audio/mpeg',
  webm: 'audio/webm',
};

/** ファイルの種類（MIME タイプ：マイム。"image/jpeg" のような種類の名前）を決める */
export function mimeTypeFor(name: string, given?: string | null): string {
  const g = given?.toLowerCase().split(';')[0].trim();
  if (g && g !== 'application/octet-stream') return g === 'image/jpg' ? 'image/jpeg' : g;
  const ext = /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase();
  return (ext && BY_EXTENSION[ext]) || 'application/octet-stream';
}

/** AI が読める種類か（写真・PDF・テキスト） */
export function isReadableType(mimeType: string): boolean {
  return IMAGE_TYPES.includes(mimeType) || DOCUMENT_TYPES.includes(mimeType) || TEXT_TYPES.includes(mimeType);
}

export function isImageType(mimeType: string): boolean {
  return IMAGE_TYPES.includes(mimeType);
}

export function isTextType(mimeType: string): boolean {
  return TEXT_TYPES.includes(mimeType);
}

/**
 * 付けようとしている添付が付けられるかを確かめる。だめなら理由（日本語）を返し、よければ null。
 * already はすでに付けている添付の大きさ（バイト）
 */
export function attachmentProblem(
  file: { name: string; mimeType: string; size: number },
  already: number[],
): string | null {
  if (already.length >= MAX_ATTACHMENTS) return `添付は${MAX_ATTACHMENTS}つまでです`;
  if (!isReadableType(file.mimeType)) {
    return `「${file.name}」は読めない種類です（写真・PDF・テキストのファイルに対応しています）`;
  }
  if (file.size > MAX_ATTACHMENT_BYTES) return `「${file.name}」は大きすぎます（${mb(MAX_ATTACHMENT_BYTES)}MB まで）`;
  const total = already.reduce((a, b) => a + b, 0) + file.size;
  if (total > MAX_TOTAL_ATTACHMENT_BYTES) return `添付の合計が大きすぎます（合計${mb(MAX_TOTAL_ATTACHMENT_BYTES)}MB まで）`;
  return null;
}

function mb(bytes: number): number {
  return Math.round(bytes / 1024 / 1024);
}

/** Base64 の文字数から、もとの大きさ（バイト）を求める */
export function base64Bytes(data: string): number {
  const pad = data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0;
  return Math.floor((data.length * 3) / 4) - pad;
}

const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

/**
 * サーバーで、送られてきた添付を確かめる。正しいものだけを返し、だめなら理由（日本語）を投げる。
 */
export function readAttachments(v: unknown): AttachmentPayload[] {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) throw new AttachmentError('添付の形が正しくありません');
  if (v.length > MAX_ATTACHMENTS) throw new AttachmentError(`添付は${MAX_ATTACHMENTS}つまでです`);
  let total = 0;
  return v.map((x) => {
    const o = (x ?? {}) as Record<string, unknown>;
    const name = typeof o.name === 'string' && o.name.trim() ? o.name.trim().slice(0, 200) : '添付';
    const mimeType = mimeTypeFor(name, typeof o.mimeType === 'string' ? o.mimeType : null);
    const data = typeof o.data === 'string' ? o.data.replace(/\s+/g, '') : '';
    if (!data || !BASE64.test(data)) throw new AttachmentError(`「${name}」の中身が正しくありません`);
    if (!isReadableType(mimeType)) throw new AttachmentError(`「${name}」は読めない種類です`);
    const bytes = base64Bytes(data);
    if (bytes > MAX_ATTACHMENT_BYTES) throw new AttachmentError(`「${name}」は大きすぎます`);
    total += bytes;
    if (total > MAX_TOTAL_ATTACHMENT_BYTES) throw new AttachmentError('添付の合計が大きすぎます');
    return { name, mimeType, data };
  });
}

/** サーバーで、送られてきた音声を確かめる */
export function readAudio(v: unknown): { mimeType: string; data: string } {
  const o = (v ?? {}) as Record<string, unknown>;
  const mimeType = mimeTypeFor(typeof o.name === 'string' ? o.name : '', typeof o.mimeType === 'string' ? o.mimeType : null);
  const data = typeof o.data === 'string' ? o.data.replace(/\s+/g, '') : '';
  if (!AUDIO_TYPES.includes(mimeType)) throw new AttachmentError('この音声の形式には対応していません');
  if (!data || !BASE64.test(data)) throw new AttachmentError('音声が正しく届きませんでした');
  if (base64Bytes(data) > MAX_AUDIO_BYTES) throw new AttachmentError('音声が長すぎます（2分まで）');
  // Gemini は m4a を "audio/aac" として受け付ける
  return { mimeType: mimeType === 'audio/mp4' || mimeType === 'audio/m4a' ? 'audio/aac' : mimeType, data };
}

export class AttachmentError extends Error {}

/** 会話の文の終わりに付ける、添付のしるし（前の会話を AI に送るとき、何を付けたかがわかるように） */
export function attachmentNote(attachments: AttachmentInfo[] | undefined): string {
  if (!attachments?.length) return '';
  return `（添付：${attachments.map((a) => (a.kind === 'image' ? `写真「${a.name}」` : `ファイル「${a.name}」`)).join('、')}）`;
}

/** 録音の経過時間 "0:05" */
export function formatDuration(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** 文字起こしした文を、入力欄の文につなげる（すでに書いてあれば、あいだを空ける） */
export function appendTranscript(current: string, transcript: string): string {
  const t = transcript.trim();
  if (!t) return current;
  if (!current.trim()) return t;
  return /\s$/.test(current) ? `${current}${t}` : `${current} ${t}`;
}

/** Base64 の最初の文字から、写真の本当の種類を当てる（端末が教える種類と、中身がずれることがあるため） */
export function sniffImageType(data: string): string | null {
  if (data.startsWith('/9j/')) return 'image/jpeg';
  if (data.startsWith('iVBORw0KGgo')) return 'image/png';
  if (data.startsWith('R0lGOD')) return 'image/gif';
  if (data.startsWith('UklGR')) return 'image/webp';
  return null;
}
