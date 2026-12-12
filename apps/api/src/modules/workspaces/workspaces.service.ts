import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import {
  OrganizationRole,
  Permission,
  SubscriptionPlan,
  WorkspaceRole,
} from '@collabflow/shared';
import { PLAN_LIMITS } from '@collabflow/config';
import { PrismaService } from '../../prisma/prisma.service';
import { PermissionsService } from '../permissions/permissions.service';
import { USER_PUBLIC_SELECT } from '../users/users.service';
import { CreateWorkspaceDto, UpdateWorkspaceDto } from './dto/workspaces.dto';

@Injectable()
export class WorkspacesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly permissions: PermissionsService,
  ) {}

  private slugify(name: string): string {
    return name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  async create(userId: string, dto: CreateWorkspaceDto) {
    await this.permissions.assertOrgMember(userId, dto.organizationId, [
      Permission.WORKSPACE_MANAGE,
    ]);

    const sub = await this.prisma.subscription.findUnique({
      where: { organizationId: dto.organizationId },
    });
    const plan = (sub?.plan ?? SubscriptionPlan.FREE) as SubscriptionPlan;
    const wsCount = await this.prisma.workspace.count({
      where: { organizationId: dto.organizationId, deletedAt: null },
    });
    if (wsCount >= PLAN_LIMITS[plan].maxWorkspaces) {
      throw new BadRequestException(
        `Workspace limit reached for ${plan} plan (${PLAN_LIMITS[plan].maxWorkspaces}). Upgrade to add more.`,
      );
    }

    const slug = this.slugify(dto.name);
    const existing = await this.prisma.workspace.findUnique({
      where: {
        organizationId_slug: { organizationId: dto.organizationId, slug },
      },
    });
    if (existing) {
      throw new ConflictException('A workspace with this name already exists in the organization');
    }

    return this.prisma.workspace.create({
      data: {
        organizationId: dto.organizationId,
        name: dto.name.trim(),
        slug,
        description: dto.description,
        icon: dto.icon ?? 'folder',
        members: {
          create: {
            userId,
            role: WorkspaceRole.ADMIN,
          },
        },
      },
      include: {
        _count: { select: { projects: true, members: true } },
      },
    });
  }

  async findAllForUser(userId: string, organizationId?: string) {
    if (organizationId) {
      const { role } = await this.permissions.assertOrgMember(userId, organizationId);
      const isAdminOrOwner =
        role === OrganizationRole.OWNER || role === OrganizationRole.ADMIN;

      return this.prisma.workspace.findMany({
        where: {
          organizationId,
          deletedAt: null,
          ...(isAdminOrOwner ? {} : { members: { some: { userId } } }),
        },
        include: {
          _count: { select: { projects: true, members: true } },
        },
        orderBy: { createdAt: 'asc' },
      });
    }

    return this.prisma.workspace.findMany({
      where: {
        deletedAt: null,
        organization: { deletedAt: null },
        OR: [
          {
            organization: {
              members: {
                some: {
                  userId,
                  role: { in: [OrganizationRole.OWNER, OrganizationRole.ADMIN] },
                },
              },
            },
          },
          { members: { some: { userId } } },
        ],
      },
      include: {
        organization: { select: { id: true, name: true, slug: true } },
        _count: { select: { projects: true, members: true } },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  async findOne(userId: string, workspaceId: string) {
    const { workspace } = await this.permissions.assertWorkspaceAccess(
      userId,
      workspaceId,
    );

    return this.prisma.workspace.findUnique({
      where: { id: workspace.id },
      include: {
        organization: { select: { id: true, name: true, slug: true } },
        members: {
          include: { user: { select: USER_PUBLIC_SELECT } },
        },
        _count: { select: { projects: true, members: true } },
      },
    });
  }

  async update(userId: string, workspaceId: string, dto: UpdateWorkspaceDto) {
    await this.permissions.assertWorkspaceAccess(userId, workspaceId, [
      Permission.WORKSPACE_MANAGE,
    ]);

    return this.prisma.workspace.update({
      where: { id: workspaceId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.icon !== undefined ? { icon: dto.icon } : {}),
      },
    });
  }

  async remove(userId: string, workspaceId: string) {
    await this.permissions.assertWorkspaceAccess(userId, workspaceId, [
      Permission.WORKSPACE_MANAGE,
    ]);

    await this.prisma.workspace.update({
      where: { id: workspaceId },
      data: { deletedAt: new Date() },
    });

    return { message: 'Workspace deleted successfully' };
  }
}
