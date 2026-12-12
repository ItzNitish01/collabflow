import { Global, Module } from '@nestjs/common';
import { EmailService } from './services/email.service';
import { StorageService } from './services/storage.service';
import { RedisService } from './services/redis.service';

@Global()
@Module({
  providers: [EmailService, StorageService, RedisService],
  exports: [EmailService, StorageService, RedisService],
})
export class CommonModule {}
