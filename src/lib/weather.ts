/**
 * ウィジェットに出す天気。純粋な道具（通信・位置情報・画面には触らない）。
 *
 * いまは無料でキーのいらない Open-Meteo（https://open-meteo.com/ 、気象庁モデルを含む）から取る。
 * 取れなかったとき・古くなったときに「晴れ」「0%」などを推定で出さないことが一番大事。
 */

/** ウィジェットが見分ける天気の種類。背景の色と絵がこれで変わる */
export type WeatherCondition = 'clear' | 'partlyCloudy' | 'cloudy' | 'rain' | 'snow' | 'thunder';

/** 端末に保存する、最後に取れた天気 */
export type WeatherReading = {
  provider: 'open-meteo';
  condition: WeatherCondition;
  /** 摂氏 */
  temperatureC: number;
  /** その日の最大の降水確率（0〜100）。対象日は precipitationForDate */
  precipitationChancePct: number | null;
  /** 降水確率の対象日 "YYYY-MM-DD"（その場所の日付） */
  precipitationForDate: string | null;
  /** 観測（計算）された時刻 ISO */
  observedAt: string;
  /** この時刻を過ぎたら「天気更新待ち」にする ISO */
  expiresAt: string;
};

/** 天気が取れなかった理由。表示を分けるために持つ */
export type WeatherFailure = {
  failed: 'permission-denied' | 'error';
  at: string;
};

export type WeatherState = WeatherReading | WeatherFailure | null;

/** 取得してから何分で「古い」とみなすか */
export const WEATHER_FRESH_MINUTES = 120;
/** アプリを開いたとき、この分数より古ければ取り直す */
export const WEATHER_REFETCH_MINUTES = 30;

export function isWeatherReading(w: WeatherState | undefined): w is WeatherReading {
  return !!w && 'provider' in w;
}

/**
 * WMO の天気コード（Open-Meteo の weather_code）→ ウィジェットの天気。
 * 知らないコードは null（「天気不明」にして、推定で晴れなどにしない）。
 */
export function conditionFromWmo(code: number): WeatherCondition | null {
  if (code === 0) return 'clear';
  if (code === 1 || code === 2) return 'partlyCloudy';
  if (code === 3 || code === 45 || code === 48) return 'cloudy';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 95 && code <= 99) return 'thunder';
  return null;
}

/** Open-Meteo に聞く URL。緯度・経度は小数2桁（約1km）に丸めて送る */
export function openMeteoUrl(latitude: number, longitude: number): string {
  const q = new URLSearchParams({
    latitude: latitude.toFixed(2),
    longitude: longitude.toFixed(2),
    current: 'temperature_2m,weather_code',
    daily: 'precipitation_probability_max',
    timezone: 'auto',
    forecast_days: '1',
  });
  return `https://api.open-meteo.com/v1/forecast?${q.toString()}`;
}

/** "YYYY-MM-DDTHH:mm" を、UTC からのずれ（秒）を使って本当の時刻にする */
function localToInstant(local: unknown, offsetSeconds: number): Date | null {
  if (typeof local !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local);
  if (!m) return null;
  const [, y, mo, d, h, mi] = m.map(Number);
  const utc = Date.UTC(y, mo - 1, d, h, mi) - offsetSeconds * 1000;
  const check = new Date(Date.UTC(y, mo - 1, d));
  if (check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d || h > 23 || mi > 59) return null;
  return new Date(utc);
}

/**
 * Open-Meteo の答え → 保存する天気。欠けている・おかしいときは null。
 * 観測時刻が「いま」より未来すぎる・古すぎるものも使わない。
 */
export function parseOpenMeteo(json: unknown, now: Date): WeatherReading | null {
  if (!json || typeof json !== 'object') return null;
  const j = json as Record<string, any>;
  const offset = j.utc_offset_seconds;
  if (typeof offset !== 'number' || !Number.isFinite(offset)) return null;
  const cur = j.current;
  if (!cur || typeof cur !== 'object') return null;
  const temp = cur.temperature_2m;
  const code = cur.weather_code;
  if (typeof temp !== 'number' || !Number.isFinite(temp)) return null;
  if (typeof code !== 'number') return null;
  const condition = conditionFromWmo(code);
  if (!condition) return null;
  const observed = localToInstant(cur.time, offset);
  if (!observed) return null;
  const age = now.getTime() - observed.getTime();
  if (age < -30 * 60000 || age > WEATHER_FRESH_MINUTES * 60000) return null;

  let chance: number | null = null;
  let forDate: string | null = null;
  const daily = j.daily;
  const dayKey = daily?.time?.[0];
  const p = daily?.precipitation_probability_max?.[0];
  if (typeof dayKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dayKey) && typeof p === 'number' && p >= 0 && p <= 100) {
    chance = Math.round(p);
    forDate = dayKey;
  }
  return {
    provider: 'open-meteo',
    condition,
    temperatureC: temp,
    precipitationChancePct: chance,
    precipitationForDate: forDate,
    observedAt: observed.toISOString(),
    expiresAt: new Date(observed.getTime() + WEATHER_FRESH_MINUTES * 60000).toISOString(),
  };
}

/** 保存してある天気を取り直すべきか */
export function shouldRefetchWeather(state: WeatherState, now: Date): boolean {
  if (!state) return true;
  if (isWeatherReading(state)) {
    return now.getTime() - Date.parse(state.observedAt) > WEATHER_REFETCH_MINUTES * 60000;
  }
  // 失敗したときも、少し待ってからやり直す
  return now.getTime() - Date.parse(state.at) > WEATHER_REFETCH_MINUTES * 60000;
}
