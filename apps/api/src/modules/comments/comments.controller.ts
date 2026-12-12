import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import {
  CommentsService,
  CreateCommentDto,
  UpdateCommentDto,
} from './comments.service';

@ApiTags('Comments')
@ApiBearerAuth()
@Controller()
export class CommentsController {
  constructor(private readonly commentsService: CommentsService) {}

  @Post('tasks/:taskId/comments')
  create(
    @CurrentUser('id') userId: string,
    @Param('taskId') taskId: string,
    @Body() dto: CreateCommentDto,
  ) {
    return this.commentsService.create(userId, taskId, dto);
  }

  @Get('tasks/:taskId/comments')
  list(@CurrentUser('id') userId: string, @Param('taskId') taskId: string) {
    return this.commentsService.list(userId, taskId);
  }

  @Patch('comments/:id')
  update(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Body() dto: UpdateCommentDto,
  ) {
    return this.commentsService.update(userId, id, dto);
  }

  @Delete('comments/:id')
  remove(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.commentsService.remove(userId, id);
  }
}
