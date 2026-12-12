import { Injectable } from '@nestjs/common';
import { Permission, SubscriptionPlan } from '@collabflow/shared';
import { PLAN_LIMITS } from '@collabflow/config';
import { PrismaService } from '../../prisma/prisma.service';
import { PermissionsService } from '../permissions/permissions.service';

@Injectable()
export class BillingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly permissions: PermissionsService,
  ) {}

  async getBillingOverview(userId: string, organizationId: string) {
    await this.permissions.assertOrgMember(userId, organizationId);

    const [subscription, workspacesCount, projectsCount, membersCount] =
      await Promise.all([
        this.prisma.subscription.findUnique({ where: { organizationId } }),
        this.prisma.workspace.count({ where: { organizationId, deletedAt: null } }),
        this.prisma.project.count({
          where: { workspace: { organizationId }, deletedAt: null },
        }),
        this.prisma.organizationMember.count({ where: { organizationId } }),
      ]);

    const plan = (subscription?.plan ?? SubscriptionPlan.FREE) as SubscriptionPlan;

    return {
      subscription,
      plan,
      limits: PLAN_LIMITS[plan],
      usage: {
        workspaces: workspacesCount,
        projects: projectsCount,
        members: membersCount,
      },
    };
  }

  async changePlan(userId: string, organizationId: string, plan: SubscriptionPlan) {
    await this.permissions.assertOrgMember(userId, organizationId, [
      Permission.ORG_BILLING,
    ]);

    const updated = await this.prisma.subscription.upsert({
      where: { organizationId },
      update: {
        plan,
        currentPeriodStart: new Date(),
        currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
      create: {
        organizationId,
        plan,
        currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
    });

    await this.prisma.auditLog.create({
      data: {
        organizationId,
        actorId: userId,
        action: 'SUBSCRIPTION_PLAN_CHANGED',
        targetType: 'SUBSCRIPTION',
        targetId: updated.id,
        details: { plan },
      },
    });

    return {
      subscription: updated,
      limits: PLAN_LIMITS[plan],
    };
  }
}
