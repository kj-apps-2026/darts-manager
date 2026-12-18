import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';

import { EventStoreProvider, useEventStore } from '@/lib/event-store';

SplashScreen.preventAutoHideAsync();

function HideSplashWhenLoaded() {
  const { loaded } = useEventStore();
  useEffect(() => {
    if (loaded) SplashScreen.hideAsync();
  }, [loaded]);
  return null;
}

export default function RootLayout() {
  const colorScheme = useColorScheme();
  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <EventStoreProvider>
        <HideSplashWhenLoaded />
        <Stack>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="event/new" options={{ presentation: 'modal', title: '予定を追加' }} />
          <Stack.Screen name="event/[id]" options={{ presentation: 'modal', title: '予定' }} />
        </Stack>
      </EventStoreProvider>
    </ThemeProvider>
  );
}
