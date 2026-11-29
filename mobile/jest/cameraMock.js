/* eslint-env jest */
const React = require('react');
const { View } = require('react-native');

const recorder = {
  start: jest.fn(async () => {}),
  stop: jest.fn(async () => ({ path: '/tmp/clip.mp4', durationMs: 4800 })),
};

module.exports = {
  __esModule: true,
  VIDEO_CONTENT_TYPE: 'video/mp4',
  CameraPreview: React.forwardRef((props, ref) => {
    React.useImperativeHandle(ref, () => ({
      startRecording: async (onFinished, onError) => {
        recorder.start();
        module.exports.__finish = onFinished;
        module.exports.__error = onError;
      },
      stopRecording: async () => {
        const r = await recorder.stop();
        module.exports.__finish?.(r);
      },
    }));
    return React.createElement(View, { testID: 'camera-preview', style: props.style });
  }),
  useCameraReady: () => ({ ready: true, request: async () => true }),
  __recorder: recorder,
};
