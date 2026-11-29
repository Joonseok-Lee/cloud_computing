import type { Request, Response } from 'express';
import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Req,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Clock } from '../common/clock.js';
import { uuidParam } from '../common/params.js';
import { type RecordVideo, type WriteDiary, recordVideoSchema, writeDiarySchema } from '../diaries/diary-rules.js';
import type { AuthUser } from '../users/user.js';
import { parseRange } from '../videos/range.js';
import { DiariesService } from './diaries.service.js';
import { diaryResource, videoResource } from './representations.js';

@Controller('diaries')
export class DiariesController {
  constructor(
    private readonly diaries: DiariesService,
    private readonly clock: Clock,
  ) {}

  @Get(':id')
  async get(@CurrentUser() user: AuthUser, @Param('id', { schema: uuidParam }) id: string) {
    return diaryResource(await this.diaries.get(user.id, id), this.clock.today());
  }

  @Patch(':id')
  async edit(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: uuidParam }) id: string,
    @Body({ schema: writeDiarySchema }) body: WriteDiary,
  ) {
    return diaryResource(await this.diaries.edit(user.id, id, body.body), this.clock.today());
  }

  @Post(':id/video')
  async record(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: uuidParam }) id: string,
    @Body({ schema: recordVideoSchema }) body: RecordVideo,
  ) {
    return videoResource(await this.diaries.record(user.id, id, body));
  }
}

@Controller('videos')
export class VideosController {
  constructor(private readonly diaries: DiariesService) {}

  @Get(':id')
  async get(@CurrentUser() user: AuthUser, @Param('id', { schema: uuidParam }) id: string) {
    return videoResource(await this.diaries.video(user.id, id));
  }

  /** 본문이 곧 파일이다 (multipart 아님). Content-Type 은 record 때 밝힌 것과 같아야 한다 */
  @Put(':id/content')
  async upload(@CurrentUser() user: AuthUser, @Param('id', { schema: uuidParam }) id: string, @Req() req: Request) {
    const headers = { contentType: req.headers['content-type'], contentLength: req.headers['content-length'] };
    return videoResource(await this.diaries.upload(user.id, id, headers, req));
  }

  /** Range 를 받는다: 없으면 200 전체, 있으면 206 그 범위, 파일 밖이면 416 */
  @Get(':id/content')
  async content(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: uuidParam }) id: string,
    @Headers('range') rangeHeader: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { video, size } = await this.diaries.content(user.id, id);
    res.setHeader('Accept-Ranges', 'bytes');
    const range = parseRange(rangeHeader, size);
    if (range === 'unsatisfiable') {
      res.status(416).setHeader('Content-Range', `bytes */${size}`);
      return;
    }
    const { stream } = await this.diaries.openContent(video.storageKey, range ?? undefined);
    if (range) {
      res.status(206).setHeader('Content-Range', `bytes ${range.start}-${range.end}/${size}`);
    }
    const length = range ? range.end - range.start + 1 : size;
    return new StreamableFile(stream, { type: video.contentType, length });
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@CurrentUser() user: AuthUser, @Param('id', { schema: uuidParam }) id: string) {
    await this.diaries.removeVideo(user.id, id);
  }
}
