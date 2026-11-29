import React, { createContext, useContext, useEffect, useState } from 'react';
import { AccessibilityInfo, useColorScheme } from 'react-native';
import { themes, type Colors } from './tokens';

export * from './tokens';

const ThemeContext = createContext<Colors>(themes.light);

export function ThemeProvider({
  scheme,
  children,
}: {
  scheme?: 'light' | 'dark';
  children: React.ReactNode;
}) {
  const system = useColorScheme();
  const name = scheme ?? (system === 'dark' ? 'dark' : 'light');
  return <ThemeContext.Provider value={themes[name]}>{children}</ThemeContext.Provider>;
}

export const useColors = () => useContext(ThemeContext);

/** 기기에서 '동작 줄이기'가 켜져 있으면 움직임을 모두 끈다. */
export function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then(v => alive && setReduced(v))
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', setReduced);
    return () => {
      alive = false;
      sub?.remove();
    };
  }, []);
  return reduced;
}
