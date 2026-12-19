/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { chatWithManager } from '../server/manager';
import { transcribe } from '../server/transcribe';
import {
  appendTranscript,
  attachmentNote,
  attachmentProblem,
  AttachmentError,
  base64Bytes,
  formatDuration,
  MAX_ATTACHMENT_BYTES,
  mimeTypeFor,
  readAttachments,
  readAudio,
  sniffImageType,
} from '../src/lib/attachments';
import { historyForServer } from '../src/lib/manager-chat';

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

describe('添付の種類と大きさ', () => {
  it('種類は端末の答えを使い、なければ拡張子から当てる', () => {
    assert.equal(mimeTypeFor('a.pdf', 'application/pdf'), 'application/pdf');
    assert.equal(mimeTypeFor('要項.PDF', null), 'application/pdf');
    assert.equal(mimeTypeFor('x.jpg', 'application/octet-stream'), 'image/jpeg');
    assert.equal(mimeTypeFor('x', 'image/jpg'), 'image/jpeg');
    assert.equal(mimeTypeFor('file:///rec/abc.wav'), 'audio/wav');
  });
  it('Base64 の頭から写真の種類がわかる', () => {
    assert.equal(sniffImageType(PNG), 'image/png');
    assert.equal(sniffImageType('/9j/4AAQ'), 'image/jpeg');
    assert.equal(sniffImageType('abcd'), null);
  });
  it('Base64 からもとの大きさを求める', () => {
    assert.equal(base64Bytes(Buffer.from('hello').toString('base64')), 5);
    assert.equal(base64Bytes(Buffer.from('hell').toString('base64')), 4);
  });
  it('読めない種類・大きすぎ・数の上限は断る', () => {
    assert.match(attachmentProblem({ name: 'a.docx', mimeType: 'application/vnd.openxmlformats', size: 10 }, [])!, /読めない種類/);
    assert.match(attachmentProblem({ name: 'a.pdf', mimeType: 'application/pdf', size: MAX_ATTACHMENT_BYTES + 1 }, [])!, /大きすぎ/);
    assert.match(attachmentProblem({ name: 'a.png', mimeType: 'image/png', size: 1 }, [1, 1, 1, 1, 1])!, /5つまで/);
    assert.match(attachmentProblem({ name: 'a.png', mimeType: 'image/png', size: 7e6 }, [7e6])!, /合計/);
    assert.equal(attachmentProblem({ name: 'a.png', mimeType: 'image/png', size: 100 }, []), null);
  });
});

describe('サーバーでの受け取り', () => {
  it('正しい添付だけを受け取る', () => {
    assert.deepEqual(readAttachments(undefined), []);
    assert.deepEqual(readAttachments([{ name: 'a.png', mimeType: 'image/png', data: PNG }]), [
      { name: 'a.png', mimeType: 'image/png', data: PNG },
    ]);
    assert.throws(() => readAttachments([{ name: 'a.png', mimeType: 'image/png', data: '<<not base64>>' }]), AttachmentError);
    assert.throws(() => readAttachments([{ name: 'a.exe', mimeType: 'application/x-msdownload', data: PNG }]), AttachmentError);
    assert.throws(() => readAttachments('x'), AttachmentError);
  });
  it('音声は対応する形式だけ。m4a は audio/aac として渡す', () => {
    assert.deepEqual(readAudio({ mimeType: 'audio/wav', data: 'UklGRg==' }), { mimeType: 'audio/wav', data: 'UklGRg==' });
    assert.equal(readAudio({ name: 'a.m4a', data: 'AAAA' }).mimeType, 'audio/aac');
    assert.throws(() => readAudio({ mimeType: 'video/mp4', data: 'AAAA' }), AttachmentError);
    assert.throws(() => readAudio({ mimeType: 'audio/wav', data: '' }), AttachmentError);
  });
});

describe('会話と添付', () => {
  it('前の会話を送るとき、何を付けたかを文に添える（中身は送らない）', () => {
    const h = historyForServer([
      { id: '1', role: 'user', text: '', at: '', attachments: [{ kind: 'image', name: '要項.jpg', mimeType: 'image/jpeg' }] },
      { id: '2', role: 'user', text: 'これ読んで', at: '', attachments: [{ kind: 'file', name: 'a.pdf', mimeType: 'application/pdf' }] },
    ]);
    assert.deepEqual(h, [
      { role: 'user', text: '（添付：写真「要項.jpg」）' },
      { role: 'user', text: 'これ読んで（添付：ファイル「a.pdf」）' },
    ]);
    assert.equal(attachmentNote(undefined), '');
  });
  it('添付は AI への問い合わせ（読み解きと答え）に渡る', async () => {
    const files = [{ name: 'a.png', mimeType: 'image/png', data: PNG }];
    const seen: unknown[] = [];
    const U = { intent: 'question', goal: 'g', audience: null, tone: null, scope: null, must_include: [], must_not_include: [], outline: [] };
    const r = await chatWithManager(
      { messages: [{ role: 'user', text: 'この写真の大会は？' }], events: '', now: '2026-12-18T10:00', files },
      {
        ask: (async (_s: string, user: string, _schema: unknown, f: unknown) => {
          seen.push(f);
          assert.match(user, /添付したもの.*a\.png/);
          return { reply: 'PERFECT 横浜です', web_searches: [], event_text: null, understanding: U };
        }) as never,
        search: async () => assert.fail('検索しない'),
      },
    );
    assert.equal(r.reply, 'PERFECT 横浜です');
    assert.deepEqual(seen, [files]);
  });
});

describe('音声入力', () => {
  it('文字起こしの答えを返す', async () => {
    let got: unknown;
    const text = await transcribe({ mimeType: 'audio/wav', data: 'UklGRg==' }, {
      ask: (async (_s: string, _u: string, _schema: unknown, _j: unknown, files: unknown) => ((got = files), { text: ' 明日10時から練習 ' })) as never,
      audience: 'adult',
    });
    assert.equal(text, '明日10時から練習');
    assert.deepEqual(got, [{ name: '音声', mimeType: 'audio/wav', data: 'UklGRg==' }]);
  });
  it('18歳未満（や年齢がわからないとき）は Gemini に送らない', async () => {
    let called = false;
    const ask = (async () => ((called = true), { text: 'x' })) as never;
    for (const audience of ['minor', undefined] as const) {
      await assert.rejects(transcribe({ mimeType: 'audio/wav', data: 'UklGRg==' }, { ask, audience }), /18歳未満/);
    }
    assert.equal(called, false);
  });
  it('入力欄の文につなげる', () => {
    assert.equal(appendTranscript('', '明日'), '明日');
    assert.equal(appendTranscript('予定', '明日'), '予定 明日');
    assert.equal(appendTranscript('予定 ', '明日'), '予定 明日');
    assert.equal(appendTranscript('予定', '  '), '予定');
  });
  it('経過時間を 0:05 の形にする', () => {
    assert.equal(formatDuration(5_400), '0:05');
    assert.equal(formatDuration(65_000), '1:05');
  });
});
