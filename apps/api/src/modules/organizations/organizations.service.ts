import { ConflictException, Injectable } from '@nestjs/common';
import {
  OrganizationRole,
  Permission,
  SubscriptionPlan,
  WorkspaceRole,
} from '@collabflow/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { PermissionsService } from '../permissions/permissions.service';
import { CreateOrganizationDto, UpdateOrganizationDto } from './dto/organizations.dto';

@Injectable()
export class OrganizationsService {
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

  async create(userId: string, dto: CreateOrganizationDto) {
    const baseSlug = dto.slug || this.slugify(dto.name);
    const existing = await this.prisma.organization.findUnique({
      where: { slug: baseSlug },
    });
    if (existing) {
      throw new ConflictException('An organization with this slug already exists');
    }

    return this.prisma.$transaction(async (tx) => {
      const org = await tx.organization.create({
        data: {
          name: dto.name.trim(),
          slug: baseSlug,
          description: dto.description,
          members: {
            create: {
              userId,
              role: OrganizationRole.OWNER,
            },
          },
          subscription: {
            create: {
              plan: SubscriptionPlan.FREE,
              currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
            },
          },
          workspaces: {
            create: {
              name: 'General',
              slug: 'general',
              description: 'Default workspace',
              members: {
                create: {
                  userId,
                  role: WorkspaceRole.ADMIN,
                },
              },
            },
          },
        },
        include: {
          subscription: true,
          workspaces: true,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId: org.id,
          actorId: userId,
          action: 'ORGANIZATION_CREATED',
          targetType: 'ORGANIZATION',
          targetId: org.id,
          details: { name: org.name, slug: org.slug },
        },
      });

      return org;
    });
  }

  async findAllForUser(userId: string) {
    const memberships = await this.prisma.organizationMember.findMany({
      where: {
        userId,
        organization: { deletedAt: null },
      },
      include: {
        organization: {
          include: {
            subscription: true,
            _count: { select: { members: true, workspaces: true } },
          },
        },
      },
      orderBy: { joinedAt: 'asc' },
    });

    return memberships.map((m) => ({
      ...m.organization,
      role: m.role,
    }));
  }

  async findOne(userId: string, organizationId: string) {
    const { organization, role } = await this.permissions.assertOrgMember(
      userId,
      organizationId,
    );

    const details = await this.prisma.organization.findUnique({
      where: { id: organization.id },
      include: {
        subscription: true,
        _count: { select: { members: true, workspaces: true } },
      },
    });

    return { ...details, role };
  }

  async update(userId: string, organizationId: string, dto: UpdateOrganizationDto) {
    await this.permissions.assertOrgMember(userId, organizationId, [
      Permission.ORG_MANAGE,
    ]);

    return this.prisma.organization.update({
      where: { id: organizationId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
      },
    });
  }

  async remove(userId: string, organizationId: string) {
    await this.permissions.assertOrgMember(userId, organizationId, [
      Permission.ORG_DELETE,
    ]);

    await this.prisma.$transaction([
      this.prisma.organization.update({
        where: { id: organizationId },
        data: { deletedAt: new Date() },
      }),
      this.prisma.auditLog.create({
        data: {
          organizationId,
          actorId: userId,
          action: 'ORGANIZATION_DELETED',
          targetType: 'ORGANIZATION',
          targetId: organizationId,
        },
      }),
    ]);

    return { message: 'Organization deleted successfully' };
  }
}
