import {
  PrismaClient,
  OrganizationRole,
  WorkspaceRole,
  ProjectStatus,
  TaskPriority,
  SubscriptionPlan,
  NotificationType,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding CollabFlow database...');

  const passwordHash = await bcrypt.hash('Password123!', 12);

  // 1. Users
  const alice = await prisma.user.upsert({
    where: { email: 'alice@collabflow.dev' },
    update: {},
    create: {
      email: 'alice@collabflow.dev',
      fullName: 'Alice Mercer',
      passwordHash,
      jobTitle: 'VP of Engineering',
      emailVerified: true,
      avatarUrl: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Alice',
    },
  });

  const bob = await prisma.user.upsert({
    where: { email: 'bob@collabflow.dev' },
    update: {},
    create: {
      email: 'bob@collabflow.dev',
      fullName: 'Bob Vance',
      passwordHash,
      jobTitle: 'Senior Backend Engineer',
      emailVerified: true,
      avatarUrl: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Bob',
    },
  });

  const clara = await prisma.user.upsert({
    where: { email: 'clara@collabflow.dev' },
    update: {},
    create: {
      email: 'clara@collabflow.dev',
      fullName: 'Clara Oswald',
      passwordHash,
      jobTitle: 'Product Designer',
      emailVerified: true,
      avatarUrl: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Clara',
    },
  });

  const david = await prisma.user.upsert({
    where: { email: 'david@collabflow.dev' },
    update: {},
    create: {
      email: 'david@collabflow.dev',
      fullName: 'David Kim',
      passwordHash,
      jobTitle: 'Frontend Architect',
      emailVerified: true,
      avatarUrl: 'https://api.dicebear.com/9.x/avataaars/svg?seed=David',
    },
  });

  // 2. Organization & Subscription
  const org = await prisma.organization.upsert({
    where: { slug: 'acme-labs' },
    update: {},
    create: {
      name: 'Acme Labs',
      slug: 'acme-labs',
      description: 'Building next-generation developer productivity software.',
      subscription: {
        create: {
          plan: SubscriptionPlan.PRO,
          currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        },
      },
    },
  });

  const orgMembers = [
    { userId: alice.id, role: OrganizationRole.OWNER },
    { userId: bob.id, role: OrganizationRole.ADMIN },
    { userId: clara.id, role: OrganizationRole.MEMBER },
    { userId: david.id, role: OrganizationRole.MEMBER },
  ];

  for (const m of orgMembers) {
    await prisma.organizationMember.upsert({
      where: { organizationId_userId: { organizationId: org.id, userId: m.userId } },
      update: { role: m.role },
      create: { organizationId: org.id, userId: m.userId, role: m.role },
    });
  }

  // 3. Workspaces
  const engWorkspace = await prisma.workspace.upsert({
    where: { organizationId_slug: { organizationId: org.id, slug: 'engineering' } },
    update: {},
    create: {
      organizationId: org.id,
      name: 'Engineering',
      slug: 'engineering',
      description: 'Core platform, API, and web frontend engineering.',
      icon: 'cpu',
    },
  });

  const designWorkspace = await prisma.workspace.upsert({
    where: { organizationId_slug: { organizationId: org.id, slug: 'product-design' } },
    update: {},
    create: {
      organizationId: org.id,
      name: 'Product & Design',
      slug: 'product-design',
      description: 'UX research, design systems, and customer discovery.',
      icon: 'palette',
    },
  });

  for (const ws of [engWorkspace, designWorkspace]) {
    for (const m of orgMembers) {
      await prisma.workspaceMember.upsert({
        where: { workspaceId_userId: { workspaceId: ws.id, userId: m.userId } },
        update: {},
        create: {
          workspaceId: ws.id,
          userId: m.userId,
          role: m.role === OrganizationRole.OWNER || m.role === OrganizationRole.ADMIN
            ? WorkspaceRole.ADMIN
            : WorkspaceRole.MEMBER,
        },
      });
    }
  }

  // 4. Projects & Kanban Boards
  const existingProject = await prisma.project.findUnique({
    where: { workspaceId_key: { workspaceId: engWorkspace.id, key: 'CF' } },
  });

  if (!existingProject) {
    const project = await prisma.project.create({
      data: {
        workspaceId: engWorkspace.id,
        ownerId: alice.id,
        name: 'CollabFlow Core Platform',
        key: 'CF',
        description: 'Real-time collaborative workspace, Kanban boards, and WebSocket sync.',
        status: ProjectStatus.ACTIVE,
        priority: TaskPriority.HIGH,
        startDate: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000),
        dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        taskCounter: 6,
        members: {
          create: orgMembers.map((m) => ({ userId: m.userId, role: m.role })),
        },
      },
    });

    const board = await prisma.board.create({
      data: {
        projectId: project.id,
        name: 'Sprint Board',
        isDefault: true,
        columns: {
          create: [
            { name: 'Backlog', slug: 'BACKLOG', position: 0, color: '#64748b' },
            { name: 'Todo', slug: 'TODO', position: 1, color: '#3b82f6' },
            { name: 'In Progress', slug: 'IN_PROGRESS', position: 2, color: '#f59e0b' },
            { name: 'In Review', slug: 'IN_REVIEW', position: 3, color: '#8b5cf6' },
            { name: 'Done', slug: 'DONE', position: 4, color: '#10b981' },
          ],
        },
      },
      include: { columns: true },
    });

    const colBySlug = Object.fromEntries(board.columns.map((c) => [c.slug, c]));

    const labelBug = await prisma.label.create({
      data: { projectId: project.id, name: 'Bug', color: '#ef4444' },
    });
    const labelFeature = await prisma.label.create({
      data: { projectId: project.id, name: 'Feature', color: '#6366f1' },
    });
    const labelPerf = await prisma.label.create({
      data: { projectId: project.id, name: 'Performance', color: '#10b981' },
    });

    const tasksData = [
      {
        taskKey: 'CF-1',
        title: 'Set up JWT refresh token rotation & cookie security',
        description: 'Implement token family tracking and reuse detection in AuthService.',
        column: colBySlug['DONE'],
        priority: TaskPriority.HIGH,
        position: 0,
        creatorId: alice.id,
        assigneeIds: [bob.id],
        labelIds: [labelFeature.id],
        completedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
      },
      {
        taskKey: 'CF-2',
        title: 'Design Kanban board drag-and-drop micro-interactions',
        description: 'Smooth dnd-kit drag overlay, optimistic column updates, and dark mode polish.',
        column: colBySlug['IN_REVIEW'],
        priority: TaskPriority.HIGH,
        position: 0,
        creatorId: clara.id,
        assigneeIds: [clara.id, david.id],
        labelIds: [labelFeature.id],
        dueDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
      },
      {
        taskKey: 'CF-3',
        title: 'Implement Socket.IO Redis adapter for horizontal scaling',
        description: 'Ensure room broadcasts work seamlessly across multiple NestJS API replicas.',
        column: colBySlug['IN_PROGRESS'],
        priority: TaskPriority.URGENT,
        position: 0,
        creatorId: alice.id,
        assigneeIds: [bob.id],
        labelIds: [labelPerf.id],
        dueDate: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
      },
      {
        taskKey: 'CF-4',
        title: 'Build Recharts analytics overview & team workload widgets',
        description: 'Query live Prisma aggregations for task completion trends and workload.',
        column: colBySlug['TODO'],
        priority: TaskPriority.MEDIUM,
        position: 0,
        creatorId: david.id,
        assigneeIds: [david.id],
        labelIds: [labelFeature.id],
        dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
      {
        taskKey: 'CF-5',
        title: 'Fix Safari WebSocket reconnect race condition',
        description: 'Re-fetch board state on reconnect and deduplicate incoming task:moved events.',
        column: colBySlug['TODO'],
        priority: TaskPriority.HIGH,
        position: 1,
        creatorId: bob.id,
        assigneeIds: [david.id, bob.id],
        labelIds: [labelBug.id],
        dueDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
      },
      {
        taskKey: 'CF-6',
        title: 'Add S3/MinIO presigned download URLs for attachments',
        description: 'Validate project membership before generating short-lived signed URLs.',
        column: colBySlug['BACKLOG'],
        priority: TaskPriority.LOW,
        position: 0,
        creatorId: alice.id,
        assigneeIds: [bob.id],
        labelIds: [labelFeature.id],
      },
    ];

    for (const t of tasksData) {
      const createdTask = await prisma.task.create({
        data: {
          projectId: project.id,
          boardId: board.id,
          columnId: t.column.id,
          creatorId: t.creatorId,
          taskKey: t.taskKey,
          title: t.title,
          description: t.description,
          status: t.column.slug,
          priority: t.priority,
          position: t.position,
          dueDate: t.dueDate ?? null,
          completedAt: t.completedAt ?? null,
          assignees: {
            create: t.assigneeIds.map((userId) => ({ userId })),
          },
          labels: {
            create: t.labelIds.map((labelId) => ({ labelId })),
          },
        },
      });

      if (t.taskKey === 'CF-3') {
        await prisma.subtask.createMany({
          data: [
            { taskId: createdTask.id, title: 'Configure ioredis pub/sub clients', isCompleted: true, position: 0 },
            { taskId: createdTask.id, title: 'Verify presence room sync across instances', isCompleted: false, position: 1 },
          ],
        });

        await prisma.comment.create({
          data: {
            taskId: createdTask.id,
            authorId: alice.id,
            content: 'Make sure we handle Redis connection retries gracefully on startup @bob.',
            mentions: [bob.id],
          },
        });
      }
    }

    await prisma.notification.createMany({
      data: [
        {
          userId: bob.id,
          actorId: alice.id,
          type: NotificationType.TASK_ASSIGNED,
          title: 'New task assigned',
          message: 'Alice Mercer assigned you to CF-3: Implement Socket.IO Redis adapter',
          entityType: 'TASK',
          actionUrl: `/projects/${project.id}/board`,
        },
        {
          userId: david.id,
          actorId: clara.id,
          type: NotificationType.TASK_MENTIONED,
          title: 'You were added to CF-2',
          message: 'Clara Oswald added you as an assignee on CF-2',
          entityType: 'TASK',
          actionUrl: `/projects/${project.id}/board`,
        },
      ],
    });

    await prisma.activityLog.create({
      data: {
        organizationId: org.id,
        workspaceId: engWorkspace.id,
        projectId: project.id,
        actorId: alice.id,
        action: 'PROJECT_CREATED',
        resourceType: 'PROJECT',
        resourceId: project.id,
        newValue: { name: project.name, key: project.key },
      },
    });
  }

  console.log('Seed completed! Demo login: alice@collabflow.dev / Password123!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
