import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { OrganizationRole, Permission } from '@collabflow/shared';
import { PermissionsService } from './permissions.service';
import { PrismaService } from '../../prisma/prisma.service';

describe('PermissionsService', () => {
  let service: PermissionsService;
  const mockPrisma = {
    organization: { findFirst: jest.fn() },
    organizationMember: { findUnique: jest.fn() },
    workspace: { findFirst: jest.fn() },
    workspaceMember: { findUnique: jest.fn() },
    project: { findFirst: jest.fn() },
    projectMember: { findUnique: jest.fn() },
  };

  beforeEach(() => {
    jest.clearAllMocks();
    service = new PermissionsService(mockPrisma as unknown as PrismaService);
  });

  it('denies access when user is not an organization member (tenant isolation)', async () => {
    mockPrisma.organization.findFirst.mockResolvedValue({ id: 'org-1', deletedAt: null });
    mockPrisma.organizationMember.findUnique.mockResolvedValue(null);

    await expect(service.assertOrgMember('user-outsider', 'org-1')).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('throws NotFoundException when organization does not exist', async () => {
    mockPrisma.organization.findFirst.mockResolvedValue(null);

    await expect(service.assertOrgMember('user-1', 'missing-org')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('enforces role permissions for MEMBER vs OWNER', async () => {
    mockPrisma.organization.findFirst.mockResolvedValue({ id: 'org-1', deletedAt: null });
    mockPrisma.organizationMember.findUnique.mockResolvedValue({
      role: OrganizationRole.MEMBER,
    });

    await expect(
      service.assertOrgMember('user-1', 'org-1', [Permission.ORG_BILLING]),
    ).rejects.toThrow(ForbiddenException);

    const ok = await service.assertOrgMember('user-1', 'org-1', [Permission.TASK_CREATE]);
    expect(ok.role).toBe(OrganizationRole.MEMBER);
  });

  it('restricts GUEST users to explicitly shared projects only', async () => {
    mockPrisma.project.findFirst.mockResolvedValue({
      id: 'proj-1',
      workspaceId: 'ws-1',
      deletedAt: null,
      workspace: { deletedAt: null },
    });
    mockPrisma.workspace.findFirst.mockResolvedValue({
      id: 'ws-1',
      organizationId: 'org-1',
      deletedAt: null,
      organization: { deletedAt: null },
    });
    mockPrisma.organization.findFirst.mockResolvedValue({ id: 'org-1', deletedAt: null });
    mockPrisma.organizationMember.findUnique.mockResolvedValue({
      role: OrganizationRole.GUEST,
    });
    mockPrisma.workspaceMember.findUnique.mockResolvedValue({ id: 'wm-1' });
    mockPrisma.projectMember.findUnique.mockResolvedValue(null);

    await expect(service.assertProjectAccess('guest-1', 'proj-1')).rejects.toThrow(
      ForbiddenException,
    );
  });
});
