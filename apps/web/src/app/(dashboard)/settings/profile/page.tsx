'use client';

import { useState } from 'react';
import Link from 'next/link';
import { apiFetch, ApiError } from '@/lib/api-client';
import { AuthUser, useAuthStore } from '@/stores/auth-store';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar } from '@/components/ui/avatar';

export default function ProfileSettingsPage() {
  const { user, setUser } = useAuthStore();
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [jobTitle, setJobTitle] = useState(user?.jobTitle || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const updated = await apiFetch<AuthUser>('/users/me', {
      method: 'PATCH',
      body: JSON.stringify({ fullName, jobTitle, bio }),
    });
    setUser(updated);
    setMsg('Profile updated');
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    try {
      await apiFetch('/users/me/password', {
        method: 'PATCH',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setMsg('Password updated successfully');
    } catch (err) {
      setMsg(err instanceof ApiError ? err.message : 'Password update failed');
    }
  };

  const uploadAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const formData = new FormData();
    formData.append('file', file);
    const updated = await apiFetch<AuthUser>('/users/me/avatar', {
      method: 'POST',
      body: formData,
    });
    setUser(updated);
    setMsg('Avatar updated');
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex flex-wrap gap-2 border-b border-border pb-3 text-xs font-medium">
        <Link href="/settings/workspace" className="rounded-lg px-3 py-1.5 text-muted-foreground hover:bg-muted">
          Workspace
        </Link>
        <Link href="/settings/organization" className="rounded-lg px-3 py-1.5 text-muted-foreground hover:bg-muted">
          Organization
        </Link>
        <Link href="/settings/profile" className="rounded-lg bg-primary/10 px-3 py-1.5 text-primary">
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
          <CardTitle>Profile Information</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-4">
            <Avatar src={user?.avatarUrl} name={user?.fullName || 'User'} size="lg" />
            <label className="cursor-pointer rounded-lg border border-input px-3 py-1.5 text-xs font-medium hover:bg-muted">
              Change Avatar
              <input type="file" accept="image/*" className="hidden" onChange={uploadAvatar} />
            </label>
          </div>

          <form onSubmit={saveProfile} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Full Name</label>
              <Input value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Job Title</label>
              <Input value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Bio</label>
              <Input value={bio} onChange={(e) => setBio(e.target.value)} />
            </div>
            <Button type="submit" size="sm">
              Save Profile
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Update Password</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={changePassword} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Current Password</label>
              <Input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">New Password</label>
              <Input
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>
            <Button type="submit" size="sm">
              Update Password
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
