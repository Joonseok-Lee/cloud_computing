/**
 * 일기 한 장. 스크롤하지 않는다 — 17줄을 넘는 글은 들어오지 않는다.
 * 종이는 335px 폭으로 줄바꿈을 계산하고, 화면에 맞춰 통째로 확대·축소한다 (두 사람이 같은 줄바꿈으로 본다).
 */
import React, { useRef, useState } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  View,
  type LayoutChangeEvent,
  type TextInputContentSizeChangeEvent,
} from 'react-native';
import { DIARY_LINES, LINE_HEIGHT, radius, size, space, type as t, useColors } from '../theme';
import { Avatar } from './Avatar';

export const MAX_DIARY_CHARS = 1000;
const BODY_HEIGHT = DIARY_LINES * LINE_HEIGHT;
const PAD_TOP = space[6];
const PAD_X = space[5];
const PAD_BOTTOM = space[4];
const GAP = space[3];
const HEAD = size.avatarSm;
const FOOT = 16;

export function paperHeight(hasTitle: boolean) {
  return PAD_TOP + HEAD + GAP + (hasTitle ? t.diaryTitle.lineHeight + GAP : 0) + BODY_HEIGHT + GAP + FOOT + PAD_BOTTOM;
}

type Props = {
  date: string;
  author?: string;
  title?: string;
  body?: string;
  emptyText?: string;
  footer?: string;
  editable?: boolean;
  value?: string;
  onChange?: (text: string) => void;
  placeholder?: string;
};

export function DiaryPage(p: Props) {
  const c = useColors();
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const [full, setFull] = useState(false);
  /** 마지막으로 받아들이기 직전의 글 — 감싼 줄이 넘치면 여기로 되돌린다 */
  const beforeLast = useRef(p.value ?? '');

  const h = paperHeight(!!p.title);
  const scale = box ? Math.min(box.w / size.diaryPaperWidth, box.h / h) : 1;

  function onLayout(e: LayoutChangeEvent) {
    const { width, height } = e.nativeEvent.layout;
    setBox({ w: width, h: height });
  }

  function change(next: string) {
    const prev = p.value ?? '';
    const lines = next.split('\n').length;
    const tooManyLines = lines > DIARY_LINES && lines > prev.split('\n').length;
    const tooLong = next.length > MAX_DIARY_CHARS && next.length > prev.length;
    if (tooManyLines || tooLong) {
      setFull(true);
      return;
    }
    setFull(false);
    beforeLast.current = prev;
    p.onChange?.(next);
  }

  /** 줄바꿈 없이 감싼 줄로 넘칠 때: 마지막으로 들어맞던 글로 되돌린다. */
  function contentSize(e: TextInputContentSizeChangeEvent) {
    const height = e.nativeEvent.contentSize.height;
    const v = p.value ?? '';
    if (height > BODY_HEIGHT + 2 && v !== beforeLast.current) {
      setFull(true);
      p.onChange?.(beforeLast.current);
    }
  }

  const body = p.editable ? (
    <TextInput
      accessibilityLabel="일기 본문"
      multiline
      scrollEnabled={false}
      value={p.value}
      onChangeText={change}
      onContentSizeChange={contentSize}
      placeholder={p.placeholder ?? '오늘 하루를 한 장에 적어 보세요.'}
      placeholderTextColor={c.inkMuted}
      textAlignVertical="top"
      spellCheck={false}
      autoCorrect={false}
      maxLength={MAX_DIARY_CHARS}
      maxFontSizeMultiplier={1}
      lineBreakStrategyIOS="hangul-word"
      style={[t.diaryBody, styles.input, { color: c.ink }]}
    />
  ) : p.body ? (
    <Text style={[t.diaryBody, { color: c.ink }]} lineBreakStrategyIOS="hangul-word" maxFontSizeMultiplier={1}>
      {p.body}
    </Text>
  ) : p.emptyText ? (
    <View style={styles.empty}>
      <Text style={[t.body, styles.emptyText, { color: c.inkMuted, backgroundColor: c.surfaceRaised }]}>
        {p.emptyText}
      </Text>
    </View>
  ) : null;

  return (
    <View style={styles.fit} onLayout={onLayout}>
      <View
        style={{
          width: size.diaryPaperWidth * scale,
          height: h * scale,
        }}
      >
        <View
          accessibilityRole="summary"
          style={[
            styles.paper,
            {
              height: h,
              backgroundColor: c.surfaceRaised,
              shadowColor: c.shadow,
              transform: [{ scale }],
            },
          ]}
        >
          <View style={styles.head}>
            {p.author ? <Avatar name={p.author} size="sm" decorative /> : <View style={{ height: HEAD }} />}
            <View>
              {p.author ? <Text style={[t.label, { color: c.ink }]}>{p.author}</Text> : null}
              <Text style={[t.caption, { color: c.inkMuted }]}>{p.date}</Text>
            </View>
          </View>
          {p.title ? <Text style={[t.diaryTitle, { color: c.ink }]}>{p.title}</Text> : null}
          <View style={styles.body}>
            <Lines color={c.line} />
            {body}
          </View>
          <View style={styles.foot}>
            {p.editable ? (
              <Text accessibilityLiveRegion="polite" style={[t.caption, { color: c.clayStrong }]}>
                {full ? '한 장을 다 채웠어요' : ''}
              </Text>
            ) : p.footer ? (
              <Text style={[t.caption, { color: c.inkMuted }]}>{p.footer}</Text>
            ) : null}
          </View>
        </View>
      </View>
    </View>
  );
}

/** 28px 마다 line 색 줄. 글줄과 맞물린다. */
function Lines({ color }: { color: string }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {Array.from({ length: DIARY_LINES }, (_, i) => (
        <View key={i} style={[styles.rule, { top: (i + 1) * LINE_HEIGHT - 1, backgroundColor: color }]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  fit: { flex: 1, alignSelf: 'stretch', alignItems: 'center' },
  paper: {
    width: size.diaryPaperWidth,
    paddingTop: PAD_TOP,
    paddingHorizontal: PAD_X,
    paddingBottom: PAD_BOTTOM,
    gap: GAP,
    borderRadius: radius.lg,
    transformOrigin: 'top left',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 3,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: space[2], height: HEAD },
  body: { height: BODY_HEIGHT, overflow: 'hidden' },
  rule: { position: 'absolute', left: 0, right: 0, height: 1 },
  input: { flex: 1, padding: 0, margin: 0 },
  empty: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[4] },
  emptyText: {
    textAlign: 'center',
    paddingVertical: space[2],
    paddingHorizontal: space[3],
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  foot: { minHeight: FOOT, flexDirection: 'row', alignItems: 'center' },
});
