'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bot, Send, Sparkles, X } from 'lucide-react';
import { apiFetch } from '@/lib/api-client';
import { useUIStore } from '@/stores/ui-store';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  actionLink?: string;
}

interface BriefingData {
  summary: string;
  counts: {
    open: number;
    overdue: number;
    highPriority: number;
    unreadNotifications: number;
  };
  recommendedFocus: {
    id: string;
    taskKey: string;
    title: string;
    priority: string;
    projectId: string;
  }[];
  provider: string;
}

export function AiAssistantDrawer() {
  const queryClient = useQueryClient();
  const { aiOpen, setAiOpen } = useUIStore();
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Hi! I am your CollabFlow Personal AI. Ask me for your daily briefing, to create a task, or to move a task on your board.',
    },
  ]);

  const { data: briefing } = useQuery({
    queryKey: ['ai-briefing', activeWorkspaceId],
    queryFn: () =>
      apiFetch<BriefingData>(
        `/ai/briefing${activeWorkspaceId ? `?workspaceId=${activeWorkspaceId}` : ''}`,
      ),
    enabled: aiOpen,
  });

  if (!aiOpen) return null;

  const sendMessage = async (textToSend?: string) => {
    const content = (textToSend ?? input).trim();
    if (!content || sending) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: content,
    };
    setMessages((prev) => [...prev, userMsg]);
    if (!textToSend) setInput('');
    setSending(true);

    try {
      const res = await apiFetch<{
        reply: string;
        actionTaken?: {
          type: string;
          projectId?: string;
          taskId?: string;
        };
      }>('/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          message: content,
          workspaceId: activeWorkspaceId ?? undefined,
        }),
      });

      const actionLink =
        res.actionTaken?.projectId && res.actionTaken?.taskId
          ? `/projects/${res.actionTaken.projectId}/board?task=${res.actionTaken.taskId}`
          : undefined;

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.reply,
          actionLink,
        },
      ]);

      if (
        res.actionTaken?.type === 'TASK_CREATED' ||
        res.actionTaken?.type === 'TASK_MOVED'
      ) {
        queryClient.invalidateQueries({ queryKey: ['board'] });
        queryClient.invalidateQueries({ queryKey: ['my-tasks'] });
        queryClient.invalidateQueries({ queryKey: ['my-tasks-page'] });
        queryClient.invalidateQueries({ queryKey: ['ai-briefing'] });
        queryClient.invalidateQueries({ queryKey: ['analytics-overview'] });
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-black/40" onClick={() => setAiOpen(false)} />
      <aside className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-border bg-card shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/15 text-primary">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold">Personal AI Agent</h2>
              <p className="text-[11px] text-muted-foreground">
                {briefing?.provider === 'gemini' ? 'Powered by Gemini' : 'Built-in Smart Assistant'}
              </p>
            </div>
          </div>
          <button
            onClick={() => setAiOpen(false)}
            className="rounded-lg p-1 text-muted-foreground hover:bg-muted"
            aria-label="Close AI Assistant"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Daily Briefing Card */}
        {briefing && (
          <div className="border-b border-border bg-muted/30 p-3.5 text-xs space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-foreground">Daily Briefing</span>
              <div className="flex gap-1.5">
                <Badge variant="secondary">{briefing.counts.open} open</Badge>
                {briefing.counts.overdue > 0 && (
                  <Badge variant="destructive">{briefing.counts.overdue} overdue</Badge>
                )}
              </div>
            </div>
            <p className="text-muted-foreground leading-relaxed">{briefing.summary}</p>
          </div>
        )}

        {/* Messages */}
        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                  m.role === 'user'
                    ? 'bg-primary text-primary-foreground'
                    : 'border border-border bg-muted/50 text-foreground'
                }`}
              >
                {m.role === 'assistant' && (
                  <Bot className="mb-1 inline-block mr-1.5 h-3.5 w-3.5 text-primary" />
                )}
                {m.text}
                {m.actionLink && (
                  <div className="mt-2">
                    <Link
                      href={m.actionLink}
                      onClick={() => setAiOpen(false)}
                      className="font-semibold text-primary underline"
                    >
                      View on Kanban Board →
                    </Link>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Quick Prompts */}
        <div className="flex flex-wrap gap-1.5 border-t border-border px-4 py-2">
          {[
            'Give me my daily briefing',
            'What should I focus on?',
            'Create high task: Review PRs',
          ].map((prompt) => (
            <button
              key={prompt}
              onClick={() => sendMessage(prompt)}
              className="rounded-full border border-border bg-background px-2.5 py-1 text-[11px] text-muted-foreground hover:bg-accent hover:text-accent-foreground"
            >
              {prompt}
            </button>
          ))}
        </div>

        {/* Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="flex gap-2 border-t border-border p-3"
        >
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask AI to manage your tasks..."
            disabled={sending}
          />
          <Button type="submit" size="icon" isLoading={sending}>
            <Send className="h-4 w-4" />
          </Button>
        </form>
      </aside>
    </div>
  );
}
