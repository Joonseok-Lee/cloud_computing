import { Global, Module } from '@nestjs/common';
import { LocalDiskVideoStorage, VideoStorage } from './video-storage.js';

@Global()
@Module({
  providers: [{ provide: VideoStorage, useClass: LocalDiskVideoStorage }],
  exports: [VideoStorage],
})
export class VideosModule {}
