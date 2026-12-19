/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { z } from 'zod';

import {
  claudeModel,
  defaultProvider,
  generateJson,
  MINOR_SAFETY_PROMPT,
  providerFor,
  readAudience,
} from '../server/llm';
import { personalizationAllowed, toAudience } from '../src/lib/privacy-settings';

const Schema = z.object({ ok: z.boolean() });

/** どちらの AI が、どんな指示とモデルで呼ばれたかを記録する偽物 */
function fakes() {
  const calls: { provider: string; system: string; model?: string }[] = [];
  return {
    calls,
    claude: (async (system: string, _u: string, _s: unknown, _f: unknown, o: { model?: string }) => {
      calls.push({ provider: 'claude', system, model: o?.model });
      return { ok: true };
    }) as never,
    gemini: (async (system: string) => {
      calls.push({ provider: 'gemini', system });
      return { ok: true };
    }) as never,
  };
}

describe('どの AI を使うか', () => {
  it('LLM_PROVIDER があればそれ、なければキーのあるほう', () => {
    assert.equal(defaultProvider({ LLM_PROVIDER: 'gemini', ANTHROPIC_API_KEY: 'x' }), 'gemini');
    assert.equal(defaultProvider({ LLM_PROVIDER: 'claude' }), 'claude');
    assert.equal(defaultProvider({ ANTHROPIC_API_KEY: 'x' }), 'claude');
    assert.equal(defaultProvider({}), 'gemini');
  });
  it('18歳未満は、Gemini の設定でも必ず Claude', () => {
    assert.equal(providerFor('minor', 'gemini'), 'claude');
    assert.equal(providerFor('adult', 'gemini'), 'gemini');
    assert.equal(providerFor('adult', 'claude'), 'claude');
  });
  it('年齢がわからないときは 18歳未満として扱う', () => {
    assert.equal(readAudience('adult'), 'adult');
    assert.equal(readAudience('minor'), 'minor');
    assert.equal(readAudience(undefined), 'minor');
    assert.equal(readAudience('ADULT'), 'minor');
  });
  it('軽い仕事は Haiku、会話は Sonnet。.env で変えられる', () => {
    assert.equal(claudeModel('light', {}), 'claude-haiku-5-5');
    assert.equal(claudeModel('smart', {}), 'claude-sonnet-5-5');
    assert.equal(claudeModel('smart', { LLM_MODEL_SMART: 'claude-opus-5-5' }), 'claude-opus-5-5');
    assert.equal(claudeModel('light', { LLM_MODEL_LIGHT: 'claude-sonnet-5-5' }), 'claude-sonnet-5-5');
    // 前からある LLM_MODEL は、Claude のモデル名のときだけ軽い仕事に使う（gemini-… は無視）
    assert.equal(claudeModel('light', { LLM_MODEL: 'gemini-3.5-flash-lite' }), 'claude-haiku-5-5');
  });
});

describe('generateJson', () => {
  it('大人で Gemini の設定なら Gemini に、子ども向けの決まりは付けない', async () => {
    const f = fakes();
    await generateJson('指示', '入力', Schema, [], { audience: 'adult' }, { ...f, base: 'gemini' });
    assert.deepEqual(f.calls, [{ provider: 'gemini', system: '指示' }]);
  });
  it('18歳未満は Claude に、子ども向けの決まりを足して送る', async () => {
    const f = fakes();
    await generateJson('指示', '入力', Schema, [], { audience: 'minor', tier: 'smart' }, { ...f, base: 'gemini' });
    assert.equal(f.calls.length, 1);
    assert.equal(f.calls[0].provider, 'claude');
    assert.equal(f.calls[0].system, '指示' + MINOR_SAFETY_PROMPT);
    assert.equal(f.calls[0].model, 'claude-sonnet-5-5');
  });
  it('年齢を渡さないときも 18歳未満として扱う', async () => {
    const f = fakes();
    await generateJson('指示', '入力', Schema, [], {}, { ...f, base: 'gemini' });
    assert.equal(f.calls[0].provider, 'claude');
    assert.match(f.calls[0].system, /18歳未満/);
  });
  it('子ども向けの決まりは、AI であることを伝え、相談窓口を案内する', () => {
    assert.match(MINOR_SAFETY_PROMPT, /AI であることをはっきり伝えます/);
    assert.match(MINOR_SAFETY_PROMPT, /0120-0-78310/);
  });
});

describe('関心の分析と広告の設定', () => {
  it('大人はオフにしていなければ使う。18歳未満はいつも使わない', () => {
    assert.equal(personalizationAllowed('adult', null), true);
    assert.equal(personalizationAllowed('adult', 'on'), true);
    assert.equal(personalizationAllowed('adult', 'off'), false);
    assert.equal(personalizationAllowed('minor', 'on'), false);
    assert.equal(personalizationAllowed(null, 'on'), false);
  });
  it('アプリから送る年齢は、保存がなければ 18歳未満', () => {
    assert.equal(toAudience('adult'), 'adult');
    assert.equal(toAudience(null), 'minor');
  });
});
