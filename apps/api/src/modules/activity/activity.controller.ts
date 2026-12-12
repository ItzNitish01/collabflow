import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ActivityService } from './activity.service';

@ApiTags('Activity')
@ApiBearerAuth()
@Controller()
export class ActivityController {
  constructor(private readonly activityService: ActivityService) {}

  @Get('activity')
  feed(
    @CurrentUser('id') userId: string,
    @Query('organizationId') organizationId?: string,
    @Query('workspaceId') workspaceId?: string,
    @Query('projectId') projectId?: string,
    @Query('taskId') taskId?: string,
  ) {
    return this.activityService.getActivityFeed(userId, {
      organizationId,
      workspaceId,
      projectId,
      taskId,
    });
  }

  @Get('organizations/:organizationId/audit-logs')
  auditLogs(
    @CurrentUser('id') userId: string,
    @Param('organizationId') organizationId: string,
  ) {
    return this.activityService.getAuditLogs(userId, organizationId);
  }
}
