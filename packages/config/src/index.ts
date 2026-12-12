import { SubscriptionPlan } from '@collabflow/shared';

export const DEFAULT_BOARD_COLUMNS = [
  { name: 'Backlog', slug: 'BACKLOG', position: 0, color: '#64748b' },
  { name: 'Todo', slug: 'TODO', position: 1, color: '#3b82f6' },
  { name: 'In Progress', slug: 'IN_PROGRESS', position: 2, color: '#f59e0b' },
  { name: 'In Review', slug: 'IN_REVIEW', position: 3, color: '#8b5cf6' },
  { name: 'Done', slug: 'DONE', position: 4, color: '#10b981' },
] as const;

export interface PlanLimits {
  maxWorkspaces: number;
  maxProjects: number;
  maxMembers: number;
  maxStorageMb: number;
  advancedAnalytics: boolean;
  customRoles: boolean;
}

export const PLAN_LIMITS: Record<SubscriptionPlan, PlanLimits> = {
  [SubscriptionPlan.FREE]: {
    maxWorkspaces: 2,
    maxProjects: 5,
    maxMembers: 5,
    maxStorageMb: 250,
    advancedAnalytics: false,
    customRoles: false,
  },
  [SubscriptionPlan.PRO]: {
    maxWorkspaces: 10,
    maxProjects: 50,
    maxMembers: 25,
    maxStorageMb: 10240,
    advancedAnalytics: true,
    customRoles: false,
  },
  [SubscriptionPlan.BUSINESS]: {
    maxWorkspaces: 100,
    maxProjects: 1000,
    maxMembers: 500,
    maxStorageMb: 102400,
    advancedAnalytics: true,
    customRoles: true,
  },
};

export const MAX_ATTACHMENT_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB
export const ALLOWED_ATTACHMENT_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'application/pdf',
  'text/plain',
  'text/csv',
  'application/json',
  'application/zip',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
];
