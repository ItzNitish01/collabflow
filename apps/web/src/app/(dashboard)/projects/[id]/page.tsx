'use client';

import { use } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Kanban, MessageSquare, Users } from 'lucide-react';
import { apiFetch } from '@/lib/api-client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar } from '@/components/ui/avatar';
import { LoadingSpinner } from '@/components/ui/empty-state';

interface ProjectDetails {
  id: string;
  name: string;
  key: string;
  description: string | null;
  status: string;
  priority: string;
  startDate: string | null;
  dueDate: string | null;
  stats: { totalTasks: number; completedTasks: number; completionPercentage: number };
  members: { id: string; role: string; user: { id: string; fullName: string; email: string; avatarUrl: string | null } }[];
}

export default function ProjectOverviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);

  const { data: project, isLoading } = useQuery({
    queryKey: ['project', id],
    queryFn: () => apiFetch<ProjectDetails>(`/projects/${id}`),
  });

  if (isLoading || !project) return <LoadingSpinner />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="rounded bg-primary/10 px-2 py-0.5 font-mono text-xs font-semibold text-primary">
              {project.key}
            </span>
            <Badge variant="outline">{project.status}</Badge>
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight">{project.name}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {project.description || 'No project description.'}
          </p>
        </div>
        <div className="flex gap-2">
          <Link href={`/projects/${project.id}/chat`}>
            <Button variant="outline" className="gap-2">
              <MessageSquare className="h-4 w-4" /> Group Chat
            </Button>
          </Link>
          <Link href={`/projects/${project.id}/board`}>
            <Button className="gap-2">
              <Kanban className="h-4 w-4" /> Open Kanban Board
            </Button>
          </Link>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="p-5">
            <p className="text-xs text-muted-foreground">Total Tasks</p>
            <p className="mt-1 text-2xl font-bold">{project.stats.totalTasks}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs text-muted-foreground">Completed Tasks</p>
            <p className="mt-1 text-2xl font-bold">{project.stats.completedTasks}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs text-muted-foreground">Completion</p>
            <p className="mt-1 text-2xl font-bold">{project.stats.completionPercentage}%</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center gap-2">
          <Users className="h-4 w-4 text-muted-foreground" />
          <CardTitle>Project Members ({project.members.length})</CardTitle>
        </CardHeader>
        <CardContent className="divide-y divide-border">
          {project.members.map((m) => (
            <div key={m.id} className="flex items-center justify-between py-3">
              <div className="flex items-center gap-3">
                <Avatar src={m.user.avatarUrl} name={m.user.fullName} size="sm" />
                <div>
                  <p className="text-sm font-medium">{m.user.fullName}</p>
                  <p className="text-xs text-muted-foreground">{m.user.email}</p>
                </div>
              </div>
              <Badge variant="secondary">{m.role}</Badge>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
