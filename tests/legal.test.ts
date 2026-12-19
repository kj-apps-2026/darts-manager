/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { LEGAL_VERSION, legalDoc, needsConsent, PRIVACY, TERMS } from '../src/lib/legal';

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
    assert.equal(legalDoc('other'), null);
    assert.equal(legalDoc(undefined), null);
  });
  it('どの章にも見出しと本文がある', () => {
    for (const doc of [TERMS, PRIVACY]) {
      assert.ok(doc.sections.length > 0);
      for (const s of doc.sections) {
        assert.ok(s.heading.length > 0);
        assert.ok(s.body.length > 0);
      }
    }
  });
});
