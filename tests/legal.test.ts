/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { CONTACT_EMAIL, LEGAL_VERSION, legalDoc, needsConsent, OPERATOR, PRIVACY, TERMS } from '../src/lib/legal';

describe('needsConsent', () => {
  it('まだ同意していなければ同意が必要', () => {
    assert.equal(needsConsent(null), true);
    assert.equal(needsConsent(undefined), true);
  });
  it('今の版に同意していれば不要', () => {
    assert.equal(needsConsent(LEGAL_VERSION), false);
  });
  it('古い版に同意していたら、もう一度必要', () => {
    assert.equal(needsConsent('2026-01-01'), true);
  });
});

describe('legalDoc', () => {
  it('terms と privacy を返し、それ以外は null', () => {
    assert.equal(legalDoc('terms'), TERMS);
    assert.equal(legalDoc('privacy'), PRIVACY);
    assert.equal(legalDoc('operator'), OPERATOR);
    assert.equal(legalDoc('other'), null);
    assert.equal(legalDoc(undefined), null);
  });
  it('どの章にも見出しと本文がある', () => {
    for (const doc of [TERMS, PRIVACY, OPERATOR]) {
      assert.ok(doc.sections.length > 0);
      for (const s of doc.sections) {
        assert.ok(s.heading.length > 0);
        assert.ok(s.body.length > 0);
      }
    }
  });
});

describe('お問い合わせ先', () => {
  it('規約とポリシーの最後に運営者の連絡先がある', () => {
    for (const doc of [TERMS, PRIVACY]) {
      const last = doc.sections[doc.sections.length - 1];
      assert.ok(last.body.join('').includes(CONTACT_EMAIL));
    }
  });
});
