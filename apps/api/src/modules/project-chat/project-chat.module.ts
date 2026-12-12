import { Module } from '@nestjs/common';
import { ProjectChatController } from './project-chat.controller';
import { ProjectChatService } from './project-chat.service';

@Module({
  controllers: [ProjectChatController],
  providers: [ProjectChatService],
  exports: [ProjectChatService],
})
export class ProjectChatModule {}
