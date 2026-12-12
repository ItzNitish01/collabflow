'use client';

import { use, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Layers, XCircle } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { LoadingSpinner } from '@/components/ui/empty-state';

interface InvitationPreview {
  id: string;
  email: string;
  role: string;
  status: string;
  organization: { id: string; name: string };
  workspace?: { id: string; name: string } | null;
  invitedBy: { fullName: string };
}

export default function AcceptInvitationPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = use(params);
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const { data: invitation, isLoading } = useQuery({
    queryKey: ['invitation-preview', token],
    queryFn: () => apiFetch<InvitationPreview>(`/invitations/${token}/preview`),
  });

  const handleAccept = async () => {
    setSubmitting(true);
    setError(null);
    try {
      await apiFetch(`/invitations/${token}/accept`, { method: 'POST' });
      router.push('/dashboard');
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Please sign in with the invited email address to accept.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleReject = async () => {
    setSubmitting(true);
    try {
      await apiFetch(`/invitations/${token}/reject`, { method: 'POST' });
      router.push('/dashboard');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to decline');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4">
      <Link href="/" className="mb-6 flex items-center gap-2">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <Layers className="h-5 w-5" />
        </div>
        <span className="text-xl font-bold">CollabFlow</span>
      </Link>

      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-7 shadow-sm">
        {isLoading ? (
          <LoadingSpinner />
        ) : !invitation ? (
          <div className="text-center">
            <XCircle className="mx-auto h-10 w-10 text-destructive" />
            <h1 className="mt-3 text-lg font-semibold">Invitation not found</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              This invitation link is invalid or has been removed.
            </p>
          </div>
        ) : (
          <div>
            <h1 className="text-xl font-semibold">You&apos;re invited!</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              <strong>{invitation.invitedBy.fullName}</strong> invited{' '}
              <strong>{invitation.email}</strong> to join{' '}
              <strong>{invitation.organization.name}</strong> as{' '}
              <span className="font-medium text-foreground">{invitation.role}</span>.
            </p>

            {error && (
              <div className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-600">
                {error}
                <div className="mt-2">
                  <Link href="/login" className="font-semibold underline">
                    Sign in first
                  </Link>
                </div>
              </div>
            )}

            <div className="mt-6 flex gap-3">
              <Button onClick={handleAccept} isLoading={submitting} className="flex-1">
                <CheckCircle2 className="h-4 w-4" /> Accept
              </Button>
              <Button
                variant="outline"
                onClick={handleReject}
                disabled={submitting}
                className="flex-1"
              >
                Decline
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
