import { ConflictException } from '@nestjs/common';
import { TasksService } from './tasks.service';
import { PrismaService } from '../../prisma/prisma.service';
import { PermissionsService } from '../permissions/permissions.service';

describe('TasksService', () => {
  let service: TasksService;
  const mockPrisma = {
    task: { findFirst: jest.fn() },
    boardColumn: { findFirst: jest.fn() },
    $transaction: jest.fn(),
  };
  const mockPermissions = {
    assertProjectAccess: jest.fn().mockResolvedValue({
      project: { id: 'proj-1', key: 'CF' },
      workspace: { id: 'ws-1', organizationId: 'org-1' },
    }),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    service = new TasksService(
      mockPrisma as unknown as PrismaService,
      mockPermissions as unknown as PermissionsService,
    );
  });

  it('throws ConflictException when moving a task with a stale version', async () => {
    mockPrisma.task.findFirst.mockResolvedValue({
      id: 'task-1',
      projectId: 'proj-1',
      boardId: 'board-1',
      columnId: 'col-1',
      version: 3,
    });

    await expect(
      service.move('user-1', 'task-1', {
        targetColumnId: 'col-2',
        position: 0,
        version: 2,
      }),
    ).rejects.toThrow(ConflictException);
  });
});
