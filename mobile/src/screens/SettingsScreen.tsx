/**
 * 설정 탭. 제목 없이 프로필 → 교환 → 알림 → 계정.
 * 알림은 관리자가 켜 둔 종류만 (settings.notifications), 이름은 notificationTitles, 바꾸기는 update 링크.
 */
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { hasLink, type Resource } from '../api/hal';
import { useResource, useSession } from '../api/session';
import { Avatar } from '../components/Avatar';
import { Icon } from '../components/Icon';
import { SettingsGroup, SettingsRow } from '../components/SettingsRow';
import { TAB_BAR_CLEARANCE } from '../components/TabBar';
import type { ScreenProps } from '../navigation/types';
import { space, type as t, useColors } from '../theme';
import { ErrorView, Loading, Screen } from './parts';

type Settings = Resource<{
  name: string;
  email: string;
  notifications: Record<string, boolean>;
  notificationTitles: Record<string, string>;
}>;

export function SettingsScreen({ navigation }: ScreenProps) {
  const { client, root, signOut } = useSession();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const settings = useResource(() => client.follow<Settings>(root!, 'settings'), [client, root]);
  const list = useResource(() => client.follow<{ total: number }>(root!, 'exchanges'), [client, root]);

  useEffect(() => navigation.addListener?.('focus', () => settings.reload()), [navigation, settings.reload]); // eslint-disable-line react-hooks/exhaustive-deps

  const s = settings.data as Settings | null;
  const editable = hasLink(s, 'update');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle(type: string, next: boolean) {
    setSaving(true);
    setError(null);
    try {
      const updated = await client.follow<Settings>(s!, 'update', { body: { notifications: { [type]: next } } });
      settings.setData(updated as Settings);
    } catch {
      setError('알림을 바꾸지 못했어요. 다시 해 주세요');
    } finally {
      setSaving(false);
    }
  }

  if (settings.error) {
    return (
      <Screen>
        <ErrorView error={settings.error} onRetry={settings.reload} />
      </Screen>
    );
  }
  if (!s) {
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  }

  const profile = (
    <>
      <Avatar name={s.name} size="md" decorative />
      <View style={styles.grow}>
        <Text style={[t.label, { color: c.ink }]}>{s.name}</Text>
        {editable ? <Text style={[t.caption, { color: c.inkMuted }]}>닉네임 바꾸기</Text> : null}
      </View>
    </>
  );

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={[
          styles.main,
          { paddingTop: Math.max(insets.top, space[4]) + space[3], paddingBottom: TAB_BAR_CLEARANCE + insets.bottom },
        ]}
      >
        <SettingsGroup>
          {editable ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${s.name}, 닉네임 바꾸기`}
              onPress={() => navigation.navigate('Profile', { settings: s })}
              style={({ pressed }) => [styles.profile, pressed && { backgroundColor: c.surface }]}
            >
              {profile}
              <Icon name="chevron-right" size={20} color={c.inkMuted} />
            </Pressable>
          ) : (
            <View style={styles.profile}>{profile}</View>
          )}
        </SettingsGroup>

        <SettingsGroup title="교환">
          {list.data ? (
            <SettingsRow
              label="교환 상대"
              value={`${list.data.total}명`}
              onPress={() => navigation.navigate('Exchanges')}
            />
          ) : null}
          {hasLink(root, 'invitations') ? (
            <SettingsRow label="새 교환 초대" onPress={() => navigation.navigate('Invite')} />
          ) : null}
        </SettingsGroup>

        {Object.keys(s.notifications).length ? (
          <SettingsGroup title="알림">
            {Object.entries(s.notifications).map(([type, on]) => (
              <SettingsRow
                key={type}
                control="switch"
                label={s.notificationTitles[type] ?? type}
                checked={on}
                disabled={!editable || saving}
                onChange={next => toggle(type, next)}
              />
            ))}
          </SettingsGroup>
        ) : null}
        {error ? (
          <Text accessibilityLiveRegion="polite" style={[t.caption, { color: c.clayStrong }]}>
            {error}
          </Text>
        ) : null}

        <SettingsGroup title="계정">
          <SettingsRow label="로그아웃" onPress={signOut} />
          {hasLink(s, 'delete-account') ? (
            <SettingsRow
              label="계정 삭제"
              description="교환한 일기와 영상이 모두 지워져요"
              onPress={() => navigation.navigate('DeleteAccount', { settings: s })}
            />
          ) : null}
        </SettingsGroup>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  main: { gap: space[4], paddingHorizontal: space[5] },
  profile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    minHeight: 76,
    paddingVertical: space[3],
    paddingHorizontal: space[4],
  },
  grow: { flex: 1, gap: 2 },
});
