export enum OrganizationRole {
  OWNER = 'OWNER',
  ADMIN = 'ADMIN',
  MEMBER = 'MEMBER',
  GUEST = 'GUEST',
}

export enum WorkspaceRole {
  ADMIN = 'ADMIN',
  MEMBER = 'MEMBER',
  GUEST = 'GUEST',
}

export enum InvitationStatus {
  PENDING = 'PENDING',
  ACCEPTED = 'ACCEPTED',
  EXPIRED = 'EXPIRED',
  REVOKED = 'REVOKED',
}

export enum ProjectStatus {
  PLANNING = 'PLANNING',
  ACTIVE = 'ACTIVE',
  ON_HOLD = 'ON_HOLD',
  COMPLETED = 'COMPLETED',
  ARCHIVED = 'ARCHIVED',
}

export enum TaskPriority {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  URGENT = 'URGENT',
}

export enum SubscriptionPlan {
  FREE = 'FREE',
  PRO = 'PRO',
  BUSINESS = 'BUSINESS',
}

export enum NotificationType {
  TASK_ASSIGNED = 'TASK_ASSIGNED',
  TASK_MENTIONED = 'TASK_MENTIONED',
  TASK_COMMENT_ADDED = 'TASK_COMMENT_ADDED',
  TASK_DUE_SOON = 'TASK_DUE_SOON',
  TASK_STATUS_CHANGED = 'TASK_STATUS_CHANGED',
  PROJECT_INVITATION = 'PROJECT_INVITATION',
  WORKSPACE_INVITATION = 'WORKSPACE_INVITATION',
  MEMBER_JOINED = 'MEMBER_JOINED',
  PROJECT_UPDATE = 'PROJECT_UPDATE',
}

export enum Permission {
  ORG_MANAGE = 'org:manage',
  ORG_DELETE = 'org:delete',
  ORG_BILLING = 'org:billing',
  ORG_MEMBERS_MANAGE = 'org:members:manage',
  WORKSPACE_MANAGE = 'workspace:manage',
  WORKSPACE_INVITE = 'workspace:invite',
  PROJECT_CREATE = 'project:create',
  PROJECT_MANAGE = 'project:manage',
  PROJECT_VIEW = 'project:view',
  TASK_CREATE = 'task:create',
  TASK_UPDATE = 'task:update',
  TASK_DELETE = 'task:delete',
  COMMENT_CREATE = 'comment:create',
  ATTACHMENT_UPLOAD = 'attachment:upload',
}

export const ROLE_PERMISSIONS: Record<OrganizationRole, Permission[]> = {
  [OrganizationRole.OWNER]: Object.values(Permission),
  [OrganizationRole.ADMIN]: [
    Permission.ORG_MEMBERS_MANAGE,
    Permission.WORKSPACE_MANAGE,
    Permission.WORKSPACE_INVITE,
    Permission.PROJECT_CREATE,
    Permission.PROJECT_MANAGE,
    Permission.PROJECT_VIEW,
    Permission.TASK_CREATE,
    Permission.TASK_UPDATE,
    Permission.TASK_DELETE,
    Permission.COMMENT_CREATE,
    Permission.ATTACHMENT_UPLOAD,
  ],
  [OrganizationRole.MEMBER]: [
    Permission.PROJECT_CREATE,
    Permission.PROJECT_VIEW,
    Permission.TASK_CREATE,
    Permission.TASK_UPDATE,
    Permission.COMMENT_CREATE,
    Permission.ATTACHMENT_UPLOAD,
  ],
  [OrganizationRole.GUEST]: [
    Permission.PROJECT_VIEW,
    Permission.COMMENT_CREATE,
  ],
};

export const WS_EVENTS = {
  TASK_CREATED: 'task:created',
  TASK_UPDATED: 'task:updated',
  TASK_DELETED: 'task:deleted',
  TASK_MOVED: 'task:moved',
  COMMENT_CREATED: 'comment:created',
  COMMENT_UPDATED: 'comment:updated',
  COMMENT_DELETED: 'comment:deleted',
  NOTIFICATION_NEW: 'notification:new',
  PRESENCE_ONLINE: 'presence:online',
  PRESENCE_OFFLINE: 'presence:offline',
  PRESENCE_LIST: 'presence:list',
  USER_TYPING: 'user:typing',
  CHAT_MESSAGE: 'chat:message',
  CHAT_MESSAGE_DELETED: 'chat:message:deleted',
  CHAT_TYPING: 'chat:typing',
  JOIN_ROOM: 'room:join',
  LEAVE_ROOM: 'room:leave',
} as const;

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
  meta?: {
    total?: number;
    page?: number;
    limit?: number;
    totalPages?: number;
  };
}

export interface ApiErrorResponse {
  success: false;
  statusCode: number;
  message: string;
  errors?: Record<string, string[]>;
  timestamp: string;
  path: string;
}

export interface UserSummary {
  id: string;
  fullName: string;
  email: string;
  avatarUrl: string | null;
}

export interface PresenceUser {
  userId: string;
  fullName: string;
  avatarUrl: string | null;
  lastSeen: string;
}
