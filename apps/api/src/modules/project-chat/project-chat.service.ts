import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Permission, WS_EVENTS } from '@collabflow/shared';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { PrismaService } from '../../prisma/prisma.service';
import { PermissionsService } from '../permissions/permissions.service';
import { CollabGateway } from '../websocket/collab.gateway';
import { USER_PUBLIC_SELECT } from '../users/users.service';

export class SendProjectMessageDto {
  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  content!: string;
}

@Injectable()
export class ProjectChatService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly permissions: PermissionsService,
    private readonly gateway: CollabGateway,
  ) {}

  async listMessages(userId: string, projectId: string) {
    await this.permissions.assertProjectAccess(userId, projectId);

    return this.prisma.projectMessage.findMany({
      where: { projectId, deletedAt: null },
      include: { sender: { select: USER_PUBLIC_SELECT } },
      orderBy: { createdAt: 'asc' },
      take: 100,
    });
  }

  async sendMessage(userId: string, projectId: string, dto: SendProjectMessageDto) {
    await this.permissions.assertProjectAccess(userId, projectId, [
      Permission.COMMENT_CREATE,
    ]);

    const message = await this.prisma.projectMessage.create({
      data: {
        projectId,
        senderId: userId,
        content: dto.content.trim(),
      },
      include: { sender: { select: USER_PUBLIC_SELECT } },
    });

    this.gateway.emitToProject(projectId, WS_EVENTS.CHAT_MESSAGE, message);
    return message;
  }

  async deleteMessage(userId: string, projectId: string, messageId: string) {
    const message = await this.prisma.projectMessage.findFirst({
      where: { id: messageId, projectId, deletedAt: null },
    });
    if (!message) throw new NotFoundException('Message not found');

    if (message.senderId !== userId) {
      try {
        await this.permissions.assertProjectAccess(userId, projectId, [
          Permission.PROJECT_MANAGE,
        ]);
      } catch {
        throw new ForbiddenException('You can only delete your own messages');
      }
    }

    await this.prisma.projectMessage.update({
      where: { id: messageId },
      data: { deletedAt: new Date() },
    });

    this.gateway.emitToProject(projectId, WS_EVENTS.CHAT_MESSAGE_DELETED, {
      id: messageId,
      projectId,
    });

    return { message: 'Message deleted', id: messageId };
  }
}
