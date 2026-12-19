import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { ConsentGate } from '@/components/consent-gate';
import { LaunchLogo } from '@/components/launch-logo';
import { useCheckIns } from '@/hooks/use-check-ins';
import { useDeadlineReminders } from '@/hooks/use-deadline-reminders';
import { useHomeWidget } from '@/hooks/use-home-widget';
import { EventStoreProvider, useEventStore } from '@/lib/event-store';

SplashScreen.preventAutoHideAsync();

function HideSplashWhenLoaded() {
  const { events, loaded, updateEvent } = useEventStore();
  useDeadlineReminders(events, loaded);
  useCheckIns(events, loaded, updateEvent);
  useHomeWidget(events, loaded);
  useEffect(() => {
    if (loaded) SplashScreen.hideAsync();
  }, [loaded]);
  return null;
}

/** 起動時のロゴ。予定の読み込みが終わるまでは必ず出しておく */
function LaunchLogoWhenLoading() {
  const { loaded } = useEventStore();
  return <LaunchLogo ready={loaded} />;
}

export default function RootLayout() {
  const colorScheme = useColorScheme();
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
        <EventStoreProvider>
          <HideSplashWhenLoaded />
          <Stack>
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="event/new" options={{ presentation: 'modal', title: '予定を追加' }} />
            <Stack.Screen name="event/[id]" options={{ presentation: 'modal', title: '予定' }} />
            <Stack.Screen name="account" options={{ title: 'アカウントと設定' }} />
            <Stack.Screen name="legal/[doc]" options={{ title: '' }} />
          </Stack>
          <ConsentGate />
          <LaunchLogoWhenLoading />
        </EventStoreProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
