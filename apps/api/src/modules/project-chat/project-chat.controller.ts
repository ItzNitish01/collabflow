import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import {
  ProjectChatService,
  SendProjectMessageDto,
} from './project-chat.service';

@ApiTags('Project Chat')
@ApiBearerAuth()
@Controller('projects/:projectId/chat')
export class ProjectChatController {
  constructor(private readonly chatService: ProjectChatService) {}

  @Get()
  list(
    @CurrentUser('id') userId: string,
    @Param('projectId') projectId: string,
  ) {
    return this.chatService.listMessages(userId, projectId);
  }

  @Post()
  send(
    @CurrentUser('id') userId: string,
    @Param('projectId') projectId: string,
    @Body() dto: SendProjectMessageDto,
  ) {
    return this.chatService.sendMessage(userId, projectId, dto);
  }

  @Delete(':messageId')
  remove(
    @CurrentUser('id') userId: string,
    @Param('projectId') projectId: string,
    @Param('messageId') messageId: string,
  ) {
    return this.chatService.deleteMessage(userId, projectId, messageId);
  }
}
