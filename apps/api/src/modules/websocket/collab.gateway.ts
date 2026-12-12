import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { PresenceUser, WS_EVENTS } from '@collabflow/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { PermissionsService } from '../permissions/permissions.service';
import { USER_PUBLIC_SELECT } from '../users/users.service';

interface AuthenticatedSocket extends Socket {
  data: {
    user?: {
      id: string;
      fullName: string;
      email: string;
      avatarUrl: string | null;
    };
  };
}

@WebSocketGateway({
  cors: {
    origin: ['http://localhost:3000'],
    credentials: true,
  },
  namespace: '/',
})
export class CollabGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(CollabGateway.name);
  private readonly roomPresence = new Map<string, Map<string, PresenceUser>>();

  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
    private readonly permissions: PermissionsService,
  ) {}

  private extractToken(client: Socket): string | null {
    const authToken = client.handshake.auth?.token as string | undefined;
    if (authToken) return authToken;

    const header = client.handshake.headers.authorization;
    if (header?.startsWith('Bearer ')) return header.slice(7);

    const cookieHeader = client.handshake.headers.cookie;
    if (cookieHeader) {
      const match = cookieHeader
        .split(';')
        .map((c) => c.trim())
        .find((c) => c.startsWith('access_token='));
      if (match) return decodeURIComponent(match.split('=')[1]);
    }
    return null;
  }

  async handleConnection(client: AuthenticatedSocket) {
    try {
      const token = this.extractToken(client);
      if (!token) {
        client.disconnect(true);
        return;
      }

      const payload = await this.jwtService.verifyAsync<{ sub: string }>(token, {
        secret: this.configService.get<string>(
          'JWT_ACCESS_SECRET',
          'dev-access-secret-change-in-production-32chars',
        ),
      });

      const user = await this.prisma.user.findFirst({
        where: { id: payload.sub, deletedAt: null },
        select: USER_PUBLIC_SELECT,
      });

      if (!user) {
        client.disconnect(true);
        return;
      }

      client.data.user = user;
      await client.join(`user:${user.id}`);
      this.logger.debug(`Socket connected: ${user.email} (${client.id})`);
    } catch {
      client.disconnect(true);
    }
  }

  handleDisconnect(client: AuthenticatedSocket) {
    const user = client.data.user;
    if (!user) return;

    for (const [room, users] of this.roomPresence.entries()) {
      if (users.has(user.id)) {
        users.delete(user.id);
        this.server.to(room).emit(WS_EVENTS.PRESENCE_OFFLINE, {
          room,
          userId: user.id,
        });
      }
    }
  }

  @SubscribeMessage(WS_EVENTS.JOIN_ROOM)
  async handleJoinRoom(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() payload: { type: 'project' | 'workspace' | 'org'; id: string },
  ) {
    const user = client.data.user;
    if (!user || !payload?.id || !payload?.type) return;

    try {
      if (payload.type === 'project') {
        await this.permissions.assertProjectAccess(user.id, payload.id);
      } else if (payload.type === 'workspace') {
        await this.permissions.assertWorkspaceAccess(user.id, payload.id);
      } else if (payload.type === 'org') {
        await this.permissions.assertOrgMember(user.id, payload.id);
      } else {
        return;
      }
    } catch {
      return { error: 'Unauthorized room access' };
    }

    const room = `${payload.type}:${payload.id}`;
    await client.join(room);

    if (!this.roomPresence.has(room)) {
      this.roomPresence.set(room, new Map());
    }
    const presenceUser: PresenceUser = {
      userId: user.id,
      fullName: user.fullName,
      avatarUrl: user.avatarUrl,
      lastSeen: new Date().toISOString(),
    };
    this.roomPresence.get(room)!.set(user.id, presenceUser);

    client.to(room).emit(WS_EVENTS.PRESENCE_ONLINE, { room, user: presenceUser });
    client.emit(WS_EVENTS.PRESENCE_LIST, {
      room,
      users: Array.from(this.roomPresence.get(room)!.values()),
    });

    return { joined: room };
  }

  @SubscribeMessage(WS_EVENTS.LEAVE_ROOM)
  async handleLeaveRoom(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() payload: { type: 'project' | 'workspace' | 'org'; id: string },
  ) {
    const user = client.data.user;
    if (!user || !payload?.id || !payload?.type) return;
    const room = `${payload.type}:${payload.id}`;
    await client.leave(room);

    this.roomPresence.get(room)?.delete(user.id);
    client.to(room).emit(WS_EVENTS.PRESENCE_OFFLINE, { room, userId: user.id });
  }

  @SubscribeMessage(WS_EVENTS.USER_TYPING)
  handleTyping(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() payload: { projectId: string; taskId: string; isTyping: boolean },
  ) {
    const user = client.data.user;
    if (!user || !payload?.projectId || !payload?.taskId) return;
    client.to(`project:${payload.projectId}`).emit(WS_EVENTS.USER_TYPING, {
      taskId: payload.taskId,
      userId: user.id,
      fullName: user.fullName,
      isTyping: payload.isTyping,
    });
  }

  @SubscribeMessage(WS_EVENTS.CHAT_TYPING)
  handleChatTyping(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() payload: { projectId: string; isTyping: boolean },
  ) {
    const user = client.data.user;
    if (!user || !payload?.projectId) return;
    client.to(`project:${payload.projectId}`).emit(WS_EVENTS.CHAT_TYPING, {
      projectId: payload.projectId,
      userId: user.id,
      fullName: user.fullName,
      isTyping: payload.isTyping,
    });
  }

  emitToProject(projectId: string, event: string, data: unknown) {
    this.server?.to(`project:${projectId}`).emit(event, data);
  }

  emitToUser(userId: string, event: string, data: unknown) {
    this.server?.to(`user:${userId}`).emit(event, data);
  }
}
