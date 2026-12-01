/**
 * 옆으로 넘기는 몇 장 (일기 상세: 일기 → 영상). 넘김 표시(페이지 점)는 두지 않는다.
 *
 * 넘김은 네이티브 페이저(react-native-pager-view: iOS SwiftUI paged TabView, Android Compose pager)가 한다.
 * 손짓 판정·관성·손 뗄 때 넘어가기·다른 제스처와의 우선순위를 OS 에 맡긴다 — JS 로 터치를 가로채지 않는다.
 *
 * 한 번 밀면 한 번만 넘어간다:
 *  - 화면 뒤로가기 제스처는 첫 장일 때만 켠다(onBackGestureChange). 둘째 장에서 오른쪽으로 밀면 첫 장으로만.
 *  - 첫 장에서 오른쪽으로 갈 장은 없다(overdrag 끔). 화면 뒤로가기는 OS 의 왼쪽 가장자리 스와이프·뒤로 버튼이 한다.
 *  - Android 뒤로(버튼·제스처)도 둘째 장부터는 앞 장으로만.
 */
import React, { useEffect, useRef, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';
import PagerView, { type PagerViewRef } from 'react-native-pager-view';
import { pageHaptic } from '../native/haptics';

type Page = React.ReactNode | ((visible: boolean) => React.ReactNode);

export function SwipePager({
  children,
  header,
  onChange,
  onBackGestureChange,
  testID,
}: {
  /** 장마다 노드, 또는 (보이는지) => 노드 */
  children: Page | Page[];
  /** 넘어가지 않고 페이저 위에 고정되는 부분 */
  header?: React.ReactNode;
  onChange?: (index: number) => void;
  /** 화면 뒤로가기 제스처를 켜 둘지 (첫 장일 때만 true) */
  onBackGestureChange?: (enabled: boolean) => void;
  testID?: string;
}) {
  const pages = (Array.isArray(children) ? children : [children]).filter(
    p => p != null && p !== false,
  );
  const pager = useRef<PagerViewRef>(null);
  const [index, setIndex] = useState(0);

  const backGesture = useRef(onBackGestureChange);
  backGesture.current = onBackGestureChange;
  useEffect(() => {
    backGesture.current?.(index === 0);
  }, [index]);

  // Android 뒤로: 둘째 장부터는 앞 장으로만
  useEffect(() => {
    if (index === 0) {
      return;
    }
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      pager.current?.setPage(index - 1);
      return true;
    });
    return () => sub.remove();
  }, [index]);

  return (
    <View style={styles.root}>
      {header}
      <PagerView
        ref={pager}
        testID={testID}
        style={styles.pager}
        initialPage={0}
        overdrag={false}
        onPageSelected={e => {
          const next = Math.round(e.nativeEvent.position);
          if (next === index) {
            return;
          }
          pageHaptic();
          setIndex(next);
          onChange?.(next);
        }}
      >
        {pages.map((page, i) => (
          // 두 장 모두 스크린 리더로 닿게 둔다 (손짓 말고는 넘길 길이 없으니까)
          <View key={String(i)} collapsable={false} style={styles.page}>
            {typeof page === 'function' ? page(i === index) : page}
          </View>
        ))}
      </PagerView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  pager: { flex: 1 },
  page: { flex: 1 },
});
