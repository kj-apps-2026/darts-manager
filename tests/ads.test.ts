/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { AdImageRatio, adsEnabled, AdSlotSizes, HouseAds, pickHouseAd } from '../src/lib/ads';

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
  it('matches the AdMob banner, large banner and medium rectangle', () => {
    assert.equal(AdImageRatio.banner, 6.4);
    assert.equal(AdImageRatio.largeBanner, 3.2);
    assert.equal(AdImageRatio.rectangle, 1.2);
  });
});

describe('AdSlotSizes', () => {
  it('puts each AdMob size where KJ chose', () => {
    assert.deepEqual(AdSlotSizes, { 'calendar-top': 'banner', 'today-bottom': 'rectangle', 'review-bottom': 'rectangle', 'manager-top': 'banner' });
  });
});

describe('adsEnabled', () => {
  it('hides ads for premium members only', () => {
    assert.equal(adsEnabled(), true);
    assert.equal(adsEnabled(true), false);
  });
});
