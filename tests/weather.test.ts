/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { conditionFromWmo, openMeteoUrl, parseOpenMeteo, shouldRefetchWeather } from '../src/lib/weather';

// Open-Meteo の答えの形（Asia/Tokyo, UTC+9）
const sample = (over: Record<string, unknown> = {}) => ({
  utc_offset_seconds: 32400,
  timezone: 'Asia/Tokyo',
  current: {
    time: '2026-12-19T01:00',
    interval: 900,
    temperature_2m: 3.6,
    weather_code: 2,
  },
  daily: { time: ['2026-12-19'], precipitation_probability_max: [40] },
  ...over,
});
const now = new Date('2026-12-18T16:10:00Z'); // 12/19 01:10 JST

describe('WMO weather codes', () => {
  it('maps codes to the widget conditions and leaves unknown codes unknown', () => {
    assert.equal(conditionFromWmo(0), 'clear');
    assert.equal(conditionFromWmo(2), 'partlyCloudy');
    assert.equal(conditionFromWmo(3), 'cloudy');
    assert.equal(conditionFromWmo(61), 'rain');
    assert.equal(conditionFromWmo(81), 'rain');
    assert.equal(conditionFromWmo(73), 'snow');
    assert.equal(conditionFromWmo(95), 'thunder');
    assert.equal(conditionFromWmo(42), null);
  });
});

describe('parseOpenMeteo', () => {
  it('reads temperature, condition, the observation time and today’s rain chance', () => {
    const w = parseOpenMeteo(sample(), now)!;
    assert.equal(w.condition, 'partlyCloudy');
    assert.equal(w.temperatureC, 3.6);
    assert.equal(w.observedAt, '2026-12-18T16:00:00.000Z');
    assert.equal(w.expiresAt, '2026-12-18T18:00:00.000Z');
    assert.equal(w.precipitationChancePct, 40);
    assert.equal(w.precipitationForDate, '2026-12-19');
  });
  it('keeps the reading without a rain chance when the daily part is missing', () => {
    const w = parseOpenMeteo(sample({ daily: undefined }), now)!;
    assert.equal(w.precipitationChancePct, null);
  });
  it('rejects broken, unknown or too old data instead of guessing', () => {
    assert.equal(parseOpenMeteo(null, now), null);
    assert.equal(parseOpenMeteo(sample({ current: { time: '2026-12-19T01:00', weather_code: 2 } }), now), null);
    assert.equal(
      parseOpenMeteo(
        sample({
          current: {
            time: '2026-12-19T01:00',
            temperature_2m: 3,
            weather_code: 42,
          },
        }),
        now,
      ),
      null,
    );
    assert.equal(
      parseOpenMeteo(
        sample({
          current: {
            time: '2026-12-18T20:00',
            temperature_2m: 3,
            weather_code: 0,
          },
        }),
        now,
      ),
      null,
    );
    assert.equal(
      parseOpenMeteo(
        sample({
          current: {
            time: '2026-02-30T01:00',
            temperature_2m: 3,
            weather_code: 0,
          },
        }),
        now,
      ),
      null,
    );
  });
  it('rounds the location before sending it', () => {
    const url = openMeteoUrl(35.681236, 139.767125);
    assert.ok(url.includes('latitude=35.68') && url.includes('longitude=139.77'));
  });
  it('refetches after 30 minutes', () => {
    const w = parseOpenMeteo(sample(), now)!;
    assert.equal(shouldRefetchWeather(w, now), false);
    assert.equal(shouldRefetchWeather(w, new Date('2026-12-18T16:31:00Z')), true);
    assert.equal(shouldRefetchWeather(null, now), true);
  });
});
