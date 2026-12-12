import Link from 'next/link';
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Kanban,
  Layers,
  ShieldCheck,
  Users,
  Zap,
} from 'lucide-react';
import { Button } from '@/components/ui/button';

const features = [
  {
    icon: Kanban,
    title: 'Real-Time Kanban Boards',
    description:
      'Smooth drag-and-drop with optimistic UI updates, custom columns, WIP limits, and conflict protection.',
  },
  {
    icon: Zap,
    title: 'Live Team Collaboration',
    description:
      'Instant task sync, live presence indicators, typing indicators, @mentions, and threaded comments.',
  },
  {
    icon: ShieldCheck,
    title: 'Multi-Tenant RBAC',
    description:
      'Strict organization and workspace isolation with Owner, Admin, Member, and Guest permission levels.',
  },
  {
    icon: BarChart3,
    title: 'Live Project Analytics',
    description:
      'Track completion velocity, team workload, overdue tasks, and status distribution in real time.',
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-border/80 bg-background/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
              <Layers className="h-4 w-4" />
            </div>
            <span className="text-lg font-bold tracking-tight">CollabFlow</span>
          </Link>
          <div className="flex items-center gap-3">
            <Link href="/login">
              <Button variant="ghost" size="sm">
                Sign in
              </Button>
            </Link>
            <Link href="/register">
              <Button size="sm">
                Get Started <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="mx-auto max-w-7xl px-4 pb-20 pt-20 text-center sm:px-6 lg:px-8">
        <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-border bg-card px-3.5 py-1 text-xs font-medium text-muted-foreground shadow-sm">
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
          Real-time collaborative project management for modern teams
        </div>
        <h1 className="mx-auto mt-6 max-w-4xl text-4xl font-bold tracking-tight sm:text-6xl">
          Ship projects faster with{' '}
          <span className="text-primary">clarity and speed</span>
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-base text-muted-foreground sm:text-lg">
          CollabFlow combines the structure of Jira, the flow of Linear, and the
          real-time collaboration of Slack into one unified workspace.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link href="/register">
            <Button size="lg" className="gap-2">
              Start Free Workspace <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
          <Link href="/login">
            <Button size="lg" variant="outline">
              Sign in to Demo
            </Button>
          </Link>
        </div>

        {/* Feature Grid */}
        <div className="mt-20 grid gap-6 text-left sm:grid-cols-2 lg:grid-cols-4">
          {features.map((f) => (
            <div
              key={f.title}
              className="rounded-xl border border-border bg-card p-6 shadow-sm transition-shadow hover:shadow-md"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <f.icon className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-base font-semibold">{f.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {f.description}
              </p>
            </div>
          ))}
        </div>

        {/* Trust / Highlights */}
        <div className="mt-16 flex flex-wrap items-center justify-center gap-8 text-sm text-muted-foreground">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-500" /> Optimistic Kanban Sync
          </span>
          <span className="flex items-center gap-2">
            <Users className="h-4 w-4 text-primary" /> Multi-Organization Workspaces
          </span>
          <span className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" /> Enterprise RBAC & Audit Logs
          </span>
        </div>
      </section>
    </div>
  );
}
