'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { CheckSquare, Search } from 'lucide-react';
import { apiFetch } from '@/lib/api-client';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { EmptyState, LoadingSpinner } from '@/components/ui/empty-state';

interface TaskItem {
  id: string;
  taskKey: string;
  title: string;
  status: string;
  priority: string;
  dueDate: string | null;
  projectId: string;
  project: { id: string; name: string };
}

export default function MyTasksPage() {
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const [search, setSearch] = useState('');
  const [priority, setPriority] = useState('');

  const { data: tasks = [], isLoading } = useQuery({
    queryKey: ['my-tasks-page', activeWorkspaceId, search, priority],
    queryFn: () => {
      const params = new URLSearchParams({ assignedToMe: 'true' });
      if (activeWorkspaceId) params.set('workspaceId', activeWorkspaceId);
      if (search) params.set('search', search);
      if (priority) params.set('priority', priority);
      return apiFetch<TaskItem[]>(`/tasks?${params.toString()}`);
    },
  });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">My Tasks</h1>
        <p className="text-sm text-muted-foreground">
          All tasks assigned to you across your workspace
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by title or key..."
            className="pl-9"
          />
        </div>
        <select
          value={priority}
          onChange={(e) => setPriority(e.target.value)}
          className="h-9 rounded-lg border border-input bg-card px-3 text-sm"
        >
          <option value="">All Priorities</option>
          <option value="LOW">Low</option>
          <option value="MEDIUM">Medium</option>
          <option value="HIGH">High</option>
          <option value="URGENT">Urgent</option>
        </select>
      </div>

      {isLoading ? (
        <LoadingSpinner />
      ) : tasks.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title="No matching tasks"
          description="You have no tasks matching the current filters."
        />
      ) : (
        <Card>
          <CardContent className="divide-y divide-border p-0">
            {tasks.map((task) => (
              <Link
                key={task.id}
                href={`/projects/${task.projectId}/board?task=${task.id}`}
                className="flex items-center justify-between px-5 py-3.5 hover:bg-muted/40"
              >
                <div className="min-w-0 pr-4">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-muted-foreground">
                      {task.taskKey}
                    </span>
                    <span className="truncate text-sm font-medium">{task.title}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {task.project.name}
                    {task.dueDate
                      ? ` • Due ${new Date(task.dueDate).toLocaleDateString()}`
                      : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Badge
                    variant={
                      task.priority === 'URGENT'
                        ? 'destructive'
                        : task.priority === 'HIGH'
                          ? 'warning'
                          : 'secondary'
                    }
                  >
                    {task.priority}
                  </Badge>
                  <Badge variant="outline">{task.status}</Badge>
                </div>
              </Link>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
