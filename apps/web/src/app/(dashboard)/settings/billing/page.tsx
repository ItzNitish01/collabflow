'use client';

import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import { apiFetch } from '@/lib/api-client';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { LoadingSpinner } from '@/components/ui/empty-state';

interface BillingOverview {
  plan: 'FREE' | 'PRO' | 'BUSINESS';
  limits: {
    maxWorkspaces: number;
    maxProjects: number;
    maxMembers: number;
    maxStorageMb: number;
  };
  usage: {
    workspaces: number;
    projects: number;
    members: number;
  };
}

const PLANS = [
  {
    id: 'FREE',
    name: 'Free',
    price: '$0',
    features: ['Up to 2 workspaces', 'Up to 5 projects', 'Up to 5 members'],
  },
  {
    id: 'PRO',
    name: 'Pro',
    price: '$12 / user',
    features: ['Up to 10 workspaces', 'Up to 50 projects', 'Advanced analytics'],
  },
  {
    id: 'BUSINESS',
    name: 'Business',
    price: '$29 / user',
    features: ['Up to 100 workspaces', 'Unlimited projects', 'Custom RBAC & audit logs'],
  },
] as const;

export default function BillingSettingsPage() {
  const queryClient = useQueryClient();
  const activeOrganizationId = useWorkspaceStore((s) => s.activeOrganizationId);

  const { data, isLoading } = useQuery({
    queryKey: ['billing', activeOrganizationId],
    queryFn: () => apiFetch<BillingOverview>(`/billing/${activeOrganizationId}`),
    enabled: !!activeOrganizationId,
  });

  const switchPlan = async (plan: string) => {
    if (!activeOrganizationId) return;
    await apiFetch(`/billing/${activeOrganizationId}/plan`, {
      method: 'PATCH',
      body: JSON.stringify({ plan }),
    });
    queryClient.invalidateQueries({ queryKey: ['billing'] });
  };

  if (isLoading || !data) return <LoadingSpinner />;

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-wrap gap-2 border-b border-border pb-3 text-xs font-medium">
        <Link href="/settings/workspace" className="rounded-lg px-3 py-1.5 text-muted-foreground hover:bg-muted">
          Workspace
        </Link>
        <Link href="/settings/organization" className="rounded-lg px-3 py-1.5 text-muted-foreground hover:bg-muted">
          Organization
        </Link>
        <Link href="/settings/profile" className="rounded-lg px-3 py-1.5 text-muted-foreground hover:bg-muted">
          Profile
        </Link>
        <Link href="/settings/billing" className="rounded-lg bg-primary/10 px-3 py-1.5 text-primary">
          Billing
        </Link>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Current Usage</CardTitle>
          <Badge>{data.plan} PLAN</Badge>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3 text-sm">
          <div>
            <p className="text-xs text-muted-foreground">Workspaces</p>
            <p className="font-semibold">
              {data.usage.workspaces} / {data.limits.maxWorkspaces}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Projects</p>
            <p className="font-semibold">
              {data.usage.projects} / {data.limits.maxProjects}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Members</p>
            <p className="font-semibold">
              {data.usage.members} / {data.limits.maxMembers}
            </p>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-5 sm:grid-cols-3">
        {PLANS.map((p) => {
          const isCurrent = data.plan === p.id;
          return (
            <Card key={p.id} className={isCurrent ? 'border-primary ring-1 ring-primary' : ''}>
              <CardHeader>
                <CardTitle>{p.name}</CardTitle>
                <p className="text-2xl font-bold">{p.price}</p>
              </CardHeader>
              <CardContent className="space-y-4">
                <ul className="space-y-2 text-xs text-muted-foreground">
                  {p.features.map((f) => (
                    <li key={f} className="flex items-center gap-2">
                      <Check className="h-3.5 w-3.5 text-emerald-500" /> {f}
                    </li>
                  ))}
                </ul>
                <Button
                  className="w-full"
                  variant={isCurrent ? 'outline' : 'default'}
                  disabled={isCurrent}
                  onClick={() => switchPlan(p.id)}
                >
                  {isCurrent ? 'Current Plan' : `Switch to ${p.name}`}
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
