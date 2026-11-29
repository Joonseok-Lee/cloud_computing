/** 화면 넘김 햅틱. react-native-haptic-feedback 은 이 파일 한 곳에서만 쓴다. */
import HapticFeedback from 'react-native-haptic-feedback';

export function pageHaptic() {
  HapticFeedback.trigger('selection');
}
