'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Mail, RefreshCw, Trash2, UserPlus } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api-client';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Avatar } from '@/components/ui/avatar';
import { Modal } from '@/components/ui/modal';
import { LoadingSpinner } from '@/components/ui/empty-state';

interface OrgMember {
  id: string;
  role: string;
  joinedAt: string;
  user: { id: string; fullName: string; email: string; avatarUrl: string | null; jobTitle?: string | null };
}

interface InvitationItem {
  id: string;
  email: string;
  role: string;
  status: string;
  expiresAt: string;
}

export default function TeamPage() {
  const queryClient = useQueryClient();
  const { activeOrganizationId, activeWorkspaceId } = useWorkspaceStore();
  const [inviteOpen, setInviteOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('MEMBER');
  const [error, setError] = useState<string | null>(null);

  const { data: members = [], isLoading } = useQuery({
    queryKey: ['org-members', activeOrganizationId],
    queryFn: () => apiFetch<OrgMember[]>(`/organizations/${activeOrganizationId}/members`),
    enabled: !!activeOrganizationId,
  });

  const { data: invitations = [] } = useQuery({
    queryKey: ['org-invitations', activeOrganizationId],
    queryFn: () =>
      apiFetch<InvitationItem[]>(`/invitations?organizationId=${activeOrganizationId}`),
    enabled: !!activeOrganizationId,
  });

  const sendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrganizationId) return;
    setError(null);
    try {
      await apiFetch('/invitations', {
        method: 'POST',
        body: JSON.stringify({
          organizationId: activeOrganizationId,
          workspaceId: activeWorkspaceId ?? undefined,
          email,
          role,
        }),
      });
      setInviteOpen(false);
      setEmail('');
      queryClient.invalidateQueries({ queryKey: ['org-invitations'] });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to send invitation');
    }
  };

  const updateRole = async (memberId: string, nextRole: string) => {
    if (!activeOrganizationId) return;
    await apiFetch(`/organizations/${activeOrganizationId}/members/${memberId}`, {
      method: 'PATCH',
      body: JSON.stringify({ role: nextRole }),
    });
    queryClient.invalidateQueries({ queryKey: ['org-members'] });
  };

  const resendInvite = async (id: string) => {
    await apiFetch(`/invitations/${id}/resend`, { method: 'POST' });
    queryClient.invalidateQueries({ queryKey: ['org-invitations'] });
  };

  const revokeInvite = async (id: string) => {
    await apiFetch(`/invitations/${id}`, { method: 'DELETE' });
    queryClient.invalidateQueries({ queryKey: ['org-invitations'] });
  };

  if (isLoading) return <LoadingSpinner />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Team & Invitations</h1>
          <p className="text-sm text-muted-foreground">
            Manage organization members, roles, and pending invitations
          </p>
        </div>
        <Button onClick={() => setInviteOpen(true)} className="gap-1.5">
          <UserPlus className="h-4 w-4" /> Invite Member
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Organization Members ({members.length})</CardTitle>
        </CardHeader>
        <CardContent className="divide-y divide-border p-0">
          {members.map((m) => (
            <div key={m.id} className="flex items-center justify-between px-5 py-3.5">
              <div className="flex items-center gap-3">
                <Avatar src={m.user.avatarUrl} name={m.user.fullName} size="md" />
                <div>
                  <p className="text-sm font-medium">{m.user.fullName}</p>
                  <p className="text-xs text-muted-foreground">
                    {m.user.email} {m.user.jobTitle ? `• ${m.user.jobTitle}` : ''}
                  </p>
                </div>
              </div>
              <select
                value={m.role}
                onChange={(e) => updateRole(m.id, e.target.value)}
                className="h-8 rounded-lg border border-input bg-background px-2.5 text-xs font-medium"
              >
                <option value="OWNER">OWNER</option>
                <option value="ADMIN">ADMIN</option>
                <option value="MEMBER">MEMBER</option>
                <option value="GUEST">GUEST</option>
              </select>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Invitations</CardTitle>
        </CardHeader>
        <CardContent className="divide-y divide-border p-0">
          {invitations.length === 0 ? (
            <p className="p-5 text-xs text-muted-foreground">No invitations sent yet.</p>
          ) : (
            invitations.map((inv) => (
              <div key={inv.id} className="flex items-center justify-between px-5 py-3.5">
                <div className="flex items-center gap-3">
                  <Mail className="h-4 w-4 text-muted-foreground" />
                  <div>
                    <p className="text-sm font-medium">{inv.email}</p>
                    <p className="text-xs text-muted-foreground">Role: {inv.role}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={inv.status === 'PENDING' ? 'warning' : 'secondary'}>
                    {inv.status}
                  </Badge>
                  {inv.status === 'PENDING' && (
                    <>
                      <Button size="sm" variant="ghost" onClick={() => resendInvite(inv.id)}>
                        <RefreshCw className="h-3.5 w-3.5" />
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => revokeInvite(inv.id)}>
                        <Trash2 className="h-3.5 w-3.5 text-red-500" />
                      </Button>
                    </>
                  )}
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Modal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Invite Team Member"
      >
        <form onSubmit={sendInvite} className="space-y-4">
          {error && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600">
              {error}
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs font-medium">Email Address</label>
            <Input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="teammate@company.com"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Role</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="h-9 w-full rounded-lg border border-input bg-card px-3 text-sm"
            >
              <option value="ADMIN">Admin</option>
              <option value="MEMBER">Member</option>
              <option value="GUEST">Guest</option>
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setInviteOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Send Invitation</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
