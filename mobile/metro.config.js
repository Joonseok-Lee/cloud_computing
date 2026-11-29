const path = require('path');
const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');

/**
 * Metro configuration
 * https://reactnative.dev/docs/metro
 *
 * 목 어댑터가 API 명세의 예시 응답(server/api-spec/examples)을 읽도록 그 폴더를 지켜본다.
 *
 * @type {import('@react-native/metro-config').MetroConfig}
 */
const config = {
  watchFolders: [path.resolve(__dirname, '../server/api-spec')],
};

module.exports = mergeConfig(getDefaultConfig(__dirname), config);
