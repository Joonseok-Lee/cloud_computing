/** 한 상대와의 한 달 도장. 이전·다음 달은 그 링크가 있을 때만 (onPrev / onNext). */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { radius, size, space, type as t, useColors } from '../theme';
import { Icon } from './Icon';
import { Stamp } from './Stamp';

export type DayMark = 'both' | 'one-me' | 'one-partner' | 'none';

const WEEK = ['일', '월', '화', '수', '목', '금', '토'];

export function StampCalendar({
  year,
  month,
  days = {},
  today,
  selected,
  onSelect,
  onPrev,
  onNext,
  legend = true,
}: {
  year: number;
  /** 1–12 */
  month: number;
  days?: Record<number, DayMark>;
  /** 이번 달일 때 오늘 날짜 */
  today?: number;
  selected?: number;
  onSelect?: (day: number) => void;
  onPrev?: () => void;
  onNext?: () => void;
  legend?: boolean;
}) {
  const c = useColors();
  const first = new Date(year, month - 1, 1).getDay();
  const daysIn = new Date(year, month, 0).getDate();
  const cells: React.ReactNode[] = [];
  for (let b = 0; b < first; b++) {
    cells.push(<View key={`b${b}`} style={styles.cell} />);
  }
  for (let d = 1; d <= daysIn; d++) {
    const v = days[d] ?? 'none';
    const state = v === 'both' ? 'both' : v.startsWith('one') ? 'one' : 'none';
    const future = today !== undefined && d > today;
    cells.push(
      <View key={d} style={styles.cell}>
        <Stamp
          day={d}
          state={state}
          who={v === 'one-partner' ? 'partner' : 'me'}
          today={d === today}
          selected={d === selected}
          disabled={future}
          onPress={() => onSelect?.(d)}
        />
      </View>,
    );
  }
  return (
    <View
      accessibilityLabel={`${year}년 ${month}월 교환 달력`}
      style={[styles.cal, { backgroundColor: c.surfaceRaised }]}
    >
      <View style={styles.head}>
        <NavButton label="이전 달" icon="chevron-left" onPress={onPrev} />
        <Text accessibilityRole="header" style={[t.diaryTitle, { color: c.ink }]}>
          {year}년 {month}월
        </Text>
        <NavButton label="다음 달" icon="chevron-right" onPress={onNext} />
      </View>
      <View style={styles.row} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {WEEK.map((w, i) => (
          <Text key={w} style={[t.caption, styles.week, { color: i === 0 ? c.clayStrong : c.inkMuted }]}>
            {w}
          </Text>
        ))}
      </View>
      <View style={[styles.row, styles.grid]}>{cells}</View>
      {legend ? (
        <View style={styles.legend}>
          <Key label="서로 교환" style={{ backgroundColor: c.stampBoth, borderColor: c.stampBothRing }} />
          <Key
            label="한 명만"
            style={{ backgroundColor: c.stampOnePale, borderColor: c.stampOneRing }}
            half={c.stampOne}
          />
          <Key label="없음" style={{ borderColor: c.lineStrong }} />
        </View>
      ) : null}
    </View>
  );
}

function NavButton({ label, icon, onPress }: { label: string; icon: 'chevron-left' | 'chevron-right'; onPress?: () => void }) {
  const c = useColors();
  if (!onPress) {
    return <View style={styles.iconbtn} />;
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.iconbtn, pressed && { backgroundColor: c.surface }]}
    >
      <Icon name={icon} size={22} color={c.ink} />
    </Pressable>
  );
}

function Key({ label, style, half }: { label: string; style: object; half?: string }) {
  const c = useColors();
  return (
    <View style={styles.keyRow}>
      <View style={[styles.key, style]}>
        {half ? <View style={[styles.keyHalf, { backgroundColor: half }]} /> : null}
      </View>
      <Text style={[t.caption, { color: c.inkMuted }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  cal: {
    paddingTop: space[3],
    paddingHorizontal: space[3],
    paddingBottom: space[5],
    borderRadius: radius.lg,
  },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: space[2] },
  iconbtn: {
    width: size.touchIos,
    height: size.touchIos,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: { flexDirection: 'row', flexWrap: 'wrap' },
  grid: { rowGap: space[1] },
  week: { width: `${100 / 7}%`, textAlign: 'center', paddingTop: space[1], paddingBottom: space[2] },
  cell: { width: `${100 / 7}%`, alignItems: 'center' },
  legend: { flexDirection: 'row', justifyContent: 'center', gap: space[4], marginTop: space[4] },
  keyRow: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  key: { width: 14, height: 14, borderRadius: radius.full, borderWidth: 1.5, overflow: 'hidden' },
  keyHalf: { position: 'absolute', left: 0, top: 0, bottom: 0, width: '50%' },
});
