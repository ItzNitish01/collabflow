import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  InvitationStatus,
  OrganizationRole,
  Permission,
  WorkspaceRole,
} from '@collabflow/shared';
import { randomBytes } from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { EmailService } from '../../common/services/email.service';
import { PermissionsService } from '../permissions/permissions.service';
import { CreateInvitationDto } from './dto/invitations.dto';

@Injectable()
export class InvitationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly permissions: PermissionsService,
    private readonly emailService: EmailService,
    private readonly configService: ConfigService,
  ) {}

  async create(actorId: string, dto: CreateInvitationDto) {
    const { organization } = await this.permissions.assertOrgMember(
      actorId,
      dto.organizationId,
      [Permission.WORKSPACE_INVITE],
    );

    const email = dto.email.toLowerCase().trim();

    // Check if user is already an org member
    const existingUser = await this.prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      const existingMember = await this.prisma.organizationMember.findUnique({
        where: {
          organizationId_userId: {
            organizationId: dto.organizationId,
            userId: existingUser.id,
          },
        },
      });
      if (existingMember) {
        throw new ConflictException('User is already a member of this organization');
      }
    }

    const existingPending = await this.prisma.invitation.findFirst({
      where: {
        organizationId: dto.organizationId,
        email,
        status: InvitationStatus.PENDING,
        expiresAt: { gt: new Date() },
      },
    });
    if (existingPending) {
      throw new ConflictException('A pending invitation already exists for this email');
    }

    const token = randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const invitation = await this.prisma.invitation.create({
      data: {
        organizationId: dto.organizationId,
        workspaceId: dto.workspaceId,
        invitedById: actorId,
        email,
        role: dto.role ?? OrganizationRole.MEMBER,
        token,
        expiresAt,
      },
      include: {
        organization: { select: { id: true, name: true } },
        workspace: { select: { id: true, name: true } },
      },
    });

    const appUrl = this.configService.get<string>('APP_URL', 'http://localhost:3000');
    await this.emailService.sendEmail({
      to: email,
      subject: `You're invited to join ${organization.name} on CollabFlow`,
      html: `<p>You have been invited to join <strong>${organization.name}</strong> as ${invitation.role}.</p><p><a href="${appUrl}/invitations/${token}">Accept Invitation</a></p>`,
      text: `Accept invitation: ${appUrl}/invitations/${token}`,
    });

    return invitation;
  }

  async list(userId: string, organizationId: string) {
    await this.permissions.assertOrgMember(userId, organizationId, [
      Permission.WORKSPACE_INVITE,
    ]);

    return this.prisma.invitation.findMany({
      where: { organizationId },
      include: {
        invitedBy: { select: { id: true, fullName: true, email: true } },
        workspace: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getByToken(token: string) {
    const invitation = await this.prisma.invitation.findUnique({
      where: { token },
      include: {
        organization: { select: { id: true, name: true, slug: true } },
        workspace: { select: { id: true, name: true } },
        invitedBy: { select: { id: true, fullName: true } },
      },
    });
    if (!invitation) throw new NotFoundException('Invitation not found');
    return invitation;
  }

  async accept(userId: string, token: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    const invitation = await this.prisma.invitation.findUnique({ where: { token } });
    if (!invitation) throw new NotFoundException('Invitation not found');

    if (invitation.status !== InvitationStatus.PENDING) {
      throw new BadRequestException(`Invitation is ${invitation.status.toLowerCase()}`);
    }
    if (invitation.expiresAt < new Date()) {
      await this.prisma.invitation.update({
        where: { id: invitation.id },
        data: { status: InvitationStatus.EXPIRED },
      });
      throw new BadRequestException('Invitation has expired');
    }
    if (user.email.toLowerCase() !== invitation.email.toLowerCase()) {
      throw new ForbiddenException('This invitation was sent to a different email address');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.organizationMember.upsert({
        where: {
          organizationId_userId: {
            organizationId: invitation.organizationId,
            userId,
          },
        },
        update: { role: invitation.role },
        create: {
          organizationId: invitation.organizationId,
          userId,
          role: invitation.role,
        },
      });

      if (invitation.workspaceId) {
        await tx.workspaceMember.upsert({
          where: {
            workspaceId_userId: {
              workspaceId: invitation.workspaceId,
              userId,
            },
          },
          update: {},
          create: {
            workspaceId: invitation.workspaceId,
            userId,
            role:
              invitation.role === OrganizationRole.ADMIN ||
              invitation.role === OrganizationRole.OWNER
                ? WorkspaceRole.ADMIN
                : invitation.role === OrganizationRole.GUEST
                  ? WorkspaceRole.GUEST
                  : WorkspaceRole.MEMBER,
          },
        });
      }

      await tx.invitation.update({
        where: { id: invitation.id },
        data: { status: InvitationStatus.ACCEPTED, acceptedAt: new Date() },
      });
    });

    return {
      message: 'Invitation accepted',
      organizationId: invitation.organizationId,
      workspaceId: invitation.workspaceId,
    };
  }

  async reject(userId: string, token: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    const invitation = await this.prisma.invitation.findUnique({ where: { token } });
    if (!invitation || !user) throw new NotFoundException('Invitation not found');
    if (user.email.toLowerCase() !== invitation.email.toLowerCase()) {
      throw new ForbiddenException('Cannot reject another user invitation');
    }

    await this.prisma.invitation.update({
      where: { id: invitation.id },
      data: { status: InvitationStatus.REVOKED },
    });

    return { message: 'Invitation declined' };
  }

  async resend(actorId: string, invitationId: string) {
    const invitation = await this.prisma.invitation.findUnique({
      where: { id: invitationId },
      include: { organization: true },
    });
    if (!invitation) throw new NotFoundException('Invitation not found');

    await this.permissions.assertOrgMember(actorId, invitation.organizationId, [
      Permission.WORKSPACE_INVITE,
    ]);

    const newExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const updated = await this.prisma.invitation.update({
      where: { id: invitationId },
      data: { status: InvitationStatus.PENDING, expiresAt: newExpiresAt },
    });

    const appUrl = this.configService.get<string>('APP_URL', 'http://localhost:3000');
    await this.emailService.sendEmail({
      to: invitation.email,
      subject: `Reminder: Join ${invitation.organization.name} on CollabFlow`,
      html: `<p><a href="${appUrl}/invitations/${invitation.token}">Accept Invitation</a></p>`,
      text: `Accept invitation: ${appUrl}/invitations/${invitation.token}`,
    });

    return updated;
  }

  async revoke(actorId: string, invitationId: string) {
    const invitation = await this.prisma.invitation.findUnique({
      where: { id: invitationId },
    });
    if (!invitation) throw new NotFoundException('Invitation not found');

    await this.permissions.assertOrgMember(actorId, invitation.organizationId, [
      Permission.WORKSPACE_INVITE,
    ]);

    await this.prisma.invitation.update({
      where: { id: invitationId },
      data: { status: InvitationStatus.REVOKED },
    });

    return { message: 'Invitation revoked' };
  }
}
