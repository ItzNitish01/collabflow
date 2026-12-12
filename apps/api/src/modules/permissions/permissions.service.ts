import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  OrganizationRole,
  Permission,
  ROLE_PERMISSIONS,
} from '@collabflow/shared';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class PermissionsService {
  constructor(private readonly prisma: PrismaService) {}

  hasPermissions(role: OrganizationRole, required: Permission[]): boolean {
    const granted = ROLE_PERMISSIONS[role] ?? [];
    return required.every((perm) => granted.includes(perm));
  }

  async assertOrgMember(
    userId: string,
    organizationId: string,
    requiredPermissions: Permission[] = [],
  ) {
    const org = await this.prisma.organization.findFirst({
      where: { id: organizationId, deletedAt: null },
    });
    if (!org) throw new NotFoundException('Organization not found');

    const membership = await this.prisma.organizationMember.findUnique({
      where: { organizationId_userId: { organizationId, userId } },
    });
    if (!membership) {
      throw new ForbiddenException('You do not have access to this organization');
    }

    const role = membership.role as unknown as OrganizationRole;
    if (requiredPermissions.length > 0 && !this.hasPermissions(role, requiredPermissions)) {
      throw new ForbiddenException('Insufficient organization permissions');
    }

    return { organization: org, membership, role };
  }

  async assertWorkspaceAccess(
    userId: string,
    workspaceId: string,
    requiredPermissions: Permission[] = [],
  ) {
    const workspace = await this.prisma.workspace.findFirst({
      where: { id: workspaceId, deletedAt: null },
      include: { organization: true },
    });
    if (!workspace || workspace.organization.deletedAt) {
      throw new NotFoundException('Workspace not found');
    }

    const orgAuth = await this.assertOrgMember(
      userId,
      workspace.organizationId,
      requiredPermissions,
    );

    // OWNER and ADMIN have access to all workspaces in their organization
    if (
      orgAuth.role === OrganizationRole.OWNER ||
      orgAuth.role === OrganizationRole.ADMIN
    ) {
      return { workspace, ...orgAuth };
    }

    const wsMember = await this.prisma.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId, userId } },
    });
    if (!wsMember) {
      throw new ForbiddenException('You are not a member of this workspace');
    }

    return { workspace, workspaceMembership: wsMember, ...orgAuth };
  }

  async assertProjectAccess(
    userId: string,
    projectId: string,
    requiredPermissions: Permission[] = [],
  ) {
    const project = await this.prisma.project.findFirst({
      where: { id: projectId, deletedAt: null },
      include: { workspace: true },
    });
    if (!project || project.workspace.deletedAt) {
      throw new NotFoundException('Project not found');
    }

    const wsAuth = await this.assertWorkspaceAccess(
      userId,
      project.workspaceId,
      requiredPermissions,
    );

    if (wsAuth.role === OrganizationRole.GUEST) {
      const projMember = await this.prisma.projectMember.findUnique({
        where: { projectId_userId: { projectId, userId } },
      });
      if (!projMember) {
        throw new ForbiddenException('Guest users can only access explicitly shared projects');
      }
    }

    return { project, ...wsAuth };
  }
}
