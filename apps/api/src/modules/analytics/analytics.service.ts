import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { PermissionsService } from '../permissions/permissions.service';

@Injectable()
export class AnalyticsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly permissions: PermissionsService,
  ) {}

  async getOverview(userId: string, workspaceId?: string) {
    if (workspaceId) {
      await this.permissions.assertWorkspaceAccess(userId, workspaceId);
    }

    const projectFilter = {
      deletedAt: null,
      ...(workspaceId
        ? { workspaceId }
        : {
            workspace: {
              deletedAt: null,
              organization: {
                deletedAt: null,
                members: { some: { userId } },
              },
            },
          }),
    };

    const projects = await this.prisma.project.findMany({
      where: projectFilter,
      select: { id: true, name: true, key: true, status: true },
    });
    const projectIds = projects.map((p) => p.id);

    const tasks = await this.prisma.task.findMany({
      where: {
        deletedAt: null,
        projectId: { in: projectIds },
      },
      select: {
        id: true,
        projectId: true,
        status: true,
        priority: true,
        dueDate: true,
        completedAt: true,
        createdAt: true,
        assignees: {
          include: {
            user: { select: { id: true, fullName: true, avatarUrl: true } },
          },
        },
      },
    });

    const now = new Date();
    const totalProjects = projects.length;
    const activeProjects = projects.filter((p) => p.status === 'ACTIVE').length;
    const completedProjects = projects.filter((p) => p.status === 'COMPLETED').length;

    const totalTasks = tasks.length;
    const completedTasks = tasks.filter((t) => t.status === 'DONE').length;
    const pendingTasks = totalTasks - completedTasks;
    const overdueTasks = tasks.filter(
      (t) => t.status !== 'DONE' && t.dueDate && t.dueDate < now,
    ).length;

    // Tasks by status
    const statusMap = new Map<string, number>();
    const priorityMap = new Map<string, number>();
    const workloadMap = new Map<string, { name: string; total: number; completed: number }>();

    for (const t of tasks) {
      statusMap.set(t.status, (statusMap.get(t.status) ?? 0) + 1);
      priorityMap.set(t.priority, (priorityMap.get(t.priority) ?? 0) + 1);

      for (const a of t.assignees) {
        const entry = workloadMap.get(a.user.id) ?? {
          name: a.user.fullName,
          total: 0,
          completed: 0,
        };
        entry.total += 1;
        if (t.status === 'DONE') entry.completed += 1;
        workloadMap.set(a.user.id, entry);
      }
    }

    // Completion trend over last 14 days
    const completionTrend: { date: string; completed: number; created: number }[] = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const dayStr = d.toISOString().slice(0, 10);
      completionTrend.push({
        date: dayStr.slice(5),
        completed: tasks.filter(
          (t) => t.completedAt && t.completedAt.toISOString().slice(0, 10) === dayStr,
        ).length,
        created: tasks.filter(
          (t) => t.createdAt.toISOString().slice(0, 10) === dayStr,
        ).length,
      });
    }

    // Project progress
    const projectProgress = projects.map((p) => {
      const pTasks = tasks.filter((t) => t.projectId === p.id);
      const pDone = pTasks.filter((t) => t.status === 'DONE').length;
      return {
        id: p.id,
        name: p.name,
        key: p.key,
        total: pTasks.length,
        completed: pDone,
        percentage: pTasks.length > 0 ? Math.round((pDone / pTasks.length) * 100) : 0,
      };
    });

    return {
      summary: {
        totalProjects,
        activeProjects,
        completedProjects,
        totalTasks,
        completedTasks,
        pendingTasks,
        overdueTasks,
      },
      tasksByStatus: Array.from(statusMap.entries()).map(([status, count]) => ({
        status,
        count,
      })),
      tasksByPriority: Array.from(priorityMap.entries()).map(([priority, count]) => ({
        priority,
        count,
      })),
      teamWorkload: Array.from(workloadMap.values()),
      completionTrend,
      projectProgress,
    };
  }
}
