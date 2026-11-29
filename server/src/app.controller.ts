import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service.js';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  /** 배포 후 CD 와 VM 이 살아 있는지 확인하는 곳 */
  @Get('health')
  health(): { status: 'ok' } {
    return { status: 'ok' };
  }
}
