import request from 'supertest';
import { Client, createTestApp, rels, type TestApp } from './support/app.js';

describe('진입점과 카카오 로그인 (e2e)', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(async () => {
    await t.close();
  });

  it('/api/health — 배포 후 확인에 쓴다', () => {
    return request(t.app.getHttpServer()).get('/api/health').expect(200).expect({ status: 'ok' });
  });

  it('HAL 미디어 타입으로 답한다', async () => {
    const res = await request(t.app.getHttpServer()).get('/api').expect(200);
    expect(res.headers['content-type']).toMatch(/^application\/hal\+json/);
  });

  it('로그인 전에는 kakao-login 하나만 준다 (온보딩)', async () => {
    const root = await new Client(t.app).root();
    expect(rels(root)).toEqual(['kakao-login', 'self']);
    expect(root._links['kakao-login'].method).toBe('POST');
    expect(root._links['kakao-login'].title).toBeTruthy();
  });

  it('카카오 토큰으로 처음 로그인하면 가입되고, 닉네임이 이름이 된다', async () => {
    const client = new Client(t.app);
    const token = await client.kakaoLogin('1001', '민아');
    expect(token).toMatchObject({ tokenType: 'Bearer', isNewUser: true });
    expect(token.accessToken).toEqual(expect.any(String));
    expect(token._links.root.href).toBe('/api');
    const me = await client.follow(await client.root(), 'me');
    expect(me).toMatchObject({ name: '민아', role: 'user', email: null });
  });

  it('같은 카카오 계정으로 다시 로그인하면 같은 사용자다 (이름은 바꾸지 않는다)', async () => {
    const first = new Client(t.app);
    await first.kakaoLogin('1002', '준');
    const id = (await first.follow(await first.root(), 'me')).id as string;

    const again = new Client(t.app);
    const token = await again.kakaoLogin('1002', '바뀐닉네임');
    expect(token.isNewUser).toBe(false);
    const me = await again.follow(await again.root(), 'me');
    expect(me.id).toBe(id);
    expect(me.name).toBe('준');
  });

  it('카카오가 이메일을 주면 저장한다', async () => {
    const client = new Client(t.app);
    await client.kakaoLogin('mail@diary.test', '메일');
    expect((await client.follow(await client.root(), 'me')).email).toBe('mail@diary.test');
  });

  it('닉네임을 주지 않으면 기본 이름', async () => {
    const client = new Client(t.app);
    await client.kakaoLogin('1003', '');
    expect((await client.follow(await client.root(), 'me')).name).toBe('카카오 사용자');
  });

  it('우리 앱 것이 아니거나 틀린 카카오 토큰은 401', async () => {
    const client = new Client(t.app);
    await client.follow(await client.root(), 'kakao-login', { body: { accessToken: 'other-app:1:x' }, status: 401 });
  });

  it('accessToken 이 없으면 400', async () => {
    const client = new Client(t.app);
    await client.follow(await client.root(), 'kakao-login', { body: {}, status: 400 });
  });

  it('KAKAO_APP_ID 가 설정되지 않았으면 503', async () => {
    const saved = process.env.KAKAO_APP_ID;
    delete process.env.KAKAO_APP_ID;
    const client = new Client(t.app);
    await client.follow(await client.root(), 'kakao-login', { body: { accessToken: 'kakao:1:x' }, status: 503 });
    process.env.KAKAO_APP_ID = saved;
  });

  it('이메일·비밀번호 가입·로그인은 없다', async () => {
    await request(t.app.getHttpServer()).post('/api/auth/signup').send({}).expect(404);
    await request(t.app.getHttpServer()).post('/api/auth/token').send({}).expect(404);
  });

  it('로그인하면 me · exchanges · calendar · invitations · settings · notifications 를 준다', async () => {
    const client = new Client(t.app);
    await client.kakaoLogin('1004', '나');
    const root = await client.root();
    expect(rels(root)).toEqual(['calendar', 'exchanges', 'invitations', 'me', 'notifications', 'self', 'settings']);
    expect(root._links.calendar.templated).toBe(true);
  });

  it('토큰 없이 me 를 부르면 401, 엉터리 토큰도 401', async () => {
    await request(t.app.getHttpServer()).get('/api/me').expect(401);
    await request(t.app.getHttpServer()).get('/api/me').set('authorization', 'Bearer nonsense').expect(401);
  });
});
