/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { detectCharset, fetchPageText, htmlToText, looksGarbled } from '../server/page-text';
import { searchWeb } from '../server/search';

// 「2026年 第18戦 茨城 ベスト16」を Shift_JIS にしたページ
const sjisPage = (charsetInMeta: boolean) => {
  const head = Buffer.from(`<html><head>${charsetInMeta ? '<meta charset="Shift_JIS">' : ''}</head><body><table><tr><td>`, 'latin1');
  // 第=91E6 18 戦=90ED / 茨=88EF 城=8FE9
  const cells = Buffer.from([0x91, 0xe6, 0x31, 0x38, 0x90, 0xed, 0x3c, 0x2f, 0x74, 0x64, 0x3e, 0x3c, 0x74, 0x64, 0x3e, 0x88, 0xef, 0x8f, 0xe9]);
  const tail = Buffer.from('</td></tr></table><script>var x=1</script></body></html>', 'latin1');
  return Buffer.concat([head, cells, tail]);
};

const LONG = 'ふつうの長いページ。'.repeat(80);

describe('文字化けしたページを読み直す', () => {
  it('読めない文字がめだつと文字化けとみなす', () => {
    assert.equal(looksGarbled('普通の日本語の文章です。'.repeat(20)), false);
    assert.equal(looksGarbled('\uFFFD\uFFFD 2026 '.repeat(20)), true);
  });
  it('文字コードは content-type、なければ meta から', () => {
    assert.equal(detectCharset('text/html; charset=Shift_JIS', new Uint8Array()), 'shift_jis');
    assert.equal(detectCharset('text/html', sjisPage(true)), 'shift_jis');
    assert.equal(detectCharset(null, new Uint8Array()), 'utf-8');
    // PHP のサイトがよく送る名前（TextDecoder は知らない）
    assert.equal(detectCharset('text/html; charset=SJIS-win', new Uint8Array()), 'shift_jis');
    assert.equal(detectCharset('text/html; charset=EUCJP-win', new Uint8Array()), 'euc-jp');
  });
  it('HTML から文字を取り出す（表は | で区切る、script は捨てる）', () => {
    assert.equal(htmlToText('<p>A&amp;B</p><table><tr><td>1</td><td>2</td></tr></table><script>x()</script>'), 'A&B\n1 | 2 |');
  });
  it('charset=SJIS-win のページも読める', async () => {
    const fake = (async () => new Response(sjisPage(false), { headers: { 'content-type': 'text/html; charset=SJIS-win' } })) as typeof fetch;
    assert.match((await fetchPageText('https://example.jp/p', fake)) ?? '', /第18戦/);
  });
  it('Shift_JIS のページを正しく読む', async () => {
    const fake = (async () => new Response(sjisPage(true), { headers: { 'content-type': 'text/html' } })) as typeof fetch;
    const text = await fetchPageText('https://example.jp/p', fake);
    assert.match(text ?? '', /第18戦 \| 茨城/);
    assert.doesNotMatch(text ?? '', /var x/);
  });
  it('searchWeb は文字化けしたページと、抜き出しだけの短いページを直接開いて読み直す', async () => {
    process.env.TAVILY_API_KEY = 'test';
    const opened: string[] = [];
    const fake = (async (url: string) => {
      if (String(url).includes('tavily')) {
        return Response.json({
          results: [
            { title: '選手名鑑', url: 'https://member.example.jp/p', raw_content: '\uFFFD\uFFFD 2026 '.repeat(20) },
            { title: 'ふつう', url: 'https://ok.example/', raw_content: LONG },
            { title: '抜き出しだけ', url: 'https://short.example/', raw_content: '開幕戦, 横浜, 2026.02.14, 予選敗退, 25.' },
          ],
        });
      }
      opened.push(String(url));
      if (String(url).includes('short')) {
        return new Response(`<table><tr><td>第18戦</td><td>茨城</td></tr></table><p>${LONG}</p>`, { headers: { 'content-type': 'text/html; charset=utf-8' } });
      }
      return new Response(sjisPage(false), { headers: { 'content-type': 'text/html; charset=Shift_JIS' } });
    }) as typeof fetch;
    const pages = await searchWeb('q', 3, fake);
    assert.deepEqual(opened, ['https://member.example.jp/p', 'https://short.example/']);
    assert.match(pages[0].text, /第18戦/);
    assert.equal(pages[1].text, LONG);
    assert.match(pages[2].text, /第18戦/);
  });
});
