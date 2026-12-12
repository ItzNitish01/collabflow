import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Permission } from '@collabflow/shared';
import { IsInt, IsOptional, IsString, MaxLength, Min, MinLength } from 'class-validator';
import { PrismaService } from '../../prisma/prisma.service';
import { PermissionsService } from '../permissions/permissions.service';
import { USER_PUBLIC_SELECT } from '../users/users.service';

export class CreateColumnDto {
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  name!: string;

  @IsOptional()
  @IsString()
  color?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  wipLimit?: number;
}

export class UpdateColumnDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  name?: string;

  @IsOptional()
  @IsString()
  color?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  position?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  wipLimit?: number | null;
}

@Injectable()
export class BoardsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly permissions: PermissionsService,
  ) {}

  async getBoard(userId: string, boardId: string) {
    const board = await this.prisma.board.findUnique({
      where: { id: boardId },
      include: { project: true },
    });
    if (!board) throw new NotFoundException('Board not found');

    await this.permissions.assertProjectAccess(userId, board.projectId);

    return this.prisma.board.findUnique({
      where: { id: boardId },
      include: {
        project: { select: { id: true, name: true, key: true, workspaceId: true } },
        columns: {
          orderBy: { position: 'asc' },
          include: {
            tasks: {
              where: { deletedAt: null },
              orderBy: { position: 'asc' },
              include: {
                assignees: { include: { user: { select: USER_PUBLIC_SELECT } } },
                labels: { include: { label: true } },
                _count: {
                  select: {
                    comments: { where: { deletedAt: null } },
                    attachments: true,
                    subtasks: true,
                  },
                },
              },
            },
          },
        },
      },
    });
  }

  async createColumn(userId: string, boardId: string, dto: CreateColumnDto) {
    const board = await this.prisma.board.findUnique({ where: { id: boardId } });
    if (!board) throw new NotFoundException('Board not found');

    await this.permissions.assertProjectAccess(userId, board.projectId, [
      Permission.PROJECT_MANAGE,
    ]);

    const slug = dto.name
      .toUpperCase()
      .trim()
      .replace(/[^A-Z0-9]+/g, '_');

    const existing = await this.prisma.boardColumn.findUnique({
      where: { boardId_slug: { boardId, slug } },
    });
    if (existing) {
      throw new ConflictException('A column with this name already exists');
    }

    const maxPos = await this.prisma.boardColumn.aggregate({
      where: { boardId },
      _max: { position: true },
    });

    return this.prisma.boardColumn.create({
      data: {
        boardId,
        name: dto.name.trim(),
        slug,
        color: dto.color ?? '#6366f1',
        wipLimit: dto.wipLimit ?? null,
        position: (maxPos._max.position ?? -1) + 1,
      },
    });
  }

  async updateColumn(userId: string, columnId: string, dto: UpdateColumnDto) {
    const column = await this.prisma.boardColumn.findUnique({
      where: { id: columnId },
      include: { board: true },
    });
    if (!column) throw new NotFoundException('Column not found');

    await this.permissions.assertProjectAccess(userId, column.board.projectId, [
      Permission.PROJECT_MANAGE,
    ]);

    return this.prisma.boardColumn.update({
      where: { id: columnId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.color !== undefined ? { color: dto.color } : {}),
        ...(dto.position !== undefined ? { position: dto.position } : {}),
        ...(dto.wipLimit !== undefined ? { wipLimit: dto.wipLimit } : {}),
      },
    });
  }

  async deleteColumn(userId: string, columnId: string) {
    const column = await this.prisma.boardColumn.findUnique({
      where: { id: columnId },
      include: {
        board: true,
        _count: { select: { tasks: { where: { deletedAt: null } } } },
      },
    });
    if (!column) throw new NotFoundException('Column not found');

    await this.permissions.assertProjectAccess(userId, column.board.projectId, [
      Permission.PROJECT_MANAGE,
    ]);

    if (column._count.tasks > 0) {
      throw new BadRequestException(
        'Cannot delete a column that still contains tasks. Move or delete tasks first.',
      );
    }

    await this.prisma.boardColumn.delete({ where: { id: columnId } });
    return { message: 'Column deleted' };
  }
}
