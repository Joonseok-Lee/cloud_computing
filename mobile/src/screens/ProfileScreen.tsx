/** 닉네임 바꾸기: settings 의 update 링크로 PATCH { name }. */
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { hasLink, type Resource } from '../api/hal';
import { useSession } from '../api/session';
import { Button } from '../components/Button';
import { TextField } from '../components/TextField';
import type { ScreenProps } from '../navigation/types';
import { space } from '../theme';
import { BackHeader, BottomAction, Screen, errorText } from './parts';

export function ProfileScreen({ navigation, route }: ScreenProps<{ settings: Resource }>) {
  const settings = route.params.settings as Resource<{ name: string }>;
  const { client } = useSession();
  const [name, setName] = useState(settings.name);
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    setError(undefined);
    try {
      await client.follow(settings, 'update', { body: { name: name.trim() } });
      navigation.goBack();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }

  return (
    <Screen>
      <BackHeader onBack={navigation.goBack} backLabel="설정으로" />
      <View style={styles.main}>
        <TextField label="닉네임" value={name} onChangeText={setName} maxLength={30} error={error} />
      </View>
      {hasLink(settings, 'update') ? (
        <BottomAction>
          <Button block disabled={!name.trim() || name.trim() === settings.name || busy} onPress={save}>
            저장
          </Button>
        </BottomAction>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  main: { flex: 1, paddingTop: space[6], paddingHorizontal: space[5] },
});
