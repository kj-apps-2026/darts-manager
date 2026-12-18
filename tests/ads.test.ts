/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { adsEnabled, HouseAds, pickHouseAd, withFeedAds } from '../src/lib/ads';

describe('pickHouseAd', () => {
  it('rotates through the house ads and wraps around', () => {
    assert.equal(pickHouseAd(0)?.id, HouseAds[0].id);
    assert.equal(pickHouseAd(1)?.id, HouseAds[1].id);
    assert.equal(pickHouseAd(HouseAds.length)?.id, HouseAds[0].id);
    assert.equal(pickHouseAd(-1)?.id, HouseAds[HouseAds.length - 1].id);
  });
  it('returns null when there is nothing to show', () => {
    assert.equal(pickHouseAd(3, []), null);
  });
  it('every house ad has an https link', () => {
    for (const ad of HouseAds) assert.match(ad.url, /^https:\/\//);
  });
});

describe('withFeedAds', () => {
  const kinds = (n: number, every = 5) => withFeedAds(Array.from({ length: n }, (_, i) => i), every).map((e) => e.kind);
  it('adds no ad to a short list', () => {
    assert.deepEqual(kinds(3), ['item', 'item', 'item']);
  });
  it('never ends the list with an ad', () => {
    assert.equal(kinds(5).at(-1), 'item');
    assert.ok(!kinds(5).includes('ad'));
  });
  it('puts one ad after every 5 items', () => {
    const k = kinds(11);
    assert.equal(k.filter((x) => x === 'ad').length, 2);
    assert.equal(k[5], 'ad');
    assert.equal(k[11], 'ad');
  });
  it('numbers ads in order', () => {
    const ads = withFeedAds(Array.from({ length: 16 }, (_, i) => i), 5).filter((e) => e.kind === 'ad');
    assert.deepEqual(ads.map((a) => (a.kind === 'ad' ? a.position : -1)), [0, 1, 2]);
  });
});

describe('adsEnabled', () => {
  it('hides ads for premium members only', () => {
    assert.equal(adsEnabled(), true);
    assert.equal(adsEnabled(true), false);
  });
});
