import appJson from '../app.json';
import { API_ORIGIN, USE_MOCK } from './config';

// 이 테스트만 Node 로 네이티브 설정 파일을 읽는다 (@types/node 없이 쓰는 두 함수만)
declare const require: (m: string) => unknown;
declare const __dirname: string;
const fs = require('fs') as { readFileSync: (p: string, enc: 'utf8') => string };
const path = require('path') as { join: (...p: string[]) => string; resolve: (...p: string[]) => string };
const root = path.resolve(__dirname, '..');

describe('서버 주소는 app.json 한 곳', () => {
  it('JS 는 app.json 의 apiOrigin 을 쓰고, 목 어댑터는 기본으로 꺼져 있다', () => {
    expect(API_ORIGIN).toBe(appJson.apiOrigin);
    expect(appJson.useMock).toBe(false);
    expect(USE_MOCK).toBe(false);
  });

  it('Android 는 app.json 을 읽어 초대 링크 호스트를 정한다', () => {
    const gradle = fs.readFileSync(path.join(root, 'android/app/build.gradle'), 'utf8');
    expect(gradle).toMatch(/app\.json/);
  });

  it('iOS 빌드 설정 API_HOST 가 app.json 의 호스트와 같다 (초대 링크 entitlement)', () => {
    const pbx = fs.readFileSync(path.join(root, 'ios/DiaryExchange.xcodeproj/project.pbxproj'), 'utf8');
    const hosts = [...pbx.matchAll(/API_HOST = "?([^";]+)"?;/g)].map(m => m[1]);
    expect(hosts.length).toBeGreaterThan(0);
    for (const h of hosts) {
      expect(h).toBe(new URL(appJson.apiOrigin).host);
    }
  });
});
