'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  FolderKanban,
  Plus,
  Users,
} from 'lucide-react';
import { apiFetch } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth-store';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { EmptyState, LoadingSpinner } from '@/components/ui/empty-state';
import { formatRelativeTime } from '@/lib/utils';

interface AnalyticsOverview {
  summary: {
    totalProjects: number;
    activeProjects: number;
    completedProjects: number;
    totalTasks: number;
    completedTasks: number;
    pendingTasks: number;
    overdueTasks: number;
  };
  projectProgress: {
    id: string;
    name: string;
    key: string;
    total: number;
    completed: number;
    percentage: number;
  }[];
}

interface TaskItem {
  id: string;
  taskKey: string;
  title: string;
  status: string;
  priority: string;
  dueDate: string | null;
  projectId: string;
  project: { id: string; name: string; key: string };
}

interface ActivityItem {
  id: string;
  action: string;
  createdAt: string;
  actor: { fullName: string };
  project?: { name: string } | null;
  task?: { taskKey: string; title: string } | null;
}

export default function DashboardPage() {
  const user = useAuthStore((s) => s.user);
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);

  const { data: overview, isLoading: loadingOverview } = useQuery({
    queryKey: ['analytics-overview', activeWorkspaceId],
    queryFn: () =>
      apiFetch<AnalyticsOverview>(
        `/analytics/overview${activeWorkspaceId ? `?workspaceId=${activeWorkspaceId}` : ''}`,
      ),
  });

  const { data: myTasks = [] } = useQuery({
    queryKey: ['my-tasks', activeWorkspaceId],
    queryFn: () =>
      apiFetch<TaskItem[]>(
        `/tasks?assignedToMe=true${activeWorkspaceId ? `&workspaceId=${activeWorkspaceId}` : ''}`,
      ),
  });

  const { data: activity = [] } = useQuery({
    queryKey: ['activity-feed', activeWorkspaceId],
    queryFn: () =>
      apiFetch<ActivityItem[]>(
        `/activity${activeWorkspaceId ? `?workspaceId=${activeWorkspaceId}` : ''}`,
      ),
  });

  if (loadingOverview) return <LoadingSpinner />;

  const stats = [
    {
      label: 'Active Projects',
      value: overview?.summary.activeProjects ?? 0,
      icon: FolderKanban,
      color: 'text-indigo-500',
    },
    {
      label: 'Assigned to Me',
      value: myTasks.length,
      icon: Clock,
      color: 'text-amber-500',
    },
    {
      label: 'Completed Tasks',
      value: overview?.summary.completedTasks ?? 0,
      icon: CheckCircle2,
      color: 'text-emerald-500',
    },
    {
      label: 'Overdue Tasks',
      value: overview?.summary.overdueTasks ?? 0,
      icon: AlertCircle,
      color: 'text-red-500',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header & Quick Actions */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Welcome back, {user?.fullName.split(' ')[0]}
          </h1>
          <p className="text-sm text-muted-foreground">
            Here&apos;s what&apos;s happening across your workspace today.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/projects">
            <Button size="sm" className="gap-1.5">
              <Plus className="h-4 w-4" /> New Project
            </Button>
          </Link>
          <Link href="/team">
            <Button size="sm" variant="outline" className="gap-1.5">
              <Users className="h-4 w-4" /> Invite Member
            </Button>
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label}>
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-medium text-muted-foreground">{s.label}</p>
                <p className="mt-1 text-2xl font-bold">{s.value}</p>
              </div>
              <div className={`rounded-xl bg-muted p-2.5 ${s.color}`}>
                <s.icon className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* My Tasks */}
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>My Tasks</CardTitle>
            <Link
              href="/my-tasks"
              className="flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              View all <ArrowRight className="h-3 w-3" />
            </Link>
          </CardHeader>
          <CardContent>
            {myTasks.length === 0 ? (
              <EmptyState
                title="No tasks assigned"
                description="Tasks assigned to you will appear here."
              />
            ) : (
              <div className="divide-y divide-border">
                {myTasks.slice(0, 6).map((task) => (
                  <Link
                    key={task.id}
                    href={`/projects/${task.projectId}/board?task=${task.id}`}
                    className="flex items-center justify-between py-3 transition-colors hover:bg-muted/40 px-2 rounded-lg"
                  >
                    <div className="min-w-0 pr-4">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs text-muted-foreground">
                          {task.taskKey}
                        </span>
                        <span className="truncate text-sm font-medium">{task.title}</span>
                      </div>
                      <span className="text-xs text-muted-foreground">
                        {task.project.name}
                      </span>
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
              </div>
            )}
          </CardContent>
        </Card>

        {/* Project Progress & Recent Activity */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Project Progress</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {!overview?.projectProgress.length ? (
                <p className="text-xs text-muted-foreground">No projects yet.</p>
              ) : (
                overview.projectProgress.slice(0, 4).map((p) => (
                  <Link key={p.id} href={`/projects/${p.id}/board`} className="block group">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium group-hover:text-primary">
                        {p.name}
                      </span>
                      <span className="text-muted-foreground">{p.percentage}%</span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary transition-all"
                        style={{ width: `${p.percentage}%` }}
                      />
                    </div>
                  </Link>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Recent Activity</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {activity.length === 0 ? (
                <p className="text-xs text-muted-foreground">No recent activity.</p>
              ) : (
                activity.slice(0, 5).map((a) => (
                  <div key={a.id} className="text-xs">
                    <p>
                      <span className="font-medium">{a.actor.fullName}</span>{' '}
                      <span className="text-muted-foreground">
                        {a.action.toLowerCase().replace(/_/g, ' ')}
                      </span>{' '}
                      {a.task && (
                        <span className="font-mono text-primary">{a.task.taskKey}</span>
                      )}
                    </p>
                    <span className="text-[11px] text-muted-foreground">
                      {formatRelativeTime(a.createdAt)}
                    </span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
