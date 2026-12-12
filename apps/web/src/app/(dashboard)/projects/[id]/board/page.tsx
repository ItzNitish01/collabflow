'use client';

import { use, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  DndContext,
  DragEndEvent,
  PointerSensor,
  closestCorners,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import Link from 'next/link';
import {
  Calendar,
  MessageSquare,
  Paperclip,
  Plus,
  Search,
} from 'lucide-react';
import { WS_EVENTS } from '@collabflow/shared';
import { apiFetch, ApiError } from '@/lib/api-client';
import { useProjectPresence } from '@/hooks/use-socket';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { LoadingSpinner } from '@/components/ui/empty-state';
import { TaskDetailModal } from '@/components/kanban/task-detail-modal';

interface BoardTask {
  id: string;
  taskKey: string;
  title: string;
  priority: string;
  position: number;
  version: number;
  columnId: string;
  dueDate: string | null;
  assignees: { user: { id: string; fullName: string; avatarUrl: string | null } }[];
  labels: { label: { id: string; name: string; color: string } }[];
  _count: { comments: number; attachments: number; subtasks: number };
}

interface BoardColumn {
  id: string;
  name: string;
  slug: string;
  color: string;
  tasks: BoardTask[];
}

interface BoardData {
  id: string;
  name: string;
  project: { id: string; name: string; key: string };
  columns: BoardColumn[];
}

function SortableTaskCard({
  task,
  onClick,
}: {
  task: BoardTask;
  onClick: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({
      id: task.id,
      data: { type: 'task', task },
    });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={onClick}
      className="cursor-grab rounded-xl border border-border bg-card p-3.5 shadow-sm transition-shadow hover:shadow-md active:cursor-grabbing"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[11px] font-medium text-muted-foreground">
          {task.taskKey}
        </span>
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
      </div>

      <p className="mt-2 text-sm font-medium leading-snug text-foreground">
        {task.title}
      </p>

      {task.labels.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {task.labels.map(({ label }) => (
            <span
              key={label.id}
              className="rounded px-1.5 py-0.5 text-[10px] font-medium text-white"
              style={{ backgroundColor: label.color }}
            >
              {label.name}
            </span>
          ))}
        </div>
      )}

      <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
        <div className="flex items-center gap-2.5">
          {task._count.comments > 0 && (
            <span className="flex items-center gap-1">
              <MessageSquare className="h-3 w-3" /> {task._count.comments}
            </span>
          )}
          {task._count.attachments > 0 && (
            <span className="flex items-center gap-1">
              <Paperclip className="h-3 w-3" /> {task._count.attachments}
            </span>
          )}
          {task.dueDate && (
            <span className="flex items-center gap-1">
              <Calendar className="h-3 w-3" />
              {new Date(task.dueDate).toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
              })}
            </span>
          )}
        </div>

        <div className="flex -space-x-1.5">
          {task.assignees.slice(0, 3).map((a) => (
            <Avatar
              key={a.user.id}
              src={a.user.avatarUrl}
              name={a.user.fullName}
              size="xs"
            />
          ))}
        </div>
      </div>
    </div>
  );
}

