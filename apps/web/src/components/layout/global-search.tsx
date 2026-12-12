'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { FolderKanban, CheckSquare, Layers, Users, Search } from 'lucide-react';
import { apiFetch } from '@/lib/api-client';
import { useUIStore } from '@/stores/ui-store';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';

interface SearchResults {
  projects: { id: string; name: string; key: string; status: string }[];
  tasks: { id: string; taskKey: string; title: string; projectId: string; status: string }[];
  workspaces: { id: string; name: string; slug: string }[];
  members: { id: string; fullName: string; email: string }[];
}

export function GlobalSearchModal() {
  const router = useRouter();
  const { searchOpen, setSearchOpen } = useUIStore();
  const [query, setQuery] = useState('');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(!searchOpen);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [searchOpen, setSearchOpen]);

  const { data, isFetching } = useQuery({
    queryKey: ['global-search', query],
    queryFn: () => apiFetch<SearchResults>(`/search?q=${encodeURIComponent(query)}`),
    enabled: searchOpen && query.trim().length >= 2,
  });

  const navigate = (path: string) => {
    setSearchOpen(false);
    setQuery('');
    router.push(path);
  };

  const hasResults =
    data &&
    (data.tasks.length > 0 ||
      data.projects.length > 0 ||
      data.workspaces.length > 0 ||
      data.members.length > 0);

  return (
    <Modal
      open={searchOpen}
      onClose={() => setSearchOpen(false)}
      title="Search CollabFlow"
      className="max-w-xl"
    >
      <div className="relative">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search tasks, projects, workspaces, or members..."
          className="pl-9"
        />
      </div>

      <div className="mt-4 max-h-80 space-y-4 overflow-y-auto">
        {query.trim().length < 2 && (
          <p className="py-6 text-center text-xs text-muted-foreground">
            Type at least 2 characters to search across your workspaces.
          </p>
        )}

        {isFetching && (
          <p className="py-6 text-center text-xs text-muted-foreground">Searching...</p>
        )}

        {!isFetching && query.trim().length >= 2 && !hasResults && (
          <p className="py-6 text-center text-xs text-muted-foreground">
            No matching results found for &ldquo;{query}&rdquo;.
          </p>
        )}

        {data?.tasks && data.tasks.length > 0 && (
          <div>
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Tasks
            </p>
            <div className="space-y-1">
              {data.tasks.map((t) => (
                <button
                  key={t.id}
                  onClick={() => navigate(`/projects/${t.projectId}/board?task=${t.id}`)}
                  className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm hover:bg-accent"
                >
                  <span className="flex items-center gap-2 truncate">
                    <CheckSquare className="h-4 w-4 shrink-0 text-primary" />
                    <span className="font-mono text-xs text-muted-foreground">
                      {t.taskKey}
                    </span>
                    <span className="truncate">{t.title}</span>
                  </span>
                  <span className="ml-2 shrink-0 text-xs text-muted-foreground">
                    {t.status}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {data?.projects && data.projects.length > 0 && (
          <div>
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Projects
            </p>
            <div className="space-y-1">
              {data.projects.map((p) => (
                <button
                  key={p.id}
                  onClick={() => navigate(`/projects/${p.id}`)}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-accent"
                >
                  <FolderKanban className="h-4 w-4 text-primary" />
                  <span className="font-mono text-xs text-muted-foreground">{p.key}</span>
                  <span>{p.name}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {data?.workspaces && data.workspaces.length > 0 && (
          <div>
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Workspaces
            </p>
            <div className="space-y-1">
              {data.workspaces.map((w) => (
                <button
                  key={w.id}
                  onClick={() => navigate('/projects')}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-accent"
                >
                  <Layers className="h-4 w-4 text-primary" />
                  <span>{w.name}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {data?.members && data.members.length > 0 && (
          <div>
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Members
            </p>
            <div className="space-y-1">
              {data.members.map((m) => (
                <button
                  key={m.id}
                  onClick={() => navigate('/team')}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-accent"
                >
                  <Users className="h-4 w-4 text-primary" />
                  <span>{m.fullName}</span>
                  <span className="text-xs text-muted-foreground">{m.email}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
