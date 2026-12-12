import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  NotificationType,
  Permission,
  TaskPriority,
  WS_EVENTS,
} from '@collabflow/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { PermissionsService } from '../permissions/permissions.service';
import { CollabGateway } from '../websocket/collab.gateway';
import { USER_PUBLIC_SELECT } from '../users/users.service';
import {
  CreateLabelDto,
  CreateSubtaskDto,
  CreateTaskDto,
  MoveTaskDto,
  UpdateSubtaskDto,
  UpdateTaskDto,
} from './dto/tasks.dto';

const TASK_INCLUDE = {
  assignees: { include: { user: { select: USER_PUBLIC_SELECT } } },
  labels: { include: { label: true } },
  creator: { select: USER_PUBLIC_SELECT },
  column: true,
  project: { select: { id: true, name: true, key: true, workspaceId: true } },
  _count: {
    select: {
      comments: { where: { deletedAt: null } },
      attachments: true,
      subtasks: true,
    },
  },
} as const;

@Injectable()
export class TasksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly permissions: PermissionsService,
    private readonly gateway?: CollabGateway,
  ) {}

  async create(userId: string, dto: CreateTaskDto) {
    const { project, workspace } = await this.permissions.assertProjectAccess(
      userId,
      dto.projectId,
      [Permission.TASK_CREATE],
    );

    const column = await this.prisma.boardColumn.findFirst({
      where: { id: dto.columnId, boardId: dto.boardId },
    });
    if (!column) {
      throw new BadRequestException('Invalid board or column for this project');
    }

    return this.prisma.$transaction(async (tx) => {
      const updatedProject = await tx.project.update({
        where: { id: project.id },
        data: { taskCounter: { increment: 1 } },
      });
      const taskKey = `${project.key}-${updatedProject.taskCounter}`;

      const maxPos = await tx.task.aggregate({
        where: { columnId: dto.columnId, deletedAt: null },
        _max: { position: true },
      });

      const task = await tx.task.create({
        data: {
          projectId: dto.projectId,
          boardId: dto.boardId,
          columnId: dto.columnId,
          creatorId: userId,
          taskKey,
          title: dto.title.trim(),
          description: dto.description,
          status: column.slug,
          priority: dto.priority ?? TaskPriority.MEDIUM,
          position: (maxPos._max.position ?? -1) + 1,
          startDate: dto.startDate ? new Date(dto.startDate) : null,
          dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
          completedAt: column.slug === 'DONE' ? new Date() : null,
          ...(dto.assigneeIds?.length
            ? {
                assignees: {
                  create: dto.assigneeIds.map((uid) => ({ userId: uid })),
                },
              }
            : {}),
          ...(dto.labelIds?.length
            ? {
                labels: {
                  create: dto.labelIds.map((lid) => ({ labelId: lid })),
                },
              }
            : {}),
          subscriptions: {
            create: { userId },
          },
        },
        include: TASK_INCLUDE,
      });

      await tx.activityLog.create({
        data: {
          organizationId: workspace.organizationId,
          workspaceId: workspace.id,
          projectId: project.id,
          taskId: task.id,
          actorId: userId,
          action: 'TASK_CREATED',
          resourceType: 'TASK',
          resourceId: task.id,
          newValue: { taskKey, title: task.title, status: task.status },
        },
      });

      if (dto.assigneeIds?.length) {
        const recipients = dto.assigneeIds.filter((id) => id !== userId);
        if (recipients.length > 0) {
          await tx.notification.createMany({
            data: recipients.map((recipientId) => ({
              userId: recipientId,
              actorId: userId,
              type: NotificationType.TASK_ASSIGNED,
              title: 'Task assigned',
              message: `You were assigned to ${task.taskKey}: ${task.title}`,
              entityType: 'TASK',
              entityId: task.id,
              actionUrl: `/projects/${project.id}/board?task=${task.id}`,
            })),
          });
          recipients.forEach((recipientId) => {
            this.gateway?.emitToUser(recipientId, WS_EVENTS.NOTIFICATION_NEW, {
              title: 'Task assigned',
              message: `You were assigned to ${task.taskKey}: ${task.title}`,
            });
          });
        }
      }

      this.gateway?.emitToProject(dto.projectId, WS_EVENTS.TASK_CREATED, task);
      return task;
    });
  }

  async findAll(
    userId: string,
    filters: {
      projectId?: string;
      workspaceId?: string;
      assignedToMe?: boolean;
      status?: string;
      priority?: TaskPriority;
      search?: string;
    },
  ) {
    if (filters.projectId) {
      await this.permissions.assertProjectAccess(userId, filters.projectId);
    } else if (filters.workspaceId) {
      await this.permissions.assertWorkspaceAccess(userId, filters.workspaceId);
    }

    return this.prisma.task.findMany({
      where: {
        deletedAt: null,
        ...(filters.projectId ? { projectId: filters.projectId } : {}),
        ...(filters.workspaceId
          ? { project: { workspaceId: filters.workspaceId, deletedAt: null } }
          : {
              project: {
                deletedAt: null,
                workspace: {
                  deletedAt: null,
                  organization: {
                    deletedAt: null,
                    members: { some: { userId } },
                  },
                },
              },
            }),
        ...(filters.assignedToMe
          ? { assignees: { some: { userId } } }
          : {}),
        ...(filters.status ? { status: filters.status } : {}),
        ...(filters.priority ? { priority: filters.priority } : {}),
        ...(filters.search
          ? {
              OR: [
                { title: { contains: filters.search, mode: 'insensitive' } },
                { taskKey: { contains: filters.search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: TASK_INCLUDE,
      orderBy: [{ updatedAt: 'desc' }],
      take: 100,
    });
  }

  async findOne(userId: string, taskId: string) {
    const task = await this.prisma.task.findFirst({
      where: { id: taskId, deletedAt: null },
    });
    if (!task) throw new NotFoundException('Task not found');

    await this.permissions.assertProjectAccess(userId, task.projectId);

    return this.prisma.task.findUnique({
      where: { id: taskId },
      include: {
        ...TASK_INCLUDE,
        subtasks: { orderBy: { position: 'asc' } },
        dependencies: {
          include: {
            dependsOnTask: {
              select: { id: true, taskKey: true, title: true, status: true },
            },
          },
        },
        dependents: {
          include: {
            task: {
              select: { id: true, taskKey: true, title: true, status: true },
            },
          },
        },
        attachments: {
          include: { uploader: { select: USER_PUBLIC_SELECT } },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
  }

  async update(userId: string, taskId: string, dto: UpdateTaskDto) {
    const existing = await this.prisma.task.findFirst({
      where: { id: taskId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('Task not found');

    const { workspace } = await this.permissions.assertProjectAccess(
      userId,
      existing.projectId,
      [Permission.TASK_UPDATE],
    );

    if (dto.version !== undefined && dto.version !== existing.version) {
      throw new ConflictException(
        'This task was updated by another user. Please refresh and try again.',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      if (dto.assigneeIds !== undefined) {
        await tx.taskAssignee.deleteMany({ where: { taskId } });
        if (dto.assigneeIds.length > 0) {
          await tx.taskAssignee.createMany({
            data: dto.assigneeIds.map((uid) => ({ taskId, userId: uid })),
          });
        }
      }

      if (dto.labelIds !== undefined) {
        await tx.taskLabel.deleteMany({ where: { taskId } });
        if (dto.labelIds.length > 0) {
          await tx.taskLabel.createMany({
            data: dto.labelIds.map((lid) => ({ taskId, labelId: lid })),
          });
        }
      }

      const updated = await tx.task.update({
        where: { id: taskId },
        data: {
          ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
          ...(dto.description !== undefined ? { description: dto.description } : {}),
          ...(dto.priority !== undefined ? { priority: dto.priority } : {}),
          ...(dto.startDate !== undefined
            ? { startDate: dto.startDate ? new Date(dto.startDate) : null }
            : {}),
          ...(dto.dueDate !== undefined
            ? { dueDate: dto.dueDate ? new Date(dto.dueDate) : null }
            : {}),
          version: { increment: 1 },
        },
        include: TASK_INCLUDE,
      });

      await tx.activityLog.create({
        data: {
          organizationId: workspace.organizationId,
          workspaceId: workspace.id,
          projectId: existing.projectId,
          taskId,
          actorId: userId,
          action: 'TASK_UPDATED',
          resourceType: 'TASK',
          resourceId: taskId,
          previousValue: { title: existing.title, priority: existing.priority },
          newValue: { title: updated.title, priority: updated.priority },
        },
      });

      this.gateway?.emitToProject(existing.projectId, WS_EVENTS.TASK_UPDATED, updated);
      return updated;
    });
  }

  async move(userId: string, taskId: string, dto: MoveTaskDto) {
    const existing = await this.prisma.task.findFirst({
      where: { id: taskId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('Task not found');

    const { workspace } = await this.permissions.assertProjectAccess(
      userId,
      existing.projectId,
      [Permission.TASK_UPDATE],
    );

    if (dto.version !== existing.version) {
      throw new ConflictException(
        'Task has been modified by someone else. Board state will be reconciled.',
      );
    }

    const targetColumn = await this.prisma.boardColumn.findFirst({
      where: { id: dto.targetColumnId, boardId: existing.boardId },
    });
    if (!targetColumn) {
      throw new BadRequestException('Target column does not belong to this board');
    }

    return this.prisma.$transaction(async (tx) => {
      // Shift tasks in target column to make room at dto.position
      await tx.task.updateMany({
        where: {
          columnId: dto.targetColumnId,
          deletedAt: null,
          id: { not: taskId },
          position: { gte: dto.position },
        },
        data: { position: { increment: 1 } },
      });

      const updated = await tx.task.update({
        where: { id: taskId },
        data: {
          columnId: dto.targetColumnId,
          status: targetColumn.slug,
          position: dto.position,
          completedAt: targetColumn.slug === 'DONE' ? new Date() : null,
          version: { increment: 1 },
        },
        include: TASK_INCLUDE,
      });

      if (existing.columnId !== dto.targetColumnId) {
        await tx.activityLog.create({
          data: {
            organizationId: workspace.organizationId,
            workspaceId: workspace.id,
            projectId: existing.projectId,
            taskId,
            actorId: userId,
            action: 'TASK_STATUS_CHANGED',
            resourceType: 'TASK',
            resourceId: taskId,
            previousValue: { status: existing.status },
            newValue: { status: targetColumn.slug },
          },
        });
      }

      this.gateway?.emitToProject(existing.projectId, WS_EVENTS.TASK_MOVED, updated);
      return updated;
    });
  }

  async remove(userId: string, taskId: string) {
    const existing = await this.prisma.task.findFirst({
      where: { id: taskId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('Task not found');

    await this.permissions.assertProjectAccess(userId, existing.projectId, [
      Permission.TASK_DELETE,
    ]);

    await this.prisma.task.update({
      where: { id: taskId },
      data: { deletedAt: new Date() },
    });

    this.gateway?.emitToProject(existing.projectId, WS_EVENTS.TASK_DELETED, {
      id: taskId,
      projectId: existing.projectId,
    });

    return { message: 'Task deleted', id: taskId, projectId: existing.projectId };
  }

  async addSubtask(userId: string, taskId: string, dto: CreateSubtaskDto) {
    const task = await this.prisma.task.findFirst({ where: { id: taskId, deletedAt: null } });
    if (!task) throw new NotFoundException('Task not found');
    await this.permissions.assertProjectAccess(userId, task.projectId, [Permission.TASK_UPDATE]);

    const count = await this.prisma.subtask.count({ where: { taskId } });
    return this.prisma.subtask.create({
      data: { taskId, title: dto.title.trim(), position: count },
    });
  }

  async updateSubtask(userId: string, subtaskId: string, dto: UpdateSubtaskDto) {
    const subtask = await this.prisma.subtask.findUnique({
      where: { id: subtaskId },
      include: { task: true },
    });
    if (!subtask) throw new NotFoundException('Subtask not found');
    await this.permissions.assertProjectAccess(userId, subtask.task.projectId, [
      Permission.TASK_UPDATE,
    ]);

    return this.prisma.subtask.update({
      where: { id: subtaskId },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.isCompleted !== undefined ? { isCompleted: dto.isCompleted } : {}),
      },
    });
  }

  async deleteSubtask(userId: string, subtaskId: string) {
    const subtask = await this.prisma.subtask.findUnique({
      where: { id: subtaskId },
      include: { task: true },
    });
    if (!subtask) throw new NotFoundException('Subtask not found');
    await this.permissions.assertProjectAccess(userId, subtask.task.projectId, [
      Permission.TASK_UPDATE,
    ]);

    await this.prisma.subtask.delete({ where: { id: subtaskId } });
    return { message: 'Subtask deleted' };
  }

  async createLabel(userId: string, projectId: string, dto: CreateLabelDto) {
    await this.permissions.assertProjectAccess(userId, projectId, [Permission.TASK_UPDATE]);
    return this.prisma.label.create({
      data: {
        projectId,
        name: dto.name.trim(),
        color: dto.color ?? '#6366f1',
      },
    });
  }

  async listLabels(userId: string, projectId: string) {
    await this.permissions.assertProjectAccess(userId, projectId);
    return this.prisma.label.findMany({ where: { projectId }, orderBy: { name: 'asc' } });
  }
}
