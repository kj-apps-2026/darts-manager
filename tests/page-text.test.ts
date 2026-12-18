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

describe('文字化けしたページを読み直す', () => {
  it('読めない文字がめだつと文字化けとみなす', () => {
    assert.equal(looksGarbled('普通の日本語の文章です。'.repeat(20)), false);
    assert.equal(looksGarbled('\uFFFD\uFFFD 2026 '.repeat(20)), true);
  });
  it('文字コードは content-type、なければ meta から', () => {
    assert.equal(detectCharset('text/html; charset=Shift_JIS', new Uint8Array()), 'shift_jis');
    assert.equal(detectCharset('text/html', sjisPage(true)), 'shift_jis');
    assert.equal(detectCharset(null, new Uint8Array()), 'utf-8');
  });
  it('HTML から文字を取り出す（表は | で区切る、script は捨てる）', () => {
    assert.equal(htmlToText('<p>A&amp;B</p><table><tr><td>1</td><td>2</td></tr></table><script>x()</script>'), 'A&B\n1 | 2 |');
  });
  it('Shift_JIS のページを正しく読む', async () => {
    const fake = (async () => new Response(sjisPage(true), { headers: { 'content-type': 'text/html' } })) as typeof fetch;
    const text = await fetchPageText('https://example.jp/p', fake);
    assert.match(text ?? '', /第18戦 \| 茨城/);
    assert.doesNotMatch(text ?? '', /var x/);
  });
  it('searchWeb は文字化けしたページだけ直接開いて読み直す', async () => {
    process.env.TAVILY_API_KEY = 'test';
    const opened: string[] = [];
    const fake = (async (url: string) => {
      if (String(url).includes('tavily')) {
        return Response.json({
          results: [
            { title: '選手名鑑', url: 'https://member.example.jp/p', raw_content: '\uFFFD\uFFFD 2026 '.repeat(20) },
            { title: 'ふつう', url: 'https://ok.example/', raw_content: 'ふつうのページ' },
          ],
        });
      }
      opened.push(String(url));
      return new Response(sjisPage(false), { headers: { 'content-type': 'text/html; charset=Shift_JIS' } });
    }) as typeof fetch;
    const pages = await searchWeb('q', 3, fake);
    assert.deepEqual(opened, ['https://member.example.jp/p']);
    assert.match(pages[0].text, /第18戦/);
    assert.equal(pages[1].text, 'ふつうのページ');
  });
});
