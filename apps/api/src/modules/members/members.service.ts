import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OrganizationRole, Permission } from '@collabflow/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { PermissionsService } from '../permissions/permissions.service';
import { USER_PUBLIC_SELECT } from '../users/users.service';

@Injectable()
export class MembersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly permissions: PermissionsService,
  ) {}

  async listOrgMembers(userId: string, organizationId: string) {
    await this.permissions.assertOrgMember(userId, organizationId);

    return this.prisma.organizationMember.findMany({
      where: { organizationId },
      include: { user: { select: USER_PUBLIC_SELECT } },
      orderBy: { joinedAt: 'asc' },
    });
  }

  async updateMemberRole(
    actorId: string,
    organizationId: string,
    memberId: string,
    role: OrganizationRole,
  ) {
    await this.permissions.assertOrgMember(actorId, organizationId, [
      Permission.ORG_MEMBERS_MANAGE,
    ]);

    const target = await this.prisma.organizationMember.findFirst({
      where: { id: memberId, organizationId },
    });
    if (!target) throw new NotFoundException('Member not found');

    if (target.role === OrganizationRole.OWNER && role !== OrganizationRole.OWNER) {
      const ownerCount = await this.prisma.organizationMember.count({
        where: { organizationId, role: OrganizationRole.OWNER },
      });
      if (ownerCount <= 1) {
        throw new BadRequestException('Cannot demote the last organization owner');
      }
    }

    const updated = await this.prisma.organizationMember.update({
      where: { id: memberId },
      data: { role },
      include: { user: { select: USER_PUBLIC_SELECT } },
    });

    await this.prisma.auditLog.create({
      data: {
        organizationId,
        actorId,
        action: 'MEMBER_ROLE_UPDATED',
        targetType: 'ORGANIZATION_MEMBER',
        targetId: memberId,
        details: { previousRole: target.role, newRole: role },
      },
    });

    return updated;
  }

  async removeMember(actorId: string, organizationId: string, memberId: string) {
    await this.permissions.assertOrgMember(actorId, organizationId, [
      Permission.ORG_MEMBERS_MANAGE,
    ]);

    const target = await this.prisma.organizationMember.findFirst({
      where: { id: memberId, organizationId },
    });
    if (!target) throw new NotFoundException('Member not found');

    if (target.role === OrganizationRole.OWNER) {
      const ownerCount = await this.prisma.organizationMember.count({
        where: { organizationId, role: OrganizationRole.OWNER },
      });
      if (ownerCount <= 1) {
        throw new BadRequestException('Cannot remove the last organization owner');
      }
    }

    await this.prisma.$transaction([
      this.prisma.organizationMember.delete({ where: { id: memberId } }),
      this.prisma.workspaceMember.deleteMany({
        where: {
          userId: target.userId,
          workspace: { organizationId },
        },
      }),
      this.prisma.auditLog.create({
        data: {
          organizationId,
          actorId,
          action: 'MEMBER_REMOVED',
          targetType: 'ORGANIZATION_MEMBER',
          targetId: memberId,
          details: { removedUserId: target.userId },
        },
      }),
    ]);

    return { message: 'Member removed from organization' };
  }
}
