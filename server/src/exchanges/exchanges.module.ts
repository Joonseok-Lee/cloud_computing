import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { DiariesController, VideosController } from './diaries.controller.js';
import { DiariesService } from './diaries.service.js';
import {
  CalendarController,
  ExchangesController,
} from './exchanges.controller.js';
import { ExchangesService } from './exchanges.service.js';

@Module({
  imports: [NotificationsModule],
  controllers: [
    ExchangesController,
    CalendarController,
    DiariesController,
    VideosController,
  ],
  providers: [ExchangesService, DiariesService],
  exports: [ExchangesService, DiariesService],
})
export class ExchangesModule {}
