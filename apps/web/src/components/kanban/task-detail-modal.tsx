'use client';

import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckSquare,
  Download,
  MessageSquare,
  Paperclip,
  Plus,
  Send,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { WS_EVENTS } from '@collabflow/shared';
import { Socket } from 'socket.io-client';
import { apiFetch, ApiError } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth-store';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Avatar } from '@/components/ui/avatar';
import { LoadingSpinner } from '@/components/ui/empty-state';
import { formatBytes, formatRelativeTime } from '@/lib/utils';

interface TaskDetail {
  id: string;
  taskKey: string;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  version: number;
  dueDate: string | null;
  projectId: string;
  assignees: { user: { id: string; fullName: string; avatarUrl: string | null } }[];
  subtasks: { id: string; title: string; isCompleted: boolean }[];
  attachments: {
    id: string;
    originalName: string;
    sizeBytes: number;
    createdAt: string;
    uploader: { fullName: string };
  }[];
}

interface CommentItem {
  id: string;
  content: string;
  createdAt: string;
  authorId: string;
  author: { id: string; fullName: string; avatarUrl: string | null };
}

export function TaskDetailModal({
  taskId,
  projectId,
  socket,
  onClose,
}: {
  taskId: string | null;
  projectId: string;
  socket: Socket | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const currentUser = useAuthStore((s) => s.user);
  const [tab, setTab] = useState<'details' | 'comments' | 'attachments'>('details');
  const [commentText, setCommentText] = useState('');
  const [subtaskTitle, setSubtaskTitle] = useState('');
  const [typingUser, setTypingUser] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [generatingSubtasks, setGeneratingSubtasks] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data: task, isLoading } = useQuery({
    queryKey: ['task-detail', taskId],
    queryFn: () => apiFetch<TaskDetail>(`/tasks/${taskId}`),
    enabled: !!taskId,
  });

  const { data: comments = [] } = useQuery({
    queryKey: ['task-comments', taskId],
    queryFn: () => apiFetch<CommentItem[]>(`/tasks/${taskId}/comments`),
    enabled: !!taskId,
  });

  useEffect(() => {
    if (!socket || !taskId) return;

    const onCommentCreated = (c: CommentItem & { taskId?: string }) => {
      if (c.taskId === taskId) {
        queryClient.invalidateQueries({ queryKey: ['task-comments', taskId] });
      }
    };

    const onTyping = (payload: {
      taskId: string;
      userId: string;
      fullName: string;
      isTyping: boolean;
    }) => {
      if (payload.taskId === taskId && payload.userId !== currentUser?.id) {
        setTypingUser(payload.isTyping ? payload.fullName : null);
      }
    };

    socket.on(WS_EVENTS.COMMENT_CREATED, onCommentCreated);
    socket.on(WS_EVENTS.USER_TYPING, onTyping);

    return () => {
      socket.off(WS_EVENTS.COMMENT_CREATED, onCommentCreated);
      socket.off(WS_EVENTS.USER_TYPING, onTyping);
    };
  }, [socket, taskId, currentUser?.id, queryClient]);

  if (!taskId) return null;

  const updatePriority = async (priority: string) => {
    if (!task) return;
    try {
      await apiFetch(`/tasks/${task.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ priority, version: task.version }),
      });
      queryClient.invalidateQueries({ queryKey: ['task-detail', taskId] });
      queryClient.invalidateQueries({ queryKey: ['board'] });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Update failed');
    }
  };

  const addSubtask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subtaskTitle.trim()) return;
    await apiFetch(`/tasks/${taskId}/subtasks`, {
      method: 'POST',
      body: JSON.stringify({ title: subtaskTitle }),
    });
    setSubtaskTitle('');
    queryClient.invalidateQueries({ queryKey: ['task-detail', taskId] });
  };

  const toggleSubtask = async (subId: string, isCompleted: boolean) => {
    await apiFetch(`/tasks/subtasks/${subId}`, {
      method: 'PATCH',
      body: JSON.stringify({ isCompleted: !isCompleted }),
    });
    queryClient.invalidateQueries({ queryKey: ['task-detail', taskId] });
  };

  const generateAiSubtasks = async () => {
    setGeneratingSubtasks(true);
    try {
      await apiFetch(`/ai/tasks/${taskId}/breakdown`, { method: 'POST' });
      queryClient.invalidateQueries({ queryKey: ['task-detail', taskId] });
    } finally {
      setGeneratingSubtasks(false);
    }
  };

  const postComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    await apiFetch(`/tasks/${taskId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ content: commentText }),
    });
    setCommentText('');
    socket?.emit(WS_EVENTS.USER_TYPING, { projectId, taskId, isTyping: false });
    queryClient.invalidateQueries({ queryKey: ['task-comments', taskId] });
  };

  const uploadAttachment = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      await apiFetch(`/tasks/${taskId}/attachments`, {
        method: 'POST',
        body: formData,
      });
      queryClient.invalidateQueries({ queryKey: ['task-detail', taskId] });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const downloadAttachment = async (attId: string) => {
    const res = await apiFetch<{ url: string }>(`/attachments/${attId}/download`);
    window.open(res.url, '_blank', 'noopener,noreferrer');
  };

  const deleteTask = async () => {
    await apiFetch(`/tasks/${taskId}`, { method: 'DELETE' });
    queryClient.invalidateQueries({ queryKey: ['board'] });
    onClose();
  };

  return (
    <Modal
      open={!!taskId}
      onClose={onClose}
      title={task ? `${task.taskKey} — ${task.title}` : 'Task Details'}
      className="max-w-2xl max-h-[85vh] overflow-y-auto"
    >
      {isLoading || !task ? (
        <LoadingSpinner />
      ) : (
        <div className="space-y-4">
          {error && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600">
              {error}
            </div>
          )}

          {/* Tabs */}
          <div className="flex items-center justify-between border-b border-border pb-2">
            <div className="flex gap-2">
              {(
                [
                  { id: 'details', label: 'Details', icon: CheckSquare },
                  {
                    id: 'comments',
                    label: `Comments (${comments.length})`,
                    icon: MessageSquare,
                  },
                  {
                    id: 'attachments',
                    label: `Attachments (${task.attachments.length})`,
                    icon: Paperclip,
                  },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
                    tab === t.id
                      ? 'bg-primary/10 text-primary'
                      : 'text-muted-foreground hover:bg-muted'
                  }`}
                >
                  <t.icon className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              ))}
            </div>
            <Button variant="ghost" size="sm" onClick={deleteTask} className="text-red-500">
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>

          {tab === 'details' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <Badge variant="outline">{task.status}</Badge>
                <select
                  value={task.priority}
                  onChange={(e) => updatePriority(e.target.value)}
                  className="h-7 rounded-md border border-input bg-background px-2 text-xs"
                >
                  <option value="LOW">LOW</option>
                  <option value="MEDIUM">MEDIUM</option>
                  <option value="HIGH">HIGH</option>
                  <option value="URGENT">URGENT</option>
                </select>
                <span className="text-muted-foreground">v{task.version}</span>
              </div>

              <div>
                <h4 className="text-xs font-semibold uppercase text-muted-foreground">
                  Description
                </h4>
                <p className="mt-1 whitespace-pre-wrap text-sm text-foreground">
                  {task.description || 'No description added.'}
                </p>
              </div>

              <div>
                <h4 className="text-xs font-semibold uppercase text-muted-foreground">
                  Assignees
                </h4>
                <div className="mt-2 flex flex-wrap gap-2">
                  {task.assignees.length === 0 ? (
                    <span className="text-xs text-muted-foreground">Unassigned</span>
                  ) : (
                    task.assignees.map((a) => (
                      <div
                        key={a.user.id}
                        className="flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-xs"
                      >
                        <Avatar src={a.user.avatarUrl} name={a.user.fullName} size="xs" />
                        <span>{a.user.fullName}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Subtasks */}
              <div>
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold uppercase text-muted-foreground">
                    Subtasks ({task.subtasks.filter((s) => s.isCompleted).length}/
                    {task.subtasks.length})
                  </h4>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={generateAiSubtasks}
                    isLoading={generatingSubtasks}
                    className="h-7 gap-1 text-[11px]"
                  >
                    <Sparkles className="h-3 w-3 text-primary" /> AI Breakdown
                  </Button>
                </div>
                <div className="mt-2 space-y-1.5">
                  {task.subtasks.map((s) => (
                    <label
                      key={s.id}
                      className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm cursor-pointer hover:bg-muted/40"
                    >
                      <input
                        type="checkbox"
                        checked={s.isCompleted}
                        onChange={() => toggleSubtask(s.id, s.isCompleted)}
                        className="h-4 w-4 accent-primary"
                      />
                      <span className={s.isCompleted ? 'line-through text-muted-foreground' : ''}>
                        {s.title}
                      </span>
                    </label>
                  ))}
                </div>
                <form onSubmit={addSubtask} className="mt-2 flex gap-2">
                  <Input
                    value={subtaskTitle}
                    onChange={(e) => setSubtaskTitle(e.target.value)}
                    placeholder="Add a subtask..."
                    className="h-8 text-xs"
                  />
                  <Button type="submit" size="sm" variant="outline">
                    <Plus className="h-3.5 w-3.5" />
                  </Button>
                </form>
              </div>
            </div>
          )}

          {tab === 'comments' && (
            <div className="space-y-4">
              <div className="max-h-64 space-y-3 overflow-y-auto">
                {comments.length === 0 ? (
                  <p className="py-4 text-center text-xs text-muted-foreground">
                    No comments yet. Start the discussion!
                  </p>
                ) : (
                  comments.map((c) => (
                    <div key={c.id} className="flex gap-2.5">
                      <Avatar src={c.author.avatarUrl} name={c.author.fullName} size="sm" />
                      <div className="flex-1 rounded-xl border border-border bg-muted/30 p-3">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold">{c.author.fullName}</span>
                          <span className="text-muted-foreground">
                            {formatRelativeTime(c.createdAt)}
                          </span>
                        </div>
                        <p className="mt-1 whitespace-pre-wrap text-sm">{c.content}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {typingUser && (
                <p className="text-xs italic text-muted-foreground">
                  {typingUser} is typing...
                </p>
              )}

              <form onSubmit={postComment} className="flex gap-2">
                <Input
                  value={commentText}
                  onChange={(e) => {
                    setCommentText(e.target.value);
                    socket?.emit(WS_EVENTS.USER_TYPING, {
                      projectId,
                      taskId,
                      isTyping: e.target.value.length > 0,
                    });
                  }}
                  placeholder="Write a comment..."
                />
                <Button type="submit" size="sm">
                  <Send className="h-4 w-4" />
                </Button>
              </form>
            </div>
          )}

          {tab === 'attachments' && (
            <div className="space-y-4">
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-border p-4 text-xs font-medium text-muted-foreground hover:bg-muted/40">
                <Upload className="h-4 w-4" />
                {uploading ? 'Uploading...' : 'Click to upload file (max 15 MB)'}
                <input
                  type="file"
                  className="hidden"
                  onChange={uploadAttachment}
                  disabled={uploading}
                />
              </label>

              <div className="space-y-2">
                {task.attachments.map((att) => (
                  <div
                    key={att.id}
                    className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-xs"
                  >
                    <div>
                      <p className="font-medium">{att.originalName}</p>
                      <p className="text-muted-foreground">
                        {formatBytes(att.sizeBytes)} • {att.uploader.fullName}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => downloadAttachment(att.id)}
                    >
                      <Download className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
