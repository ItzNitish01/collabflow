import { Injectable } from '@nestjs/common';
import { Permission } from '@collabflow/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { PermissionsService } from '../permissions/permissions.service';
import { USER_PUBLIC_SELECT } from '../users/users.service';

@Injectable()
export class ActivityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly permissions: PermissionsService,
  ) {}

  async getActivityFeed(
    userId: string,
    filters: {
      organizationId?: string;
      workspaceId?: string;
      projectId?: string;
      taskId?: string;
    },
  ) {
    if (filters.projectId) {
      await this.permissions.assertProjectAccess(userId, filters.projectId);
    } else if (filters.workspaceId) {
      await this.permissions.assertWorkspaceAccess(userId, filters.workspaceId);
    } else if (filters.organizationId) {
      await this.permissions.assertOrgMember(userId, filters.organizationId);
    }

    return this.prisma.activityLog.findMany({
      where: {
        ...(filters.organizationId ? { organizationId: filters.organizationId } : {}),
        ...(filters.workspaceId ? { workspaceId: filters.workspaceId } : {}),
        ...(filters.projectId ? { projectId: filters.projectId } : {}),
        ...(filters.taskId ? { taskId: filters.taskId } : {}),
        ...(!filters.organizationId && !filters.workspaceId && !filters.projectId
          ? {
              organization: {
                members: { some: { userId } },
              },
            }
          : {}),
      },
      include: {
        actor: { select: USER_PUBLIC_SELECT },
        project: { select: { id: true, name: true, key: true } },
        task: { select: { id: true, taskKey: true, title: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 60,
    });
  }

  async getAuditLogs(userId: string, organizationId: string) {
    await this.permissions.assertOrgMember(userId, organizationId, [
      Permission.ORG_MEMBERS_MANAGE,
    ]);

    return this.prisma.auditLog.findMany({
      where: { organizationId },
      include: { actor: { select: USER_PUBLIC_SELECT } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }
}
