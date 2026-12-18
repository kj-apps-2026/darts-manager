import AsyncStorage from '@react-native-async-storage/async-storage';
import { requireOptionalNativeModule } from 'expo';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';

import type { CalendarEvent } from '@/lib/types';
import { isWeatherReading, openMeteoUrl, parseOpenMeteo, shouldRefetchWeather, type WeatherState } from '@/lib/weather';
import { buildWidgetTimeline, type WidgetProps } from '@/lib/widget-model';

const WEATHER_KEY = 'darts-manager/widget-weather/v1';

type WidgetHandle = {
  updateTimeline: (entries: { date: Date; props: WidgetProps }[]) => void;
};

/**
 * ウィジェットの仕組み（ネイティブの部品）が入ったアプリか。
 * Expo Go には入っていないので、そのときは何もしない（今までどおり動く）。
 */
const widgetsAvailable = Platform.OS === 'ios' && requireOptionalNativeModule('ExpoWidgets') != null;

let widget: WidgetHandle | null = null;
function getWidget(): WidgetHandle | null {
  if (!widgetsAvailable) return null;
  if (!widget) {
    // 部品があるときだけ読み込む（Expo Go で読み込むと止まってしまうため）
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    widget = require('@/widgets/aries-widget').default as WidgetHandle;
  }
  return widget;
}

/** 今いる場所の天気を取る。許可がなければ聞き、断られたらそう記録する（場所を推定しない） */
async function fetchWeather(now: Date): Promise<WeatherState> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Location = require('expo-location') as typeof import('expo-location');
  let perm = await Location.getForegroundPermissionsAsync();
  if (perm.status === 'undetermined') perm = await Location.requestForegroundPermissionsAsync();
  if (perm.status !== 'granted') return { failed: 'permission-denied', at: now.toISOString() };
  const pos =
    (await Location.getLastKnownPositionAsync({ maxAge: 30 * 60000 })) ??
    (await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Low,
    }));
  const res = await fetch(openMeteoUrl(pos.coords.latitude, pos.coords.longitude));
  if (!res.ok) throw new Error(`weather ${res.status}`);
  const reading = parseOpenMeteo(await res.json(), new Date());
  return reading ?? { failed: 'error', at: now.toISOString() };
}

/**
 * ホーム画面ウィジェットを、予定・締切・声かけ・天気に合わせて更新する。
 * 予定が読み込めるまでは何も送らない（0件と見せないため）。
 */
export function useHomeWidget(events: CalendarEvent[], loaded: boolean) {
  const [weather, setWeather] = useState<WeatherState>(null);
  const [weatherLoaded, setWeatherLoaded] = useState(false);
  const [tick, setTick] = useState(0);
  const fetching = useRef(false);

  useEffect(() => {
    if (!widgetsAvailable) return;
    AsyncStorage.getItem(WEATHER_KEY)
      .then((raw) => raw && setWeather(JSON.parse(raw) as WeatherState))
      .catch(() => {})
      .finally(() => setWeatherLoaded(true));
  }, []);

  const refreshWeather = useCallback(async (current: WeatherState) => {
    const now = new Date();
    if (fetching.current || !shouldRefetchWeather(current, now)) return;
    fetching.current = true;
    let next: WeatherState = null;
    try {
      next = await fetchWeather(now);
    } catch (e) {
      console.warn('天気を取れませんでした', e);
      next = { failed: 'error', at: now.toISOString() };
    } finally {
      fetching.current = false;
    }
    // 取れなかったときは、前に取れた天気を残す（古くなればウィジェットが「天気更新待ち」にする）
    if (!next || ('failed' in next && next.failed === 'error' && isWeatherReading(current))) return;
    setWeather(next);
    AsyncStorage.setItem(WEATHER_KEY, JSON.stringify(next)).catch(() => {});
  }, []);

  // アプリを開いたとき・戻ってきたときに、天気と時間割を新しくする
  const weatherRef = useRef(weather);
  useEffect(() => {
    weatherRef.current = weather;
  }, [weather]);
  useEffect(() => {
    if (!widgetsAvailable || !weatherLoaded) return;
    const first = setTimeout(() => refreshWeather(weatherRef.current), 0);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') {
        setTick((t) => t + 1);
        refreshWeather(weatherRef.current);
      }
    });
    return () => {
      clearTimeout(first);
      sub.remove();
    };
  }, [weatherLoaded, refreshWeather]);

  useEffect(() => {
    if (!loaded || !weatherLoaded) return;
    const w = getWidget();
    if (!w) return;
    try {
      w.updateTimeline(buildWidgetTimeline(events, weather, new Date()));
    } catch (e) {
      console.warn('ウィジェットを更新できませんでした', e);
    }
  }, [events, loaded, weather, weatherLoaded, tick]);
}
