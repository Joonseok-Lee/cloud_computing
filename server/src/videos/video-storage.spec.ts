import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough, Readable } from 'node:stream';
import { NotFoundException, PayloadTooLargeException } from '@nestjs/common';
import { LocalDiskVideoStorage } from './video-storage.js';

describe('LocalDiskVideoStorage', () => {
  let dir: string;
  let storage: LocalDiskVideoStorage;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'video-storage-'));
    process.env.UPLOAD_DIR = dir;
    storage = new LocalDiskVideoStorage();
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('올린 것은 commit 하기 전까지 보이지 않는다 (임시 파일)', async () => {
    const staged = await storage.save('k1', Readable.from([Buffer.from('abc')]), 100);
    expect(staged.size).toBe(3);
    await expect(storage.open('k1')).rejects.toBeInstanceOf(NotFoundException);
    await staged.commit();
    expect(await storage.size('k1')).toBe(3);
    expect(readFileSync(join(dir, 'k1'), 'utf8')).toBe('abc');
  });

  it('discard 하면 임시 파일이 남지 않는다', async () => {
    const staged = await storage.save('k2', Readable.from([Buffer.from('abc')]), 100);
    await staged.discard();
    expect(readdirSync(dir)).toEqual([]);
  });

  it('같은 키로 둘이 동시에 올려도 서로의 파일을 건드리지 않는다', async () => {
    const [a, b] = await Promise.all([
      storage.save('k3', Readable.from([Buffer.from('aaaa')]), 100),
      storage.save('k3', Readable.from([Buffer.from('bbbb')]), 100),
    ]);
    await b.discard();
    await a.commit();
    expect(readFileSync(join(dir, 'k3'), 'utf8')).toBe('aaaa');
    expect(readdirSync(dir)).toEqual(['k3']);
  });

  it('한도를 넘으면 413, 파일은 지우고 원본은 끝까지 읽어 버린다 (연결을 끊지 않는다)', async () => {
    const source = new PassThrough();
    const saving = storage.save('k4', source, 5);
    source.write(Buffer.from('123'));
    source.write(Buffer.from('456'));
    source.end(Buffer.from('789'));
    await expect(saving).rejects.toBeInstanceOf(PayloadTooLargeException);
    await new Promise((r) => setTimeout(r, 10));
    // 오류로 끊지 않고 끝까지 읽었다
    expect(source.errored).toBeNull();
    expect(source.readableEnded).toBe(true);
    expect(readdirSync(dir)).toEqual([]);
  });

  it('없는 파일을 열면 404', async () => {
    await expect(storage.open('nothing')).rejects.toBeInstanceOf(NotFoundException);
    expect(existsSync(join(dir, 'nothing'))).toBe(false);
  });

  it('범위를 열면 그 바이트만', async () => {
    const staged = await storage.save('k5', Readable.from([Buffer.from('0123456789')]), 100);
    await staged.commit();
    const { stream } = await storage.open('k5', { start: 2, end: 5 });
    const chunks: Buffer[] = [];
    for await (const c of stream) chunks.push(c as Buffer);
    expect(Buffer.concat(chunks).toString()).toBe('2345');
  });
});

describe('LocalDiskVideoStorage 정리', () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'video-storage-'));
    process.env.UPLOAD_DIR = dir;
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('한도를 넘은 뒤 버리는 양에도 상한이 있다 — 끝없이 보내면 끊는다', async () => {
    const storage = new LocalDiskVideoStorage();
    const source = new PassThrough();
    const saving = storage.save('k6', source, 5);
    source.write(Buffer.alloc(6));
    await expect(saving).rejects.toBeInstanceOf(PayloadTooLargeException);
    // 한도의 몇 배를 더 보내면
    for (let i = 0; i < 20; i++) source.write(Buffer.alloc(5));
    await new Promise((r) => setTimeout(r, 10));
    expect(source.destroyed).toBe(true);
  });

  it('시작할 때 오래된 .part 를 지운다', async () => {
    const { utimesSync, writeFileSync } = await import('node:fs');
    writeFileSync(join(dir, 'old.x.part'), 'x');
    writeFileSync(join(dir, 'fresh.y.part'), 'y');
    writeFileSync(join(dir, 'keep'), 'z');
    const old = new Date(Date.now() - 2 * 60 * 60 * 1000);
    utimesSync(join(dir, 'old.x.part'), old, old);
    await new LocalDiskVideoStorage().onModuleInit();
    expect(readdirSync(dir).sort()).toEqual(['fresh.y.part', 'keep']);
  });
});
