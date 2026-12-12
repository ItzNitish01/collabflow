import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AiChatDto, AiService } from './ai.service';

@ApiTags('Personal AI Agent')
@ApiBearerAuth()
@Controller('ai')
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @Get('briefing')
  briefing(
    @CurrentUser('id') userId: string,
    @Query('workspaceId') workspaceId?: string,
  ) {
    return this.aiService.getDailyBriefing(userId, workspaceId);
  }

  @Post('chat')
  chat(@CurrentUser('id') userId: string, @Body() dto: AiChatDto) {
    return this.aiService.chat(userId, dto);
  }

  @Post('tasks/:taskId/breakdown')
  breakdown(
    @CurrentUser('id') userId: string,
    @Param('taskId') taskId: string,
  ) {
    return this.aiService.generateSubtasks(userId, taskId);
  }
}
