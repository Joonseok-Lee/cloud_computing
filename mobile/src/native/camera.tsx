/**
 * 카메라 어댑터. VisionCamera 를 이 파일 한 곳에서만 쓴다 — 테스트는 jest/cameraMock.js 로 바꿔 끼운다.
 * 녹화는 CLIP_SECONDS(5초)에서 저절로 끝난다 (maxDuration).
 */
import React, { forwardRef, useCallback, useImperativeHandle, useRef } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import {
  Camera,
  useCameraPermission,
  useMicrophonePermission,
  useVideoOutput,
  type Recorder,
} from 'react-native-vision-camera';
import { CLIP_SECONDS } from '../theme/tokens';

export type Recording = { path: string; durationMs: number };

/** 녹화 파일 형식. record 때 밝히는 contentType 과 같아야 한다. */
export const VIDEO_CONTENT_TYPE = 'video/mp4';

export type CameraPreviewHandle = {
  /** onError: 녹화 도중 끊김 (전화, 저장 공간, 권한 등) */
  startRecording: (onFinished: (r: Recording) => void, onError: (e: Error) => void) => Promise<void>;
  stopRecording: () => Promise<void>;
};

type Props = { style?: StyleProp<ViewStyle>; active?: boolean };

export const CameraPreview = forwardRef<CameraPreviewHandle, Props>(
  function CameraPreviewView({ style, active = true }, ref) {
    const output = useVideoOutput({ enableAudio: true, fileType: 'mp4' });
    const recorder = useRef<Recorder | null>(null);
    const startedAt = useRef(0);

    useImperativeHandle(ref, () => ({
      startRecording: async (onFinished, onError) => {
        const r = await output.createRecorder({ maxDuration: CLIP_SECONDS });
        recorder.current = r;
        startedAt.current = Date.now();
        await r.startRecording(
          path =>
            onFinished({
              path,
              durationMs: Math.min(
                CLIP_SECONDS * 1000,
                Math.round(r.recordedDuration * 1000) || Date.now() - startedAt.current,
              ),
            }),
          onError,
        );
      },
      stopRecording: async () => {
        await recorder.current?.stopRecording();
      },
    }));

    return (
      <Camera
        style={style}
        isActive={active}
        device="back"
        outputs={[output]}
        resizeMode="cover"
      />
    );
  },
);

export function useCameraReady() {
  const camera = useCameraPermission();
  const mic = useMicrophonePermission();
  const request = useCallback(async () => {
    const c = camera.hasPermission || (await camera.requestPermission());
    const m = mic.hasPermission || (await mic.requestPermission());
    return c && m;
  }, [camera, mic]);
  return { ready: camera.hasPermission && mic.hasPermission, request };
}
