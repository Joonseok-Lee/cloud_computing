import { randomUUID } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, readdir, rename, rm, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { Readable } from 'node:stream';
import { Injectable, Logger, NotFoundException, type OnModuleInit, PayloadTooLargeException } from '@nestjs/common';

/** 다 받았지만 아직 보이지 않는 업로드. DB 가 이 업로드를 이긴 쪽으로 정한 뒤에만 commit 한다 */
export interface StagedUpload {
  size: number;
  commit(): Promise<void>;
  discard(): Promise<void>;
}

export interface ByteRange {
  start: number;
  end: number;
}

/** 영상 바이트를 두는 곳. 지금은 로컬 디스크, 나중에 S3 같은 것으로 바꿔 끼운다 */
export abstract class VideoStorage {
  /** 업로드마다 따로 받는다. maxBytes 를 넘으면 413 (원본은 끝까지 읽어 버려 연결을 끊지 않는다) */
  abstract save(key: string, body: Readable, maxBytes: number): Promise<StagedUpload>;
  /** 없으면 404 */
  abstract open(key: string, range?: ByteRange): Promise<{ stream: Readable; size: number }>;
  abstract size(key: string): Promise<number>;
  abstract remove(key: string): Promise<void>;
}

/**
 * 응답을 보내기 전에 읽지 않은 본문을 버린다 — 연결을 끊으면 클라이언트가 오류 응답을 못 받는다.
 * 다만 maxBytes 를 넘게 더 보내면 그때는 끊는다 (끝없이 보내 연결을 붙잡지 못하게).
 */
export function discardBody(body: Readable, maxBytes: number): void {
  let discarded = 0;
  body.on('data', (chunk: Buffer) => {
    discarded += chunk.length;
    if (discarded > maxBytes) body.destroy();
  });
  body.resume();
}

/** 업로드 도중 서버가 죽으면 남는 임시 파일을 이만큼 지나면 지운다 */
const STALE_PART_MS = 60 * 60 * 1000;

@Injectable()
export class LocalDiskVideoStorage extends VideoStorage implements OnModuleInit {
  private readonly logger = new Logger(LocalDiskVideoStorage.name);
  private readonly root = resolve(process.env.UPLOAD_DIR ?? resolve(process.cwd(), 'data/uploads'));

  private path(key: string): string {
    // 키는 서버가 만든 uuid 뿐이지만, 폴더 밖으로 나가지 않게 한 번 더
    if (!/^[\w-]+$/.test(key)) throw new Error(`잘못된 저장 키: ${key}`);
    return join(this.root, key);
  }

  async onModuleInit(): Promise<void> {
    await mkdir(this.root, { recursive: true });
    const now = Date.now();
    let removed = 0;
    for (const name of await readdir(this.root)) {
      if (!name.endsWith('.part')) continue;
      const path = join(this.root, name);
      const { mtimeMs } = await stat(path);
      if (now - mtimeMs > STALE_PART_MS) {
        await rm(path, { force: true });
        removed++;
      }
    }
    if (removed) this.logger.log(`끝나지 않은 업로드 임시 파일 ${removed}개를 지웠어요`);
  }

  async save(key: string, body: Readable, maxBytes: number): Promise<StagedUpload> {
    await mkdir(this.root, { recursive: true });
    const final = this.path(key);
    // 같은 키로 동시에 올려도 서로의 파일을 건드리지 않게 업로드마다 임시 파일
    const temp = `${final}.${randomUUID()}.part`;
    const out = createWriteStream(temp);

    let size = 0;
    try {
      await new Promise<void>((done, fail) => {
        const onData = (chunk: Buffer) => {
          size += chunk.length;
          if (size > maxBytes) {
            // 끊지 않고 나머지는 읽어 버린다: 클라이언트가 413 응답을 받을 수 있게 (상한까지만)
            body.off('data', onData);
            discardBody(body, maxBytes);
            fail(new PayloadTooLargeException('영상 파일이 너무 커요'));
            return;
          }
          if (!out.write(chunk)) {
            body.pause();
            out.once('drain', () => body.resume());
          }
        };
        body.on('data', onData);
        body.once('end', () => out.end(() => done()));
        body.once('error', fail);
        out.once('error', fail);
      });
    } catch (error) {
      out.destroy();
      await rm(temp, { force: true });
      throw error;
    }

    return {
      size,
      commit: () => rename(temp, final),
      discard: () => rm(temp, { force: true }),
    };
  }

  async size(key: string): Promise<number> {
    try {
      return (await stat(this.path(key))).size;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') throw new NotFoundException('영상 파일이 없어요');
      throw error;
    }
  }

  async open(key: string, range?: ByteRange) {
    const size = await this.size(key);
    return { stream: createReadStream(this.path(key), range), size };
  }

  async remove(key: string): Promise<void> {
    await rm(this.path(key), { force: true });
  }
}
