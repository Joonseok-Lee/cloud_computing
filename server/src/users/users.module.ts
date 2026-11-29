import { Module } from '@nestjs/common';
import { AccountService } from './account.service.js';
import { UsersRepository } from './users.repository.js';

@Module({
  providers: [UsersRepository, AccountService],
  exports: [UsersRepository, AccountService],
})
export class UsersModule {}
