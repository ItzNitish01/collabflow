'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, ApiError } from '@/lib/api-client';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export default function WorkspaceSettingsPage() {
  const queryClient = useQueryClient();
  const { activeOrganizationId, activeWorkspaceId, setActiveWorkspace } =
    useWorkspaceStore();
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const { data: workspace } = useQuery({
    queryKey: ['workspace-detail', activeWorkspaceId],
    queryFn: () =>
      apiFetch<{ id: string; name: string; description: string | null }>(
        `/workspaces/${activeWorkspaceId}`,
      ),
    enabled: !!activeWorkspaceId,
  });

  const [editName, setEditName] = useState('');

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId) return;
    await apiFetch(`/workspaces/${activeWorkspaceId}`, {
      method: 'PATCH',
      body: JSON.stringify({ name: editName || workspace?.name }),
    });
    setMsg('Workspace updated');
    queryClient.invalidateQueries({ queryKey: ['workspaces'] });
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrganizationId) return;
    setMsg(null);
    try {
      const created = await apiFetch<{ id: string }>('/workspaces', {
        method: 'POST',
        body: JSON.stringify({
          organizationId: activeOrganizationId,
          name: newName,
          description: newDesc,
        }),
      });
      setActiveWorkspace(created.id);
      setNewName('');
      setNewDesc('');
      setMsg('New workspace created and selected');
      queryClient.invalidateQueries({ queryKey: ['workspaces'] });
    } catch (err) {
      setMsg(err instanceof ApiError ? err.message : 'Failed to create workspace');
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex flex-wrap gap-2 border-b border-border pb-3 text-xs font-medium">
        <Link href="/settings/workspace" className="rounded-lg bg-primary/10 px-3 py-1.5 text-primary">
          Workspace
        </Link>
        <Link href="/settings/organization" className="rounded-lg px-3 py-1.5 text-muted-foreground hover:bg-muted">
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

      {workspace && (
        <Card>
          <CardHeader>
            <CardTitle>Active Workspace: {workspace.name}</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleUpdate} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium">Workspace Name</label>
                <Input
                  defaultValue={workspace.name}
                  onChange={(e) => setEditName(e.target.value)}
                />
              </div>
              <Button type="submit" size="sm">
                Save Changes
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Create New Workspace</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreate} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Name</label>
              <Input
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Marketing"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Description</label>
              <Input
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Optional description"
              />
            </div>
            <Button type="submit" size="sm">
              Create Workspace
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
