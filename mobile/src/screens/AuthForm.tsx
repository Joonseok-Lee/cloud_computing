/** 로그인 · 가입 폼. 어느 자원이든 login · signup 링크가 있으면 그 링크로 (진입점, 초대장). */
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { hasLink, type Linked } from '../api/hal';
import { useSession } from '../api/session';
import { Button } from '../components/Button';
import { TextField } from '../components/TextField';
import { space, type as t, useColors } from '../theme';
import { errorText } from './parts';

export type AuthMode = 'login' | 'signup';

export function AuthForm({
  from,
  initialMode,
  onDone,
}: {
  from: Linked;
  initialMode?: AuthMode;
  onDone?: () => void;
}) {
  const { signIn } = useSession();
  const c = useColors();
  const canLogin = hasLink(from, 'login');
  const canSignup = hasLink(from, 'signup');
  const [mode, setMode] = useState<AuthMode>(initialMode ?? (canLogin ? 'login' : 'signup'));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ready = email.trim() && password && (mode === 'login' || name.trim());

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const body: Record<string, string> = { email: email.trim(), password };
      if (mode === 'signup') {
        body.name = name.trim();
      }
      await signIn(from, mode, body);
      onDone?.();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }

  const other: AuthMode = mode === 'login' ? 'signup' : 'login';
  const canSwitch = other === 'login' ? canLogin : canSignup;

  return (
    <View style={styles.form}>
      <TextField
        label="이메일"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
      />
      <TextField
        label="비밀번호"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        textContentType={mode === 'signup' ? 'newPassword' : 'password'}
        hint={mode === 'signup' ? '8자 이상' : undefined}
      />
      {mode === 'signup' ? (
        <TextField label="닉네임" value={name} onChangeText={setName} maxLength={30} textContentType="nickname" />
      ) : null}
      {error ? (
        <Text accessibilityLiveRegion="polite" style={[t.caption, { color: c.clayStrong }]}>
          {error}
        </Text>
      ) : null}
      <Button block disabled={!ready || busy} onPress={submit}>
        {mode === 'login' ? '로그인' : '가입하기'}
      </Button>
      {canSwitch ? (
        <Button variant="quiet" onPress={() => setMode(other)}>
          {other === 'signup' ? '처음이에요 · 가입하기' : '이미 계정이 있어요 · 로그인'}
        </Button>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: space[4], alignSelf: 'stretch' },
});
