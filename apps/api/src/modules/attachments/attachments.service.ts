import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Permission } from '@collabflow/shared';
import {
  ALLOWED_ATTACHMENT_MIME_TYPES,
  MAX_ATTACHMENT_SIZE_BYTES,
} from '@collabflow/config';
import { v4 as uuidv4 } from 'uuid';
import { PrismaService } from '../../prisma/prisma.service';
import { StorageService } from '../../common/services/storage.service';
import { PermissionsService } from '../permissions/permissions.service';
import { USER_PUBLIC_SELECT } from '../users/users.service';

@Injectable()
export class AttachmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly permissions: PermissionsService,
  ) {}

  async upload(userId: string, taskId: string, file: Express.Multer.File) {
    if (!file) throw new BadRequestException('File is required');
    if (file.size > MAX_ATTACHMENT_SIZE_BYTES) {
      throw new BadRequestException('File exceeds maximum size of 15 MB');
    }
    if (!ALLOWED_ATTACHMENT_MIME_TYPES.includes(file.mimetype)) {
      throw new BadRequestException(`Unsupported file type: ${file.mimetype}`);
    }

    const task = await this.prisma.task.findFirst({
      where: { id: taskId, deletedAt: null },
    });
    if (!task) throw new NotFoundException('Task not found');

    const { workspace } = await this.permissions.assertProjectAccess(
      userId,
      task.projectId,
      [Permission.ATTACHMENT_UPLOAD],
    );

    const ext = file.originalname.split('.').pop() || 'bin';
    const fileName = `${uuidv4()}.${ext}`;
    const storageKey = `projects/${task.projectId}/tasks/${taskId}/${fileName}`;

    await this.storage.uploadObject(storageKey, file.buffer, file.mimetype);

    const attachment = await this.prisma.attachment.create({
      data: {
        taskId,
        uploaderId: userId,
        fileName,
        originalName: file.originalname,
        mimeType: file.mimetype,
        sizeBytes: file.size,
        storageKey,
        bucket: this.storage.bucket,
      },
      include: { uploader: { select: USER_PUBLIC_SELECT } },
    });

    await this.prisma.activityLog.create({
      data: {
        organizationId: workspace.organizationId,
        workspaceId: workspace.id,
        projectId: task.projectId,
        taskId,
        actorId: userId,
        action: 'ATTACHMENT_UPLOADED',
        resourceType: 'ATTACHMENT',
        resourceId: attachment.id,
        newValue: { originalName: file.originalname, sizeBytes: file.size },
      },
    });

    return attachment;
  }

  async list(userId: string, taskId: string) {
    const task = await this.prisma.task.findFirst({
      where: { id: taskId, deletedAt: null },
    });
    if (!task) throw new NotFoundException('Task not found');

    await this.permissions.assertProjectAccess(userId, task.projectId);

    return this.prisma.attachment.findMany({
      where: { taskId },
      include: { uploader: { select: USER_PUBLIC_SELECT } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getDownloadUrl(userId: string, attachmentId: string) {
    const attachment = await this.prisma.attachment.findUnique({
      where: { id: attachmentId },
      include: { task: true },
    });
    if (!attachment) throw new NotFoundException('Attachment not found');

    await this.permissions.assertProjectAccess(userId, attachment.task.projectId);

    const url = await this.storage.getSignedDownloadUrl(
      attachment.storageKey,
      attachment.originalName,
    );
    return { url, originalName: attachment.originalName, mimeType: attachment.mimeType };
  }

  async remove(userId: string, attachmentId: string) {
    const attachment = await this.prisma.attachment.findUnique({
      where: { id: attachmentId },
      include: { task: true },
    });
    if (!attachment) throw new NotFoundException('Attachment not found');

    if (attachment.uploaderId !== userId) {
      await this.permissions.assertProjectAccess(userId, attachment.task.projectId, [
        Permission.PROJECT_MANAGE,
      ]);
    }

    await this.storage.deleteObject(attachment.storageKey).catch(() => undefined);
    await this.prisma.attachment.delete({ where: { id: attachmentId } });

    return { message: 'Attachment deleted' };
  }
}
