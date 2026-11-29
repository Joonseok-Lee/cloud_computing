/**
 * 일기 교환 — 사용자 앱.
 *
 * @format
 */
import React, { useMemo, useRef } from 'react';
import { StatusBar, useColorScheme } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { createAppClient } from './src/api';
import { SessionProvider } from './src/api/session';
import { RootNavigator } from './src/navigation/RootNavigator';
import { ThemeProvider } from './src/theme';

function App() {
  const isDarkMode = useColorScheme() === 'dark';
  const onUnauthorized = useRef<() => void>(() => {});
  const client = useMemo(() => createAppClient(() => onUnauthorized.current()), []);
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <StatusBar barStyle={isDarkMode ? 'light-content' : 'dark-content'} />
        <SessionProvider client={client} unauthorizedRef={onUnauthorized}>
          <RootNavigator />
        </SessionProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

export default App;
