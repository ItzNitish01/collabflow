'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  LogOut,
  Menu,
  Moon,
  Plus,
  Search,
  Settings,
  Sparkles,
  Sun,
  User,
} from 'lucide-react';
import { apiFetch } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth-store';
import { useUIStore } from '@/stores/ui-store';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { formatRelativeTime } from '@/lib/utils';

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
  actionUrl?: string | null;
}

export function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, clearAuth } = useAuthStore();
  const { theme, toggleTheme, setMobileMenuOpen, setSearchOpen, setAiOpen } =
    useUIStore();
  const resetWorkspace = useWorkspaceStore((s) => s.reset);
  const [notifOpen, setNotifOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const { data: unreadData } = useQuery({
    queryKey: ['notifications-unread'],
    queryFn: () => apiFetch<{ unreadCount: number }>('/notifications/unread-count'),
  });

  const { data: notifications } = useQuery({
    queryKey: ['notifications-list'],
    queryFn: () => apiFetch<NotificationItem[]>('/notifications'),
    enabled: notifOpen,
  });

  const handleLogout = async () => {
    await apiFetch('/auth/logout', { method: 'POST' }).catch(() => undefined);
    clearAuth();
    resetWorkspace();
    router.push('/login');
  };

  const markAllRead = async () => {
    await apiFetch('/notifications/read-all', { method: 'PATCH' });
    queryClient.invalidateQueries({ queryKey: ['notifications-unread'] });
    queryClient.invalidateQueries({ queryKey: ['notifications-list'] });
  };

  const segments = pathname.split('/').filter(Boolean);

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-card/85 px-4 backdrop-blur-md">
      {/* Left: Mobile menu + Breadcrumb */}
      <div className="flex items-center gap-3">
        <button
          onClick={() => setMobileMenuOpen(true)}
          className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted lg:hidden"
          aria-label="Open menu"
        >
          <Menu className="h-5 w-5" />
        </button>

        <nav className="hidden items-center gap-1.5 text-xs text-muted-foreground sm:flex">
          <Link href="/dashboard" className="hover:text-foreground">
            CollabFlow
          </Link>
          {segments.map((seg, i) => (
            <span key={seg + i} className="flex items-center gap-1.5">
              <span>/</span>
              <span className="capitalize text-foreground font-medium">
                {seg.length > 20 ? `${seg.slice(0, 8)}...` : seg.replace(/-/g, ' ')}
              </span>
            </span>
          ))}
        </nav>
      </div>

      {/* Right: Search, Quick Create, Notifications, Theme, Profile */}
      <div className="flex items-center gap-2">
        <button
          onClick={() => setSearchOpen(true)}
          className="flex h-8 items-center gap-2 rounded-lg border border-input bg-background px-3 text-xs text-muted-foreground hover:text-foreground"
        >
          <Search className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Search...</span>
          <kbd className="hidden rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium sm:inline">
            Ctrl K
          </kbd>
        </button>

        <Link href="/projects">
          <Button size="sm" className="h-8 gap-1 px-2.5 text-xs">
            <Plus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">New</span>
          </Button>
        </Link>

        <Button
          size="sm"
          variant="outline"
          onClick={() => setAiOpen(true)}
          className="h-8 gap-1.5 px-2.5 text-xs"
          title="Personal AI Assistant"
        >
          <Sparkles className="h-3.5 w-3.5 text-primary" />
          <span className="hidden md:inline">AI Agent</span>
        </Button>

        {/* Notifications */}
        <div className="relative">
          <button
            onClick={() => {
              setNotifOpen((o) => !o);
              setMenuOpen(false);
            }}
            className="relative rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label="Notifications"
          >
            <Bell className="h-4 w-4" />
            {(unreadData?.unreadCount ?? 0) > 0 && (
              <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
                {unreadData!.unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 rounded-xl border border-border bg-card p-3 shadow-xl">
              <div className="flex items-center justify-between border-b border-border pb-2">
                <span className="text-xs font-semibold">Notifications</span>
                <button
                  onClick={markAllRead}
                  className="text-[11px] font-medium text-primary hover:underline"
                >
                  Mark all read
                </button>
              </div>
              <div className="mt-2 max-h-64 space-y-1.5 overflow-y-auto">
                {!notifications?.length ? (
                  <p className="py-6 text-center text-xs text-muted-foreground">
                    You&apos;re all caught up!
                  </p>
                ) : (
                  notifications.slice(0, 6).map((n) => (
                    <Link
                      key={n.id}
                      href={n.actionUrl || '/notifications'}
                      onClick={() => setNotifOpen(false)}
                      className="block rounded-lg p-2 text-xs hover:bg-muted"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-medium">{n.title}</span>
                        {!n.isRead && (
                          <span className="h-2 w-2 rounded-full bg-primary" />
                        )}
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-muted-foreground">
                        {n.message}
                      </p>
                      <span className="mt-1 block text-[10px] text-muted-foreground">
                        {formatRelativeTime(n.createdAt)}
                      </span>
                    </Link>
                  ))
                )}
              </div>
              <Link
                href="/notifications"
                onClick={() => setNotifOpen(false)}
                className="mt-2 block border-t border-border pt-2 text-center text-xs font-medium text-primary hover:underline"
              >
                View all notifications
              </Link>
            </div>
          )}
        </div>

        {/* Theme Toggle */}
        <button
          onClick={toggleTheme}
          className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
          aria-label="Toggle theme"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>

        {/* User Menu */}
        <div className="relative">
          <button
            onClick={() => {
              setMenuOpen((o) => !o);
              setNotifOpen(false);
            }}
            className="flex items-center gap-2 rounded-lg p-1 hover:bg-muted"
          >
            <Avatar src={user?.avatarUrl} name={user?.fullName || 'User'} size="sm" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 mt-2 w-56 rounded-xl border border-border bg-card p-2 shadow-xl">
              <div className="border-b border-border px-2.5 py-2">
                <p className="truncate text-xs font-semibold">{user?.fullName}</p>
                <p className="truncate text-[11px] text-muted-foreground">{user?.email}</p>
              </div>
              <div className="mt-1 space-y-0.5">
                <Link
                  href="/settings/profile"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs hover:bg-muted"
                >
                  <User className="h-3.5 w-3.5" /> Profile Settings
                </Link>
                <Link
                  href="/settings/organization"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs hover:bg-muted"
                >
                  <Settings className="h-3.5 w-3.5" /> Organization Settings
                </Link>
                <button
                  onClick={handleLogout}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-red-600 hover:bg-red-500/10 dark:text-red-400"
                >
                  <LogOut className="h-3.5 w-3.5" /> Sign out
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
