import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { NotificationType, Permission, WS_EVENTS } from '@collabflow/shared';
import { IsArray, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { PrismaService } from '../../prisma/prisma.service';
import { PermissionsService } from '../permissions/permissions.service';
import { CollabGateway } from '../websocket/collab.gateway';
import { USER_PUBLIC_SELECT } from '../users/users.service';

export class CreateCommentDto {
  @IsString()
  @MinLength(1)
  @MaxLength(5000)
  content!: string;

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  mentions?: string[];
}

export class UpdateCommentDto {
  @IsString()
  @MinLength(1)
  @MaxLength(5000)
  content!: string;
}

@Injectable()
export class CommentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly permissions: PermissionsService,
    private readonly gateway?: CollabGateway,
  ) {}

  async create(userId: string, taskId: string, dto: CreateCommentDto) {
    const task = await this.prisma.task.findFirst({
      where: { id: taskId, deletedAt: null },
    });
    if (!task) throw new NotFoundException('Task not found');

    const { workspace } = await this.permissions.assertProjectAccess(
      userId,
      task.projectId,
      [Permission.COMMENT_CREATE],
    );

    const mentions = dto.mentions ?? [];

    return this.prisma.$transaction(async (tx) => {
      const comment = await tx.comment.create({
        data: {
          taskId,
          authorId: userId,
          content: dto.content.trim(),
          mentions,
        },
        include: {
          author: { select: USER_PUBLIC_SELECT },
        },
      });

      await tx.activityLog.create({
        data: {
          organizationId: workspace.organizationId,
          workspaceId: workspace.id,
          projectId: task.projectId,
          taskId,
          actorId: userId,
          action: 'COMMENT_ADDED',
          resourceType: 'COMMENT',
          resourceId: comment.id,
        },
      });

      const mentionedRecipients = mentions.filter((id) => id !== userId);
      if (mentionedRecipients.length > 0) {
        await tx.notification.createMany({
          data: mentionedRecipients.map((recipientId) => ({
            userId: recipientId,
            actorId: userId,
            type: NotificationType.TASK_MENTIONED,
            title: `Mentioned in ${task.taskKey}`,
            message: `You were mentioned in a comment on ${task.taskKey}: ${task.title}`,
            entityType: 'TASK',
            entityId: task.id,
            actionUrl: `/projects/${task.projectId}/board?task=${task.id}`,
          })),
        });
        mentionedRecipients.forEach((recipientId) => {
          this.gateway?.emitToUser(recipientId, WS_EVENTS.NOTIFICATION_NEW, {
            title: `Mentioned in ${task.taskKey}`,
            message: `You were mentioned in a comment on ${task.taskKey}`,
          });
        });
      }

      this.gateway?.emitToProject(task.projectId, WS_EVENTS.COMMENT_CREATED, comment);
      return comment;
    });
  }

  async list(userId: string, taskId: string) {
    const task = await this.prisma.task.findFirst({
      where: { id: taskId, deletedAt: null },
    });
    if (!task) throw new NotFoundException('Task not found');

    await this.permissions.assertProjectAccess(userId, task.projectId);

    return this.prisma.comment.findMany({
      where: { taskId, deletedAt: null },
      include: { author: { select: USER_PUBLIC_SELECT } },
      orderBy: { createdAt: 'asc' },
    });
  }

  async update(userId: string, commentId: string, dto: UpdateCommentDto) {
    const comment = await this.prisma.comment.findFirst({
      where: { id: commentId, deletedAt: null },
    });
    if (!comment) throw new NotFoundException('Comment not found');
    if (comment.authorId !== userId) {
      throw new ForbiddenException('You can only edit your own comments');
    }

    return this.prisma.comment.update({
      where: { id: commentId },
      data: { content: dto.content.trim() },
      include: { author: { select: USER_PUBLIC_SELECT } },
    });
  }

  async remove(userId: string, commentId: string) {
    const comment = await this.prisma.comment.findFirst({
      where: { id: commentId, deletedAt: null },
      include: { task: true },
    });
    if (!comment) throw new NotFoundException('Comment not found');

    if (comment.authorId !== userId) {
      await this.permissions.assertProjectAccess(userId, comment.task.projectId, [
        Permission.PROJECT_MANAGE,
      ]);
    }

    await this.prisma.comment.update({
      where: { id: commentId },
      data: { deletedAt: new Date() },
    });

    return { message: 'Comment deleted', id: commentId, taskId: comment.taskId };
  }
}