export default function KanbanBoardPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: projectId } = use(params);
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(
    searchParams.get('task'),
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [createColId, setCreateColId] = useState<string | null>(null);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskPriority, setNewTaskPriority] = useState('MEDIUM');
  const [boardError, setBoardError] = useState<string | null>(null);

  const { socket, onlineUsers } = useProjectPresence(projectId);

  const { data: project, isLoading: loadingProject } = useQuery({
    queryKey: ['project', projectId],
    queryFn: () =>
      apiFetch<{ id: string; name: string; boards: { id: string }[] }>(
        `/projects/${projectId}`,
      ),
  });

  const boardId = project?.boards?.[0]?.id;

  const { data: board, isLoading: loadingBoard } = useQuery({
    queryKey: ['board', boardId],
    queryFn: () => apiFetch<BoardData>(`/boards/${boardId}`),
    enabled: !!boardId,
  });

  // Real-time task event listeners
  useEffect(() => {
    if (!socket || !boardId) return;
    const invalidate = () =>
      queryClient.invalidateQueries({ queryKey: ['board', boardId] });

    socket.on(WS_EVENTS.TASK_CREATED, invalidate);
    socket.on(WS_EVENTS.TASK_UPDATED, invalidate);
    socket.on(WS_EVENTS.TASK_MOVED, invalidate);
    socket.on(WS_EVENTS.TASK_DELETED, invalidate);

    return () => {
      socket.off(WS_EVENTS.TASK_CREATED, invalidate);
      socket.off(WS_EVENTS.TASK_UPDATED, invalidate);
      socket.off(WS_EVENTS.TASK_MOVED, invalidate);
      socket.off(WS_EVENTS.TASK_DELETED, invalidate);
    };
  }, [socket, boardId, queryClient]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
  );

  const handleDragEnd = async (event: DragEndEvent) => {
    if (!board) return;
    const { active, over } = event;
    if (!over) return;

    const activeTaskId = String(active.id);
    const overId = String(over.id);

    const sourceCol = board.columns.find((c) =>
      c.tasks.some((t) => t.id === activeTaskId),
    );
    const task = sourceCol?.tasks.find((t) => t.id === activeTaskId);
    if (!sourceCol || !task) return;

    const targetCol =
      board.columns.find((c) => c.id === overId) ||
      board.columns.find((c) => c.tasks.some((t) => t.id === overId));
    if (!targetCol) return;

    const overTaskIndex = targetCol.tasks.findIndex((t) => t.id === overId);
    const targetPosition =
      overTaskIndex >= 0 ? overTaskIndex : targetCol.tasks.length;

    if (sourceCol.id === targetCol.id && task.position === targetPosition) {
      return;
    }

    // Optimistic UI update
    const previousBoard = queryClient.getQueryData<BoardData>(['board', boardId]);
    setBoardError(null);

    queryClient.setQueryData<BoardData>(['board', boardId], (old) => {
      if (!old) return old;
      const nextCols = old.columns.map((c) => ({ ...c, tasks: [...c.tasks] }));
      const sCol = nextCols.find((c) => c.id === sourceCol.id)!;
      const tCol = nextCols.find((c) => c.id === targetCol.id)!;

      const idx = sCol.tasks.findIndex((t) => t.id === activeTaskId);
      const [moved] = sCol.tasks.splice(idx, 1);
      tCol.tasks.splice(targetPosition, 0, { ...moved, columnId: targetCol.id });
      return { ...old, columns: nextCols };
    });

    try {
      await apiFetch(`/tasks/${activeTaskId}/move`, {
        method: 'PATCH',
        body: JSON.stringify({
          targetColumnId: targetCol.id,
          position: targetPosition,
          version: task.version,
        }),
      });
      queryClient.invalidateQueries({ queryKey: ['board', boardId] });
    } catch (err) {
      // Rollback on failure or version conflict
      if (previousBoard) {
        queryClient.setQueryData(['board', boardId], previousBoard);
      }
      setBoardError(
        err instanceof ApiError
          ? err.message
          : 'Failed to move task. Board reverted.',
      );
      queryClient.invalidateQueries({ queryKey: ['board', boardId] });
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createColId || !boardId || !newTaskTitle.trim()) return;
    await apiFetch('/tasks', {
      method: 'POST',
      body: JSON.stringify({
        projectId,
        boardId,
        columnId: createColId,
        title: newTaskTitle,
        priority: newTaskPriority,
      }),
    });
    setCreateColId(null);
    setNewTaskTitle('');
    queryClient.invalidateQueries({ queryKey: ['board', boardId] });
  };

  if (loadingProject || loadingBoard || !board) return <LoadingSpinner />;

  return (
    <div className="flex h-full flex-col space-y-4">
      {/* Board Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">
            {board.project.name} — {board.name}
          </h1>
          <p className="text-xs text-muted-foreground">
            Drag and drop tasks across columns to update progress in real time
          </p>
        </div>

        <div className="flex items-center gap-3">
          {/* Online Presence */}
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

          <Link href={`/projects/${projectId}/chat`}>
            <Button size="sm" variant="outline" className="h-8 gap-1.5 text-xs">
              <MessageSquare className="h-3.5 w-3.5" /> Group Chat
            </Button>
          </Link>

          <div className="relative w-52">
            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter tasks..."
              className="h-8 pl-8 text-xs"
            />
          </div>
        </div>
      </div>

      {boardError && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600">
          {boardError}
        </div>
      )}

      {/* Kanban Columns */}
      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragEnd={handleDragEnd}
      >
        <div className="flex flex-1 gap-4 overflow-x-auto pb-4">
          {board.columns.map((col) => {
            const filteredTasks = col.tasks.filter(
              (t) =>
                !searchQuery ||
                t.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                t.taskKey.toLowerCase().includes(searchQuery.toLowerCase()),
            );

            return (
              <div
                key={col.id}
                className="flex w-72 shrink-0 flex-col rounded-xl border border-border bg-muted/40 p-3"
              >
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: col.color }}
                    />
                    <span className="text-xs font-semibold uppercase tracking-wide">
                      {col.name}
                    </span>
                    <span className="rounded-full bg-background px-1.5 py-0.5 text-[11px] text-muted-foreground">
                      {filteredTasks.length}
                    </span>
                  </div>
                  <button
                    onClick={() => setCreateColId(col.id)}
                    className="rounded-md p-1 text-muted-foreground hover:bg-background hover:text-foreground"
                    title="Add task"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>

                <SortableContext
                  id={col.id}
                  items={filteredTasks.map((t) => t.id)}
                  strategy={verticalListSortingStrategy}
                >
                  <div className="flex-1 space-y-2.5 overflow-y-auto min-h-[100px]">
                    {filteredTasks.map((task) => (
                      <SortableTaskCard
                        key={task.id}
                        task={task}
                        onClick={() => setSelectedTaskId(task.id)}
                      />
                    ))}
                  </div>
                </SortableContext>
              </div>
            );
          })}
        </div>
      </DndContext>

      {/* Create Task Modal */}
      <Modal
        open={!!createColId}
        onClose={() => setCreateColId(null)}
        title="Create Task"
      >
        <form onSubmit={handleCreateTask} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium">Task Title</label>
            <Input
              autoFocus
              required
              value={newTaskTitle}
              onChange={(e) => setNewTaskTitle(e.target.value)}
              placeholder="e.g. Implement OAuth callback"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Priority</label>
            <select
              value={newTaskPriority}
              onChange={(e) => setNewTaskPriority(e.target.value)}
              className="h-9 w-full rounded-lg border border-input bg-card px-3 text-sm"
            >
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
              <option value="URGENT">Urgent</option>
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setCreateColId(null)}>
              Cancel
            </Button>
            <Button type="submit">Create Task</Button>
          </div>
        </form>
      </Modal>

      {/* Task Detail Modal */}
      <TaskDetailModal
        taskId={selectedTaskId}
        projectId={projectId}
        socket={socket}
        onClose={() => setSelectedTaskId(null)}
      />
    </div>
  );
}
