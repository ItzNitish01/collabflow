'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api-client';
import { AuthUser, useAuthStore } from '@/stores/auth-store';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { Sidebar } from '@/components/layout/sidebar';
import { Header } from '@/components/layout/header';
import { GlobalSearchModal } from '@/components/layout/global-search';
import { AiAssistantDrawer } from '@/components/ai/ai-assistant-drawer';
import { LoadingSpinner } from '@/components/ui/empty-state';

interface WorkspaceItem {
  id: string;
  name: string;
  organizationId: string;
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const { setUser, clearAuth } = useAuthStore();
  const { activeWorkspaceId, setActiveWorkspace, setActiveOrganization } =
    useWorkspaceStore();

  const {
    data: me,
    isLoading: loadingUser,
    isError,
  } = useQuery({
    queryKey: ['auth-me'],
    queryFn: () => apiFetch<AuthUser>('/auth/me'),
    retry: false,
  });

  const { data: workspaces = [] } = useQuery({
    queryKey: ['workspaces'],
    queryFn: () => apiFetch<WorkspaceItem[]>('/workspaces'),
    enabled: !!me,
  });

  useEffect(() => {
    if (me) setUser(me);
  }, [me, setUser]);

  useEffect(() => {
    if (isError) {
      clearAuth();
      router.replace('/login');
    }
  }, [isError, clearAuth, router]);

  useEffect(() => {
    if (workspaces.length > 0 && !activeWorkspaceId) {
      setActiveWorkspace(workspaces[0].id);
      setActiveOrganization(workspaces[0].organizationId);
    }
  }, [workspaces, activeWorkspaceId, setActiveWorkspace, setActiveOrganization]);

  if (loadingUser || !me) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <LoadingSpinner />
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <Sidebar workspaces={workspaces} />
      <div className="flex flex-1 flex-col overflow-hidden">
        <Header />
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">{children}</main>
      </div>
      <GlobalSearchModal />
      <AiAssistantDrawer />
    </div>
  );
}
