/* eslint-env jest */
// 네이티브 모듈은 테스트에서 가짜로 바꾼다. 화면 로직만 본다.
jest.mock('react-native-keychain', () => {
  let saved = null;
  return {
    setGenericPassword: jest.fn(async (_u, p) => {
      saved = p;
      return true;
    }),
    getGenericPassword: jest.fn(async () =>
      saved ? { username: 'token', password: saved } : false,
    ),
    resetGenericPassword: jest.fn(async () => {
      saved = null;
      return true;
    }),
  };
});

jest.mock('@react-native-clipboard/clipboard', () => ({
  setString: jest.fn(),
  getString: jest.fn(async () => ''),
}));

jest.mock('react-native-video', () => {
  const React = require('react');
  const { View } = require('react-native');
  const Video = React.forwardRef((props, _ref) =>
    React.createElement(View, { testID: props.testID ?? 'video', ...props }),
  );
  return { __esModule: true, default: Video };
});

jest.mock('./../src/native/camera', () => require('./cameraMock'));

jest.mock('react-native-safe-area-context', () =>
  require('react-native-safe-area-context/jest/mock').default,
);

jest.mock('./../src/native/kakao', () => {
  class KakaoCancelled extends Error {}
  return {
    __esModule: true,
    KakaoCancelled,
    kakaoAccessToken: jest.fn(async () => 'kakao-sdk-token'),
  };
});

jest.mock('./../src/native/haptics', () => ({ __esModule: true, pageHaptic: jest.fn() }));

// 네이티브 페이저: 손짓 판정은 OS 몫이라 테스트에서는 '이 장을 골랐다'(pageSelected)만 흉내 낸다.
// setPage 는 실제처럼 그 장을 고른 것으로 알린다.
jest.mock('react-native-pager-view', () => {
  const React = require('react');
  const { View } = require('react-native');
  const PagerView = React.forwardRef((props, ref) => {
    const { children, onPageSelected, ...rest } = props;
    const select = position => onPageSelected?.({ nativeEvent: { position } });
    React.useImperativeHandle(ref, () => ({
      setPage: select,
      setPageWithoutAnimation: select,
      setScrollEnabled: () => {},
    }));
    return React.createElement(View, { ...rest, onPageSelected }, children);
  });
  return { __esModule: true, default: PagerView };
});
