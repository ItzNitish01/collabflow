'use client';

import { use, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Kanban, MessageSquare, Send, Trash2 } from 'lucide-react';
import { WS_EVENTS } from '@collabflow/shared';
import { apiFetch } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth-store';
import { useProjectPresence } from '@/hooks/use-socket';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { LoadingSpinner } from '@/components/ui/empty-state';
import { formatRelativeTime } from '@/lib/utils';

interface ChatMessageItem {
  id: string;
  projectId: string;
  senderId: string;
  content: string;
  createdAt: string;
  sender: {
    id: string;
    fullName: string;
    avatarUrl: string | null;
  };
}

export default function ProjectChatPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: projectId } = use(params);
  const queryClient = useQueryClient();
  const currentUser = useAuthStore((s) => s.user);
  const { socket, onlineUsers } = useProjectPresence(projectId);

  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [typingName, setTypingName] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const { data: project } = useQuery({
    queryKey: ['project', projectId],
    queryFn: () =>
      apiFetch<{ id: string; name: string; key: string }>(`/projects/${projectId}`),
  });

  const { data: messages = [], isLoading } = useQuery({
    queryKey: ['project-chat', projectId],
    queryFn: () => apiFetch<ChatMessageItem[]>(`/projects/${projectId}/chat`),
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  useEffect(() => {
    if (!socket) return;

    const onNewMessage = (msg: ChatMessageItem) => {
      if (msg.projectId !== projectId) return;
      queryClient.setQueryData<ChatMessageItem[]>(
        ['project-chat', projectId],
        (prev = []) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]),
      );
    };

    const onDeleted = (payload: { id: string; projectId: string }) => {
      if (payload.projectId !== projectId) return;
      queryClient.setQueryData<ChatMessageItem[]>(
        ['project-chat', projectId],
        (prev = []) => prev.filter((m) => m.id !== payload.id),
      );
    };

    const onTyping = (payload: {
      projectId: string;
      userId: string;
      fullName: string;
      isTyping: boolean;
    }) => {
      if (payload.projectId === projectId && payload.userId !== currentUser?.id) {
        setTypingName(payload.isTyping ? payload.fullName : null);
      }
    };

    socket.on(WS_EVENTS.CHAT_MESSAGE, onNewMessage);
    socket.on(WS_EVENTS.CHAT_MESSAGE_DELETED, onDeleted);
    socket.on(WS_EVENTS.CHAT_TYPING, onTyping);

    return () => {
      socket.off(WS_EVENTS.CHAT_MESSAGE, onNewMessage);
      socket.off(WS_EVENTS.CHAT_MESSAGE_DELETED, onDeleted);
      socket.off(WS_EVENTS.CHAT_TYPING, onTyping);
    };
  }, [socket, projectId, currentUser?.id, queryClient]);

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || sending) return;
    setSending(true);
    try {
      await apiFetch(`/projects/${projectId}/chat`, {
        method: 'POST',
        body: JSON.stringify({ content: text }),
      });
      setText('');
      socket?.emit(WS_EVENTS.CHAT_TYPING, { projectId, isTyping: false });
      queryClient.invalidateQueries({ queryKey: ['project-chat', projectId] });
    } finally {
      setSending(false);
    }
  };

  const deleteMessage = async (messageId: string) => {
    await apiFetch(`/projects/${projectId}/chat/${messageId}`, {
      method: 'DELETE',
    });
    queryClient.invalidateQueries({ queryKey: ['project-chat', projectId] });
  };

  if (isLoading) return <LoadingSpinner />;

  return (
    <div className="flex h-[calc(100vh-7.5rem)] flex-col space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <MessageSquare className="h-5 w-5 text-primary" />
            <h1 className="text-xl font-bold tracking-tight">
              {project ? `${project.name} — Team Chat` : 'Project Group Chat'}
            </h1>
          </div>
          <p className="text-xs text-muted-foreground">
            Real-time project channel for quick collaboration and updates
          </p>
        </div>

        <div className="flex items-center gap-3">
          {onlineUsers.length > 0 && (
            <div className="flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              <div className="flex -space-x-1.5">
                {onlineUsers.slice(0, 4).map((u) => (
                  <Avatar key={u.userId} src={u.avatarUrl} name={u.fullName} size="xs" />
                ))}
              </div>
              <span className="text-[11px] text-muted-foreground">
                {onlineUsers.length} online
              </span>
            </div>
          )}
          <Link href={`/projects/${projectId}/board`}>
            <Button size="sm" variant="outline" className="gap-1.5">
              <Kanban className="h-3.5 w-3.5" /> Kanban Board
            </Button>
          </Link>
        </div>
      </div>

      {/* Chat Container */}
      <Card className="flex flex-1 flex-col overflow-hidden">
        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center text-muted-foreground">
              <MessageSquare className="mb-2 h-8 w-8 opacity-40" />
              <p className="text-sm font-medium text-foreground">No messages yet</p>
              <p className="text-xs">Say hello to start the project conversation!</p>
            </div>
          ) : (
            messages.map((m) => {
              const isMine = m.senderId === currentUser?.id;
              return (
                <div
                  key={m.id}
                  className={`group flex items-start gap-2.5 ${
                    isMine ? 'flex-row-reverse' : ''
                  }`}
                >
                  <Avatar src={m.sender.avatarUrl} name={m.sender.fullName} size="sm" />
                  <div
                    className={`max-w-[75%] rounded-2xl px-3.5 py-2.5 text-sm ${
                      isMine
                        ? 'bg-primary text-primary-foreground'
                        : 'border border-border bg-muted/40 text-foreground'
                    }`}
                  >
                    <div className="mb-0.5 flex items-center justify-between gap-3 text-[11px] opacity-80">
                      <span className="font-semibold">{m.sender.fullName}</span>
                      <span>{formatRelativeTime(m.createdAt)}</span>
                    </div>
                    <p className="whitespace-pre-wrap break-words">{m.content}</p>
                  </div>
                  {isMine && (
                    <button
                      onClick={() => deleteMessage(m.id)}
                      className="opacity-0 group-hover:opacity-100 rounded p-1 text-muted-foreground hover:text-red-500"
                      title="Delete message"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        {typingName && (
          <div className="px-4 pb-1 text-xs italic text-muted-foreground">
            {typingName} is typing...
          </div>
        )}

        <form onSubmit={sendMessage} className="flex gap-2 border-t border-border p-3">
          <Input
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              socket?.emit(WS_EVENTS.CHAT_TYPING, {
                projectId,
                isTyping: e.target.value.length > 0,
              });
            }}
            placeholder="Message your project team..."
            disabled={sending}
          />
          <Button type="submit" isLoading={sending} className="gap-1.5">
            <Send className="h-4 w-4" /> Send
          </Button>
        </form>
      </Card>
    </div>
  );
}
