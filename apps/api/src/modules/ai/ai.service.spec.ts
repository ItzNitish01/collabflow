import { ConfigService } from '@nestjs/config';
import { AiService } from './ai.service';
import { PrismaService } from '../../prisma/prisma.service';
import { TasksService } from '../tasks/tasks.service';

describe('AiService', () => {
  let service: AiService;
  const mockPrisma = {
    notification: { count: jest.fn().mockResolvedValue(2) },
    boardColumn: { findMany: jest.fn() },
    project: { findFirst: jest.fn() },
  };
  const mockConfig = {
    get: jest.fn().mockReturnValue(''),
  };
  const mockTasks = {
    findAll: jest.fn().mockResolvedValue([
      {
        id: 't-1',
        taskKey: 'CF-1',
        title: 'Fix auth bug',
        status: 'TODO',
        priority: 'URGENT',
        dueDate: new Date(Date.now() - 86400000),
        projectId: 'p-1',
      },
    ]),
    create: jest.fn(),
    move: jest.fn(),
    findOne: jest.fn(),
    addSubtask: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    service = new AiService(
      mockPrisma as unknown as PrismaService,
      mockConfig as unknown as ConfigService,
      mockTasks as unknown as TasksService,
    );
  });

  it('generates a daily briefing with overdue and high-priority counts', async () => {
    const briefing = await service.getDailyBriefing('user-1');
    expect(briefing.counts.open).toBe(1);
    expect(briefing.counts.overdue).toBe(1);
    expect(briefing.counts.highPriority).toBe(1);
    expect(briefing.recommendedFocus[0].taskKey).toBe('CF-1');
  });

  it('handles natural-language briefing chat intent', async () => {
    const res = await service.chat('user-1', { message: 'Give me my daily briefing' });
    expect(res.actionTaken?.type).toBe('BRIEFING');
    expect(res.reply).toContain('CF-1');
  });
});
