import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TaskPriority } from '@collabflow/shared';
import { IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { PrismaService } from '../../prisma/prisma.service';
import { TasksService } from '../tasks/tasks.service';

export class AiChatDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  message!: string;

  @IsOptional()
  @IsUUID()
  workspaceId?: string;
}

export interface AiActionResult {
  reply: string;
  actionTaken?: {
    type: 'TASK_CREATED' | 'TASK_MOVED' | 'BRIEFING' | 'NONE';
    taskKey?: string;
    projectId?: string;
    taskId?: string;
  };
  provider: 'gemini' | 'local';
}

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly tasksService: TasksService,
  ) {}

  private get apiKey(): string | undefined {
    const key = this.configService.get<string>('GEMINI_API_KEY')?.trim();
    return key || undefined;
  }

  private async callGemini(prompt: string): Promise<string | null> {
    const key = this.apiKey;
    if (!key) return null;

    const model = this.configService.get<string>('GEMINI_MODEL', 'gemini-2.0-flash');
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
          }),
        },
      );
      if (!res.ok) return null;
      const json = (await res.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
      };
      return json.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? null;
    } catch (err) {
      this.logger.warn(`Gemini call failed, using local fallback: ${(err as Error).message}`);
      return null;
    }
  }

  async getDailyBriefing(userId: string, workspaceId?: string) {
    const [tasks, unreadNotifications] = await Promise.all([
      this.tasksService.findAll(userId, { workspaceId, assignedToMe: true }),
      this.prisma.notification.count({ where: { userId, isRead: false } }),
    ]);

    const now = new Date();
    const openTasks = tasks.filter((t) => t.status !== 'DONE');
    const overdue = openTasks.filter((t) => t.dueDate && t.dueDate < now);
    const urgent = openTasks.filter(
      (t) => t.priority === 'URGENT' || t.priority === 'HIGH',
    );

    const priorityScore = (p: string) =>
      p === 'URGENT' ? 4 : p === 'HIGH' ? 3 : p === 'MEDIUM' ? 2 : 1;

    const recommendedFocus = [...openTasks]
      .sort((a, b) => priorityScore(b.priority) - priorityScore(a.priority))
      .slice(0, 3)
      .map((t) => ({
        id: t.id,
        taskKey: t.taskKey,
        title: t.title,
        priority: t.priority,
        status: t.status,
        projectId: t.projectId,
      }));

    let summary = `You have ${openTasks.length} open task(s), ${overdue.length} overdue, ${urgent.length} high/urgent priority, and ${unreadNotifications} unread notification(s).`;

    if (this.apiKey && openTasks.length > 0) {
      const aiSummary = await this.callGemini(
        `You are a concise personal productivity assistant in CollabFlow. Summarize the user's day in 2 short sentences based on: ${openTasks.length} open tasks (${overdue.length} overdue, ${urgent.length} high/urgent). Top tasks: ${recommendedFocus.map((t) => `${t.taskKey} ${t.title} (${t.priority})`).join('; ')}.`,
      );
      if (aiSummary) summary = aiSummary;
    }

    return {
      summary,
      counts: {
        open: openTasks.length,
        overdue: overdue.length,
        highPriority: urgent.length,
        unreadNotifications,
      },
      recommendedFocus,
      provider: this.apiKey ? 'gemini' : 'local',
    };
  }

  async chat(userId: string, dto: AiChatDto): Promise<AiActionResult> {
    const text = dto.message.trim();
    const lower = text.toLowerCase();

    // Intent 1: Move / Complete a task by key (e.g., "Move CF-3 to DONE" or "Complete CF-3")
    const moveMatch = text.match(
      /(?:move|set|mark|complete)\s+([A-Z]{2,10}-\d+)(?:\s+(?:to|as)\s+([a-zA-Z_ ]+))?/i,
    );
    if (moveMatch) {
      const taskKey = moveMatch[1].toUpperCase();
      const targetRaw = (moveMatch[2] || (lower.startsWith('complete') ? 'DONE' : 'IN_PROGRESS'))
        .trim()
        .toUpperCase()
        .replace(/\s+/g, '_');

      const tasks = await this.tasksService.findAll(userId, {
        workspaceId: dto.workspaceId,
        search: taskKey,
      });
      const targetTask = tasks.find((t) => t.taskKey.toUpperCase() === taskKey);

      if (!targetTask) {
        return {
          reply: `I couldn't find task **${taskKey}** in your accessible projects.`,
          provider: 'local',
        };
      }

      const columns = await this.prisma.boardColumn.findMany({
        where: { boardId: targetTask.boardId },
        orderBy: { position: 'asc' },
      });
      const matchedCol =
        columns.find((c) => c.slug === targetRaw) ||
        columns.find((c) => c.name.toUpperCase().replace(/\s+/g, '_') === targetRaw);

      if (!matchedCol) {
        return {
          reply: `I found **${taskKey}**, but column "${targetRaw}" doesn't exist on its board. Available columns: ${columns.map((c) => c.name).join(', ')}.`,
          provider: 'local',
        };
      }

      await this.tasksService.move(userId, targetTask.id, {
        targetColumnId: matchedCol.id,
        position: 0,
        version: targetTask.version,
      });

      return {
        reply: `Moved **${taskKey}** (${targetTask.title}) to **${matchedCol.name}**.`,
        actionTaken: {
          type: 'TASK_MOVED',
          taskKey,
          taskId: targetTask.id,
          projectId: targetTask.projectId,
        },
        provider: 'local',
      };
    }

    // Intent 2: Create a task (e.g., "Create urgent task in CF: Fix OAuth" or "Create task Fix navbar")
    const createMatch = text.match(
      /(?:create|add|new)\s+(?:(low|medium|high|urgent)\s+)?task(?:\s+in\s+([A-Z0-9]{2,10}))?\s*[:\-]?\s*(.+)/i,
    );
    if (createMatch) {
      const priorityStr = (createMatch[1] || 'MEDIUM').toUpperCase() as TaskPriority;
      const projectKey = createMatch[2]?.toUpperCase();
      const title = createMatch[3].trim();

      const project = await this.prisma.project.findFirst({
        where: {
          deletedAt: null,
          ...(projectKey ? { key: projectKey } : {}),
          ...(dto.workspaceId ? { workspaceId: dto.workspaceId } : {}),
          workspace: {
            deletedAt: null,
            organization: { deletedAt: null, members: { some: { userId } } },
          },
        },
        include: {
          boards: {
            include: { columns: { orderBy: { position: 'asc' } } },
          },
        },
      });

      if (!project || !project.boards[0]?.columns[0]) {
        return {
          reply: projectKey
            ? `I couldn't find project **${projectKey}** or it has no board.`
            : 'Please create a project first so I know where to add the task.',
          provider: 'local',
        };
      }

      const board = project.boards[0];
      const todoCol =
        board.columns.find((c) => c.slug === 'TODO') || board.columns[0];

      const created = await this.tasksService.create(userId, {
        projectId: project.id,
        boardId: board.id,
        columnId: todoCol.id,
        title,
        priority: priorityStr,
        assigneeIds: [userId],
      });

      return {
        reply: `Created **${created.taskKey}**: "${created.title}" (${created.priority}) in **${project.name}** → ${todoCol.name}, and assigned it to you.`,
        actionTaken: {
          type: 'TASK_CREATED',
          taskKey: created.taskKey,
          taskId: created.id,
          projectId: project.id,
        },
        provider: 'local',
      };
    }

    // Intent 3: Briefing / My Tasks / Overdue
    if (
      lower.includes('briefing') ||
      lower.includes('my tasks') ||
      lower.includes('overdue') ||
      lower.includes('priority') ||
      lower.includes('what should i')
    ) {
      const briefing = await this.getDailyBriefing(userId, dto.workspaceId);
      const focusList = briefing.recommendedFocus
        .map((t, i) => `${i + 1}. **${t.taskKey}** — ${t.title} [${t.priority}]`)
        .join('\n');

      return {
        reply: `${briefing.summary}${focusList ? `\n\n**Top Focus:**\n${focusList}` : ''}`,
        actionTaken: { type: 'BRIEFING' },
        provider: briefing.provider as 'gemini' | 'local',
      };
    }

    // General conversation with live task context
    const myTasks = await this.tasksService.findAll(userId, {
      workspaceId: dto.workspaceId,
      assignedToMe: true,
    });
    const open = myTasks.filter((t) => t.status !== 'DONE').slice(0, 8);

    if (this.apiKey) {
      const contextStr = open
        .map((t) => `- ${t.taskKey}: ${t.title} (status: ${t.status}, priority: ${t.priority})`)
        .join('\n');
      const geminiReply = await this.callGemini(
        `You are CollabFlow Personal AI, helping a user manage their projects and tasks. User's open tasks:\n${contextStr || 'None'}\n\nUser asks: "${text}"\nReply concisely and helpfully.`,
      );
      if (geminiReply) {
        return { reply: geminiReply, provider: 'gemini' };
      }
    }

    return {
      reply:
        `You currently have **${open.length}** open task(s). Here are quick commands I can run for you:\n` +
        `• **"Give me my daily briefing"**\n` +
        `• **"Create high task in CF: Add rate limiting"**\n` +
        `• **"Move CF-3 to IN_REVIEW"**\n` +
        `• **"Complete CF-4"**`,
      provider: 'local',
    };
  }

  async generateSubtasks(userId: string, taskId: string) {
    const task = await this.tasksService.findOne(userId, taskId);
    if (!task) return [];

    let titles: string[] = [];

    if (this.apiKey) {
      const raw = await this.callGemini(
        `Break down this software project task into 4 concise, actionable subtask titles (one per line, no numbering or bullets):\nTitle: ${task.title}\nDescription: ${task.description ?? 'N/A'}`,
      );
      if (raw) {
        titles = raw
          .split('\n')
          .map((line) => line.replace(/^[-*\d.)\s]+/, '').trim())
          .filter((line) => line.length > 2)
          .slice(0, 5);
      }
    }

    if (titles.length === 0) {
      titles = [
        `Review requirements for "${task.title}"`,
        `Implement core changes for ${task.taskKey}`,
        `Add unit & integration tests`,
        `Verify edge cases and update documentation`,
      ];
    }

    const created = [];
    for (const title of titles) {
      created.push(await this.tasksService.addSubtask(userId, taskId, { title }));
    }
    return created;
  }
}
