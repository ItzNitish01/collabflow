'use client';

import { useQuery } from '@tanstack/react-query';
import { Activity } from 'lucide-react';
import { apiFetch } from '@/lib/api-client';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { Card, CardContent } from '@/components/ui/card';
import { Avatar } from '@/components/ui/avatar';
import { EmptyState, LoadingSpinner } from '@/components/ui/empty-state';
import { formatRelativeTime } from '@/lib/utils';

interface ActivityItem {
  id: string;
  action: string;
  createdAt: string;
  actor: { fullName: string; avatarUrl: string | null };
  project?: { name: string; key: string } | null;
  task?: { taskKey: string; title: string } | null;
}

export default function ActivityPage() {
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);

  const { data: logs = [], isLoading } = useQuery({
    queryKey: ['activity-page', activeWorkspaceId],
    queryFn: () =>
      apiFetch<ActivityItem[]>(
        `/activity${activeWorkspaceId ? `?workspaceId=${activeWorkspaceId}` : ''}`,
      ),
  });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Activity Feed</h1>
        <p className="text-sm text-muted-foreground">
          Chronological audit trail of actions across your workspace
        </p>
      </div>

      {isLoading ? (
        <LoadingSpinner />
      ) : logs.length === 0 ? (
        <EmptyState
          icon={Activity}
          title="No activity recorded yet"
          description="Actions such as creating projects, moving tasks, and adding comments appear here."
        />
      ) : (
        <Card>
          <CardContent className="divide-y divide-border p-0">
            {logs.map((log) => (
              <div key={log.id} className="flex items-center justify-between px-5 py-3.5">
                <div className="flex items-center gap-3">
                  <Avatar src={log.actor.avatarUrl} name={log.actor.fullName} size="sm" />
                  <div className="text-sm">
                    <span className="font-medium">{log.actor.fullName}</span>{' '}
                    <span className="text-muted-foreground">
                      {log.action.toLowerCase().replace(/_/g, ' ')}
                    </span>{' '}
                    {log.task && (
                      <span className="font-mono text-xs text-primary">
                        {log.task.taskKey} ({log.task.title})
                      </span>
                    )}
                    {!log.task && log.project && (
                      <span className="font-medium text-primary">{log.project.name}</span>
                    )}
                  </div>
                </div>
                <span className="text-xs text-muted-foreground">
                  {formatRelativeTime(log.createdAt)}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
