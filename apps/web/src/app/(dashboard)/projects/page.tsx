'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FolderKanban, Kanban, MessageSquare, Plus } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api-client';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { EmptyState, LoadingSpinner } from '@/components/ui/empty-state';

interface ProjectItem {
  id: string;
  name: string;
  key: string;
  description: string | null;
  status: string;
  priority: string;
  stats: {
    totalTasks: number;
    completedTasks: number;
    completionPercentage: number;
  };
}

export default function ProjectsPage() {
  const queryClient = useQueryClient();
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [key, setKey] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const { data: projects = [], isLoading } = useQuery({
    queryKey: ['projects', activeWorkspaceId],
    queryFn: () =>
      apiFetch<ProjectItem[]>(
        `/projects${activeWorkspaceId ? `?workspaceId=${activeWorkspaceId}` : ''}`,
      ),
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId) {
      setError('Please select or create a workspace first.');
      return;
    }
    setCreating(true);
    setError(null);
    try {
      await apiFetch('/projects', {
        method: 'POST',
        body: JSON.stringify({
          workspaceId: activeWorkspaceId,
          name,
          key: key.toUpperCase(),
          description,
        }),
      });
      setModalOpen(false);
      setName('');
      setKey('');
      setDescription('');
      queryClient.invalidateQueries({ queryKey: ['projects'] });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create project');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Projects</h1>
          <p className="text-sm text-muted-foreground">
            Manage your workspace projects and Kanban boards
          </p>
        </div>
        <Button onClick={() => setModalOpen(true)} className="gap-1.5">
          <Plus className="h-4 w-4" /> New Project
        </Button>
      </div>

      {isLoading ? (
        <LoadingSpinner />
      ) : projects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No projects yet"
          description="Create your first project to start organizing tasks on a Kanban board."
          action={
            <Button onClick={() => setModalOpen(true)}>
              <Plus className="h-4 w-4" /> Create Project
            </Button>
          }
        />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((p) => (
            <Card key={p.id} className="flex flex-col justify-between">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <span className="rounded bg-primary/10 px-2 py-0.5 font-mono text-xs font-semibold text-primary">
                    {p.key}
                  </span>
                  <Badge variant="outline">{p.status}</Badge>
                </div>
                <CardTitle className="mt-2">
                  <Link href={`/projects/${p.id}`} className="hover:text-primary">
                    {p.name}
                  </Link>
                </CardTitle>
                <p className="line-clamp-2 text-xs text-muted-foreground">
                  {p.description || 'No description provided.'}
                </p>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>
                      {p.stats.completedTasks} / {p.stats.totalTasks} tasks
                    </span>
                    <span>{p.stats.completionPercentage}%</span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${p.stats.completionPercentage}%` }}
                    />
                  </div>
                </div>
                <div className="flex gap-2">
                  <Link href={`/projects/${p.id}/board`} className="flex-1">
                    <Button size="sm" className="w-full gap-1.5">
                      <Kanban className="h-3.5 w-3.5" /> Board
                    </Button>
                  </Link>
                  <Link href={`/projects/${p.id}/chat`}>
                    <Button size="sm" variant="outline" title="Project Group Chat">
                      <MessageSquare className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                  <Link href={`/projects/${p.id}`}>
                    <Button size="sm" variant="outline">
                      Overview
                    </Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Create New Project"
        description="A default Kanban board with 5 columns will be created automatically."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          {error && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600">
              {error}
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs font-medium">Project Name</label>
            <Input
              required
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (!key) {
                  setKey(
                    e.target.value
                      .replace(/[^a-zA-Z0-9]/g, '')
                      .toUpperCase()
                      .slice(0, 4),
                  );
                }
              }}
              placeholder="e.g. Mobile App v2"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Project Key (2-10 uppercase chars)</label>
            <Input
              required
              value={key}
              onChange={(e) => setKey(e.target.value.toUpperCase())}
              placeholder="MOB"
              maxLength={10}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Description</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              className="w-full rounded-lg border border-input bg-card px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              placeholder="What is this project about?"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={creating}>
              Create Project
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
