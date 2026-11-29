/** '카카오로 시작하기'. 그 자원(진입점, 초대장)에 kakao-login 링크가 있을 때만. 처음이면 그때 가입된다. */
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ApiError } from '../api/client';
import { hasLink, type Linked } from '../api/hal';
import { useSession } from '../api/session';
import { Button } from '../components/Button';
import { KakaoCancelled, kakaoAccessToken } from '../native/kakao';
import { space, type as t, useColors } from '../theme';

export function kakaoErrorText(e: unknown): string {
  if (e instanceof ApiError) {
    switch (e.status) {
      case 401:
        return '카카오 로그인이 끝나지 않았어요. 다시 해 주세요';
      case 429:
        return '잠시 뒤에 다시 해 주세요';
      case 502:
        return '카카오에 연결하지 못했어요. 잠시 뒤에 다시 해 주세요';
      case 503:
        return '지금은 카카오로 시작할 수 없어요';
    }
  }
  return '연결이 잠깐 끊겼어요. 다시 해 주세요';
}

export function KakaoStart({ from, onDone }: { from: Linked; onDone?: () => void }) {
  const { signIn } = useSession();
  const c = useColors();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!hasLink(from, 'kakao-login')) {
    return null;
  }

  async function start() {
    setBusy(true);
    setError(null);
    try {
      const accessToken = await kakaoAccessToken();
      await signIn(from, 'kakao-login', { accessToken });
      onDone?.();
    } catch (e) {
      if (!(e instanceof KakaoCancelled)) {
        setError(kakaoErrorText(e));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.wrap}>
      {error ? (
        <Text accessibilityLiveRegion="polite" style={[t.caption, styles.center, { color: c.clayStrong }]}>
          {error}
        </Text>
      ) : null}
      <Button block disabled={busy} onPress={start}>
        카카오로 시작하기
      </Button>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space[3], alignSelf: 'stretch' },
  center: { textAlign: 'center' },
});
