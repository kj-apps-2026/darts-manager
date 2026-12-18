/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { AdImageRatio, adsEnabled, HouseAds, pickHouseAd } from '../src/lib/ads';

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

describe('AdImageRatio', () => {
  it('uses 4:1 banners and 1200x628 large images', () => {
    assert.equal(AdImageRatio.banner, 4);
    assert.ok(Math.abs(AdImageRatio.large - 1.91) < 0.01);
  });
});

describe('adsEnabled', () => {
  it('hides ads for premium members only', () => {
    assert.equal(adsEnabled(), true);
    assert.equal(adsEnabled(true), false);
  });
});
