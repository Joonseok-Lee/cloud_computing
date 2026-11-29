/**
 * 계정 삭제 확인. 되돌릴 수 없는 행동이라 설정 줄에서 바로 하지 않고 여기서 무엇이 사라지는지 말한다.
 * settings 의 delete-account 링크(DELETE → 204)가 있을 때만 지울 수 있다. 지우면 로그아웃.
 */
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { hasLink, type Resource } from '../api/hal';
import { useSession } from '../api/session';
import { Button } from '../components/Button';
import type { ScreenProps } from '../navigation/types';
import { space, type as t, useColors } from '../theme';
import { BackHeader, BottomAction, Screen, errorText } from './parts';

export function DeleteAccountScreen({ navigation, route }: ScreenProps<{ settings: Resource }>) {
  const { settings } = route.params;
  const { client, reload } = useSession();
  const c = useColors();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await client.follow(settings, 'delete-account');
      await client.signOut();
      await reload();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }

  return (
    <Screen>
      <BackHeader onBack={navigation.goBack} backLabel="설정으로" />
      <View style={styles.main}>
        <Text accessibilityRole="header" style={[t.title, { color: c.ink }]}>
          계정을 지울까요?
        </Text>
        <Text style={[t.body, { color: c.inkMuted }]}>교환한 일기와 영상이 모두 지워져요. 되돌릴 수 없어요.</Text>
        {error ? (
          <Text accessibilityLiveRegion="polite" style={[t.caption, { color: c.clayStrong }]}>
            {error}
          </Text>
        ) : null}
      </View>
      {hasLink(settings, 'delete-account') ? (
        <BottomAction>
          <Button block variant="secondary" disabled={busy} onPress={remove}>
            계정 지우기
          </Button>
        </BottomAction>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  main: { flex: 1, gap: space[2], paddingTop: space[6], paddingHorizontal: space[5] },
});
