/**
 * 화면 묶음. 로그인 전: 로그인 · 받은 초대. 로그인 후: 탭(교환 · 달력 · 설정) 위에 상세 화면들.
 * 일기 상세 · 쓰기 · 촬영 · 전체 화면에서는 탭 바를 숨긴다 (탭 밖 스택 화면이라 저절로).
 * 초대 링크(share.href)로 앱이 열리면 그 주소를 그대로 받은 초대 화면에 넘긴다.
 */
import React, { useEffect, useRef } from 'react';
import { Linking } from 'react-native';
import { NavigationContainer, createNavigationContainerRef, DefaultTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator, type BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSession } from '../api/session';
import { API_ORIGIN } from '../config';
import { TabBar, TabBarDock, type TabKey } from '../components/TabBar';
import { AuthScreen } from '../screens/AuthScreen';
import { CalendarScreen } from '../screens/CalendarScreen';
import { ClipScreen } from '../screens/ClipScreen';
import { DiaryScreen } from '../screens/DiaryScreen';
import { ExchangesScreen } from '../screens/ExchangesScreen';
import { InviteAcceptScreen } from '../screens/InviteAcceptScreen';
import { InviteScreen } from '../screens/InviteScreen';
import { ProfileScreen } from '../screens/ProfileScreen';
import { DeleteAccountScreen } from '../screens/DeleteAccountScreen';
import { RecordScreen } from '../screens/RecordScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { WriteScreen } from '../screens/WriteScreen';
import { Loading, ErrorView, Screen } from '../screens/parts';
import { useColors } from '../theme';
import type { RootStackParamList, TabParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tabs = createBottomTabNavigator<TabParamList>();
export const navigationRef = createNavigationContainerRef<RootStackParamList>();

const TAB_ROUTE: Record<TabKey, keyof TabParamList> = {
  exchange: 'Exchanges',
  calendar: 'Calendar',
  settings: 'Settings',
};
const ROUTE_TAB: Record<keyof TabParamList, TabKey> = {
  Exchanges: 'exchange',
  Calendar: 'calendar',
  Settings: 'settings',
};

function FloatingTabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const current = state.routes[state.index].name as keyof TabParamList;
  return (
    <TabBarDock bottomInset={insets.bottom}>
      <TabBar active={ROUTE_TAB[current]} onChange={k => navigation.navigate(TAB_ROUTE[k])} />
    </TabBarDock>
  );
}

const renderTabBar = (props: BottomTabBarProps) => <FloatingTabBar {...props} />;

function MainTabs() {
  return (
    <Tabs.Navigator
      screenOptions={{ headerShown: false }}
      tabBar={renderTabBar}
    >
      <Tabs.Screen name="Exchanges" component={ExchangesScreen as never} />
      <Tabs.Screen name="Calendar" component={CalendarScreen as never} />
      <Tabs.Screen name="Settings" component={SettingsScreen as never} />
    </Tabs.Navigator>
  );
}

/** 이 앱이 여는 초대 링크인가: 우리 서버(API_ORIGIN)의 공유된 초대장 자원 주소만. */
export function invitationHref(url: string | null | undefined): string | null {
  if (!url) {
    return null;
  }
  const m = /^(https?:\/\/[^/?#]+)\/api\/invitations\/[^/?#]+$/i.exec(url);
  return m && m[1].toLowerCase() === API_ORIGIN.replace(/\/$/, '').toLowerCase() ? url : null;
}

export function RootNavigator() {
  const { status, reload } = useSession();
  const c = useColors();
  const pending = useRef<string | null>(null);

  useEffect(() => {
    const open = (url: string | null | undefined) => {
      const href = invitationHref(url);
      if (!href) {
        return;
      }
      if (navigationRef.isReady()) {
        navigationRef.navigate('InviteAccept', { href });
      } else {
        pending.current = href;
      }
    };
    Linking.getInitialURL().then(open).catch(() => {});
    const sub = Linking.addEventListener('url', e => open(e.url));
    return () => sub.remove();
  }, []);

  if (status === 'loading') {
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  }
  if (status === 'error') {
    return (
      <Screen>
        <ErrorView error={null} onRetry={reload} />
      </Screen>
    );
  }

  const theme = {
    ...DefaultTheme,
    colors: { ...DefaultTheme.colors, background: c.surface, card: c.surface, text: c.ink, primary: c.leafStrong, border: c.line },
  };

  return (
    <NavigationContainer
      ref={navigationRef}
      theme={theme}
      onReady={() => {
        if (pending.current) {
          navigationRef.navigate('InviteAccept', { href: pending.current });
          pending.current = null;
        }
      }}
    >
      <Stack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.surface } }}>
        {status === 'signedIn' ? (
          <>
            <Stack.Screen name="Tabs" component={MainTabs} />
            <Stack.Screen name="Diary" component={DiaryScreen as never} />
            <Stack.Screen name="Write" component={WriteScreen as never} />
            <Stack.Screen
              name="Clip"
              component={ClipScreen as never}
              options={{ presentation: 'fullScreenModal', animation: 'fade', gestureEnabled: false }}
            />
            <Stack.Screen
              name="Record"
              component={RecordScreen as never}
              options={{ presentation: 'fullScreenModal', gestureEnabled: false }}
            />
            <Stack.Screen name="Invite" component={InviteScreen as never} />
            <Stack.Screen name="Profile" component={ProfileScreen as never} />
            <Stack.Screen name="DeleteAccount" component={DeleteAccountScreen as never} />
          </>
        ) : (
          <Stack.Screen name="Auth" component={AuthScreen} />
        )}
        <Stack.Screen name="InviteAccept" component={InviteAcceptScreen as never} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
