/** 일기 쓰기: 빈 종이 한 장(17줄), 안내 한 줄, 아래 '보내기'. 보내기는 write 링크가 있을 때만. */
import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { hasLink, type Linked } from '../api/hal';
import { useSession } from '../api/session';
import { Button } from '../components/Button';
import { DiaryPage } from '../components/DiaryPage';
import { formatDay } from '../format';
import type { ScreenProps } from '../navigation/types';
import { space, type as t, useColors } from '../theme';
import { BackHeader, BottomAction, Screen, errorText } from './parts';

export function WriteScreen({
  navigation,
  route,
}: ScreenProps<{ from: Linked; partnerName: string; date: string }>) {
  const { from, partnerName, date } = route.params;
  const { client } = useSession();
  const c = useColors();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    setSending(true);
    setError(null);
    try {
      await client.follow(from, 'write', { body: { body: text } });
      navigation.goBack();
    } catch (e) {
      setError(errorText(e));
      setSending(false);
    }
  }

  return (
    <Screen>
      <BackHeader
        title={`${partnerName} 님에게 보낼 일기`}
        onBack={navigation.goBack}
        backLabel="쓰기 닫기"
      />
      {/* 키보드가 올라오면 남은 높이에 맞춰 종이 전체가 줄어든다 (DiaryPage 가 높이에 맞춰 축소) */}
      <KeyboardAvoidingView
        testID="write-keyboard"
        style={styles.fill}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.main}>
          <DiaryPage
            date={formatDay(date)}
            author="나"
            editable
            value={text}
            onChange={setText}
          />
          <Text
            accessibilityLiveRegion="polite"
            style={[
              t.caption,
              styles.note,
              { color: error ? c.clayStrong : c.inkMuted },
            ]}
          >
            {error ?? `보내면 ${partnerName} 님에게 바로 도착해요.`}
          </Text>
        </View>
        {hasLink(from, 'write') ? (
          <BottomAction>
            <Button block disabled={!text.trim() || sending} onPress={send}>
              보내기
            </Button>
          </BottomAction>
        ) : null}
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  main: {
    flex: 1,
    gap: space[3],
    paddingTop: space[3],
    paddingHorizontal: space[5],
  },
  note: { alignSelf: 'stretch' },
});
