'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, ApiError } from '@/lib/api-client';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export default function OrganizationSettingsPage() {
  const queryClient = useQueryClient();
  const { activeOrganizationId, setActiveOrganization, setActiveWorkspace } =
    useWorkspaceStore();
  const [orgName, setOrgName] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const { data: orgs = [] } = useQuery({
    queryKey: ['organizations'],
    queryFn: () =>
      apiFetch<{ id: string; name: string; slug: string; role: string }[]>(
        '/organizations',
      ),
  });

  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    try {
      const created = await apiFetch<{
        id: string;
        workspaces: { id: string }[];
      }>('/organizations', {
        method: 'POST',
        body: JSON.stringify({ name: orgName }),
      });
      setActiveOrganization(created.id);
      if (created.workspaces?.[0]) {
        setActiveWorkspace(created.workspaces[0].id);
      }
      setOrgName('');
      setMsg('Organization created');
      queryClient.invalidateQueries({ queryKey: ['organizations'] });
      queryClient.invalidateQueries({ queryKey: ['workspaces'] });
    } catch (err) {
      setMsg(err instanceof ApiError ? err.message : 'Failed to create organization');
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex flex-wrap gap-2 border-b border-border pb-3 text-xs font-medium">
        <Link href="/settings/workspace" className="rounded-lg px-3 py-1.5 text-muted-foreground hover:bg-muted">
          Workspace
        </Link>
        <Link href="/settings/organization" className="rounded-lg bg-primary/10 px-3 py-1.5 text-primary">
          Organization
        </Link>
        <Link href="/settings/profile" className="rounded-lg px-3 py-1.5 text-muted-foreground hover:bg-muted">
          Profile
        </Link>
        <Link href="/settings/billing" className="rounded-lg px-3 py-1.5 text-muted-foreground hover:bg-muted">
          Billing
        </Link>
      </div>

      {msg && (
        <div className="rounded-lg border border-primary/30 bg-primary/10 px-4 py-2 text-xs text-primary">
          {msg}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Your Organizations</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {orgs.map((o) => (
            <div
              key={o.id}
              className="flex items-center justify-between rounded-lg border border-border px-4 py-2.5 text-sm"
            >
              <div>
                <p className="font-medium">{o.name}</p>
                <p className="text-xs text-muted-foreground">
                  /{o.slug} • {o.role}
                </p>
              </div>
              {activeOrganizationId === o.id ? (
                <span className="text-xs font-semibold text-primary">Active</span>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setActiveOrganization(o.id)}
                >
                  Switch
                </Button>
              )}
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Create New Organization</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreateOrg} className="flex gap-2">
            <Input
              required
              value={orgName}
              onChange={(e) => setOrgName(e.target.value)}
              placeholder="Organization name..."
            />
            <Button type="submit">Create</Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
