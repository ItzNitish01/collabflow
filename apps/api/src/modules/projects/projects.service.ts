import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import {
  OrganizationRole,
  Permission,
  SubscriptionPlan,
} from '@collabflow/shared';
import { DEFAULT_BOARD_COLUMNS, PLAN_LIMITS } from '@collabflow/config';
import { PrismaService } from '../../prisma/prisma.service';
import { PermissionsService } from '../permissions/permissions.service';
import { USER_PUBLIC_SELECT } from '../users/users.service';
import { CreateProjectDto, UpdateProjectDto } from './dto/projects.dto';

@Injectable()
export class ProjectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly permissions: PermissionsService,
  ) {}

  async create(userId: string, dto: CreateProjectDto) {
    const { workspace } = await this.permissions.assertWorkspaceAccess(
      userId,
      dto.workspaceId,
      [Permission.PROJECT_CREATE],
    );

    const sub = await this.prisma.subscription.findUnique({
      where: { organizationId: workspace.organizationId },
    });
    const plan = (sub?.plan ?? SubscriptionPlan.FREE) as SubscriptionPlan;
    const projCount = await this.prisma.project.count({
      where: {
        workspace: { organizationId: workspace.organizationId },
        deletedAt: null,
      },
    });
    if (projCount >= PLAN_LIMITS[plan].maxProjects) {
      throw new BadRequestException(
        `Project limit reached for ${plan} plan (${PLAN_LIMITS[plan].maxProjects}).`,
      );
    }

    const existing = await this.prisma.project.findUnique({
      where: {
        workspaceId_key: { workspaceId: dto.workspaceId, key: dto.key.toUpperCase() },
      },
    });
    if (existing) {
      throw new ConflictException(`Project key ${dto.key} already exists in this workspace`);
    }

    return this.prisma.$transaction(async (tx) => {
      const project = await tx.project.create({
        data: {
          workspaceId: dto.workspaceId,
          ownerId: userId,
          name: dto.name.trim(),
          key: dto.key.toUpperCase().trim(),
          description: dto.description,
          status: dto.status,
          priority: dto.priority,
          startDate: dto.startDate ? new Date(dto.startDate) : null,
          dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
          icon: dto.icon ?? 'folder-kanban',
          members: {
            create: { userId, role: 'OWNER' },
          },
          boards: {
            create: {
              name: 'Main Board',
              isDefault: true,
              columns: {
                create: DEFAULT_BOARD_COLUMNS.map((c) => ({
                  name: c.name,
                  slug: c.slug,
                  position: c.position,
                  color: c.color,
                })),
              },
            },
          },
        },
        include: {
          boards: { include: { columns: { orderBy: { position: 'asc' } } } },
          owner: { select: USER_PUBLIC_SELECT },
        },
      });

      await tx.activityLog.create({
        data: {
          organizationId: workspace.organizationId,
          workspaceId: workspace.id,
          projectId: project.id,
          actorId: userId,
          action: 'PROJECT_CREATED',
          resourceType: 'PROJECT',
          resourceId: project.id,
          newValue: { name: project.name, key: project.key },
        },
      });

      return project;
    });
  }

  async findAll(userId: string, workspaceId?: string) {
    if (workspaceId) {
      const { role } = await this.permissions.assertWorkspaceAccess(userId, workspaceId);
      const isGuest = role === OrganizationRole.GUEST;

      const projects = await this.prisma.project.findMany({
        where: {
          workspaceId,
          deletedAt: null,
          ...(isGuest ? { members: { some: { userId } } } : {}),
        },
        include: {
          owner: { select: USER_PUBLIC_SELECT },
          boards: { select: { id: true, name: true, isDefault: true } },
          _count: { select: { tasks: { where: { deletedAt: null } }, members: true } },
        },
        orderBy: { createdAt: 'desc' },
      });

      return this.attachCompletionStats(projects);
    }

    const projects = await this.prisma.project.findMany({
      where: {
        deletedAt: null,
        workspace: {
          deletedAt: null,
          organization: {
            deletedAt: null,
            members: { some: { userId } },
          },
        },
      },
      include: {
        workspace: { select: { id: true, name: true, organizationId: true } },
        owner: { select: USER_PUBLIC_SELECT },
        boards: { select: { id: true, name: true, isDefault: true } },
        _count: { select: { tasks: { where: { deletedAt: null } }, members: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return this.attachCompletionStats(projects);
  }

  private async attachCompletionStats<T extends { id: string }>(projects: T[]) {
    if (projects.length === 0) return [];
    const doneCounts = await this.prisma.task.groupBy({
      by: ['projectId'],
      where: {
        projectId: { in: projects.map((p) => p.id) },
        deletedAt: null,
        status: 'DONE',
      },
      _count: { id: true },
    });
    const doneMap = Object.fromEntries(doneCounts.map((d) => [d.projectId, d._count.id]));

    return projects.map((p) => {
      const total = (p as unknown as { _count?: { tasks: number } })._count?.tasks ?? 0;
      const done = doneMap[p.id] ?? 0;
      return {
        ...p,
        stats: {
          totalTasks: total,
          completedTasks: done,
          completionPercentage: total > 0 ? Math.round((done / total) * 100) : 0,
        },
      };
    });
  }

  async findOne(userId: string, projectId: string) {
    await this.permissions.assertProjectAccess(userId, projectId);

    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      include: {
        workspace: { select: { id: true, name: true, organizationId: true } },
        owner: { select: USER_PUBLIC_SELECT },
        members: { include: { user: { select: USER_PUBLIC_SELECT } } },
        boards: {
          include: {
            columns: { orderBy: { position: 'asc' } },
          },
        },
        labels: true,
        _count: { select: { tasks: { where: { deletedAt: null } } } },
      },
    });

    const [enriched] = await this.attachCompletionStats(project ? [project] : []);
    return enriched;
  }

  async update(userId: string, projectId: string, dto: UpdateProjectDto) {
    await this.permissions.assertProjectAccess(userId, projectId, [
      Permission.PROJECT_MANAGE,
    ]);

    return this.prisma.project.update({
      where: { id: projectId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.priority !== undefined ? { priority: dto.priority } : {}),
        ...(dto.startDate !== undefined
          ? { startDate: dto.startDate ? new Date(dto.startDate) : null }
          : {}),
        ...(dto.dueDate !== undefined
          ? { dueDate: dto.dueDate ? new Date(dto.dueDate) : null }
          : {}),
        ...(dto.icon !== undefined ? { icon: dto.icon } : {}),
      },
    });
  }

  async remove(userId: string, projectId: string) {
    await this.permissions.assertProjectAccess(userId, projectId, [
      Permission.PROJECT_MANAGE,
    ]);

    await this.prisma.project.update({
      where: { id: projectId },
      data: { deletedAt: new Date() },
    });

    return { message: 'Project deleted successfully' };
  }

  async addMember(actorId: string, projectId: string, targetUserId: string) {
    await this.permissions.assertProjectAccess(actorId, projectId, [
      Permission.PROJECT_MANAGE,
    ]);

    return this.prisma.projectMember.upsert({
      where: { projectId_userId: { projectId, userId: targetUserId } },
      update: {},
      create: { projectId, userId: targetUserId },
      include: { user: { select: USER_PUBLIC_SELECT } },
    });
  }

  async removeMember(actorId: string, projectId: string, targetUserId: string) {
    await this.permissions.assertProjectAccess(actorId, projectId, [
      Permission.PROJECT_MANAGE,
    ]);

    await this.prisma.projectMember.deleteMany({
      where: { projectId, userId: targetUserId },
    });

    return { message: 'Project member removed' };
  }
}
