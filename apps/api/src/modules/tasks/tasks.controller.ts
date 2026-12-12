import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { TaskPriority } from '@collabflow/shared';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import {
  CreateLabelDto,
  CreateSubtaskDto,
  CreateTaskDto,
  MoveTaskDto,
  UpdateSubtaskDto,
  UpdateTaskDto,
} from './dto/tasks.dto';
import { TasksService } from './tasks.service';

@ApiTags('Tasks')
@ApiBearerAuth()
@Controller()
export class TasksController {
  constructor(private readonly tasksService: TasksService) {}

  @Post('tasks')
  create(@CurrentUser('id') userId: string, @Body() dto: CreateTaskDto) {
    return this.tasksService.create(userId, dto);
  }

  @Get('tasks')
  findAll(
    @CurrentUser('id') userId: string,
    @Query('projectId') projectId?: string,
    @Query('workspaceId') workspaceId?: string,
    @Query('assignedToMe') assignedToMe?: string,
    @Query('status') status?: string,
    @Query('priority') priority?: TaskPriority,
    @Query('search') search?: string,
  ) {
    return this.tasksService.findAll(userId, {
      projectId,
      workspaceId,
      assignedToMe: assignedToMe === 'true',
      status,
      priority,
      search,
    });
  }

  @Get('tasks/:id')
  findOne(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.tasksService.findOne(userId, id);
  }

  @Patch('tasks/:id')
  update(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Body() dto: UpdateTaskDto,
  ) {
    return this.tasksService.update(userId, id, dto);
  }

  @Patch('tasks/:id/move')
  move(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Body() dto: MoveTaskDto,
  ) {
    return this.tasksService.move(userId, id, dto);
  }

  @Delete('tasks/:id')
  remove(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.tasksService.remove(userId, id);
  }

  @Post('tasks/:id/subtasks')
  addSubtask(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Body() dto: CreateSubtaskDto,
  ) {
    return this.tasksService.addSubtask(userId, id, dto);
  }

  @Patch('tasks/subtasks/:subtaskId')
  updateSubtask(
    @CurrentUser('id') userId: string,
    @Param('subtaskId') subtaskId: string,
    @Body() dto: UpdateSubtaskDto,
  ) {
    return this.tasksService.updateSubtask(userId, subtaskId, dto);
  }

  @Delete('tasks/subtasks/:subtaskId')
  deleteSubtask(
    @CurrentUser('id') userId: string,
    @Param('subtaskId') subtaskId: string,
  ) {
    return this.tasksService.deleteSubtask(userId, subtaskId);
  }

  @Post('projects/:projectId/labels')
  createLabel(
    @CurrentUser('id') userId: string,
    @Param('projectId') projectId: string,
    @Body() dto: CreateLabelDto,
  ) {
    return this.tasksService.createLabel(userId, projectId, dto);
  }

  @Get('projects/:projectId/labels')
  listLabels(
    @CurrentUser('id') userId: string,
    @Param('projectId') projectId: string,
  ) {
    return this.tasksService.listLabels(userId, projectId);
  }
}
