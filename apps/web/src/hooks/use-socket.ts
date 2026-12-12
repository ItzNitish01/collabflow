'use client';

import { useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { PresenceUser, WS_EVENTS } from '@collabflow/shared';
import { useAuthStore } from '@/stores/auth-store';

const WS_URL = process.env.NEXT_PUBLIC_WS_URL || 'http://localhost:4000';

export function useSocket() {
  const socketRef = useRef<Socket | null>(null);
  const { accessToken, isAuthenticated } = useAuthStore();
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) {
      socketRef.current?.disconnect();
      socketRef.current = null;
      setConnected(false);
      return;
    }

    const socket = io(WS_URL, {
      withCredentials: true,
      auth: accessToken ? { token: accessToken } : undefined,
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
    });

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));

    socketRef.current = socket;

    return () => {
      socket.disconnect();
      socketRef.current = null;
      setConnected(false);
    };
  }, [isAuthenticated, accessToken]);

  return { socket: socketRef.current, connected };
}

export function useProjectPresence(projectId?: string) {
  const { socket, connected } = useSocket();
  const [onlineUsers, setOnlineUsers] = useState<PresenceUser[]>([]);

  useEffect(() => {
    if (!socket || !connected || !projectId) return;

    socket.emit(WS_EVENTS.JOIN_ROOM, { type: 'project', id: projectId });

    const onList = (payload: { room: string; users: PresenceUser[] }) => {
      if (payload.room === `project:${projectId}`) {
        setOnlineUsers(payload.users);
      }
    };

    const onOnline = (payload: { room: string; user: PresenceUser }) => {
      if (payload.room === `project:${projectId}`) {
        setOnlineUsers((prev) =>
          prev.some((u) => u.userId === payload.user.userId)
            ? prev
            : [...prev, payload.user],
        );
      }
    };

    const onOffline = (payload: { room: string; userId: string }) => {
      if (payload.room === `project:${projectId}`) {
        setOnlineUsers((prev) => prev.filter((u) => u.userId !== payload.userId));
      }
    };

    socket.on(WS_EVENTS.PRESENCE_LIST, onList);
    socket.on(WS_EVENTS.PRESENCE_ONLINE, onOnline);
    socket.on(WS_EVENTS.PRESENCE_OFFLINE, onOffline);

    return () => {
      socket.emit(WS_EVENTS.LEAVE_ROOM, { type: 'project', id: projectId });
      socket.off(WS_EVENTS.PRESENCE_LIST, onList);
      socket.off(WS_EVENTS.PRESENCE_ONLINE, onOnline);
      socket.off(WS_EVENTS.PRESENCE_OFFLINE, onOffline);
    };
  }, [socket, connected, projectId]);

  return { socket, connected, onlineUsers };
}
