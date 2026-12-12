# CollabFlow — System Architecture

## 1. System Overview
CollabFlow is a multi-tenant, real-time collaborative project management SaaS built as an npm-workspaces monorepo:

- **`apps/web`**: Next.js (App Router) + React + TypeScript + Tailwind CSS + shadcn/ui + TanStack Query + Zustand + dnd-kit + Recharts + Socket.IO Client.
- **`apps/api`**: NestJS + TypeScript + REST (`/api/v1`) + Socket.IO WebSocket Gateway + Prisma ORM (PostgreSQL) + Redis + S3/MinIO object storage.
- **`packages/shared`**: Shared TypeScript interfaces, enums, API response envelopes, and WebSocket event contracts.
- **`packages/validation`**: Shared Zod schemas for forms and API payloads.
- **`packages/config`**: Shared environment/constants configuration.

## 2. Database Relationships (PostgreSQL + Prisma)
- **Identity & Auth**: `User` 1—* `RefreshToken`, `User` 1—* `Session`
- **Multi-Tenancy**:
  - `Organization` 1—* `OrganizationMember` *—1 `User` (Roles: `OWNER`, `ADMIN`, `MEMBER`, `GUEST`)
  - `Organization` 1—1 `Subscription` (`FREE`, `PRO`, `BUSINESS`)
  - `Organization` 1—* `Workspace` 1—* `WorkspaceMember` *—1 `User`
  - `Organization` / `Workspace` 1—* `Invitation` (Statuses: `PENDING`, `ACCEPTED`, `EXPIRED`, `REVOKED`)
- **Project & Kanban**:
  - `Workspace` 1—* `Project` 1—* `ProjectMember` *—1 `User`
  - `Project` 1—* `Board` 1—* `BoardColumn` 1—* `Task`
  - `Task` *—* `User` via `TaskAssignee`
  - `Task` *—* `Label` via `TaskLabel`
  - `Task` 1—* `Subtask`
  - `Task` *—* `Task` via `TaskDependency` (blocking / blocked-by)
- **Collaboration & Observability**:
  - `Task` 1—* `Comment` (authored by `User`)
  - `Task` 1—* `Attachment` (stored in S3/MinIO, metadata in PostgreSQL)
  - `User` 1—* `Notification`
  - `Organization` / `Workspace` / `Project` 1—* `ActivityLog`
  - `Organization` 1—* `AuditLog` (append-only security/admin events)

## 3. API Structure
All REST endpoints are versioned under `/api/v1` with OpenAPI/Swagger docs at `/api/docs`:
- `/auth` — register, login, logout, refresh, forgot-password, reset-password, verify-email, me, profile, password
- `/organizations` — CRUD, members, role updates, billing/subscription
- `/workspaces` — CRUD, members, switching
- `/invitations` — create, list, accept, reject, resend, revoke
- `/projects` — CRUD, archive, members, overview stats
- `/boards` — board & column CRUD, column reordering
- `/tasks` — CRUD, move (optimistic concurrency `version`), assignees, labels, subtasks, dependencies
- `/comments` — task comments CRUD, @mentions
- `/attachments` — upload (multipart to MinIO/S3), signed/authorized download, delete
- `/notifications` — list, unread count, mark read, mark all read
- `/activity` — project/workspace/org chronological feeds & audit logs
- `/analytics` — overview, project progress, task trends, team workload
- `/search` — global permission-scoped search across projects, tasks, members, workspaces

## 4. Authentication Flow
1. **Register / Login**: Password hashed with `bcryptjs` (cost 12). Issues short-lived JWT Access Token (`15m`) + opaque Refresh Token (`7d`) stored as SHA-256 hash in `RefreshToken` table and delivered via `HttpOnly`, `SameSite=Lax` cookie (and JSON body for API clients).
2. **Refresh Token Rotation**: `POST /auth/refresh` validates the hashed refresh token, revokes the used token, detects reuse (revoking the token family on reuse), and issues a fresh access + refresh pair.
3. **Logout**: Revokes refresh token in DB and clears cookies.

## 5. Authorization Model (RBAC & Tenant Isolation)
- **Guards**: `JwtAuthGuard` (global/route-level), `OrganizationGuard`, `WorkspaceGuard`, `PermissionsGuard` with `@RequirePermissions(...)`.
- **Tenant Isolation**: Every organization/workspace/project/task query verifies the authenticated user's membership in the owning `Organization` (and `Workspace` / `Project` where applicable) on the backend. Client-supplied IDs are never trusted without membership verification.
- **Role Hierarchy**:
  - `OWNER`: Full org access, billing, manage admins/members, delete org.
  - `ADMIN`: Manage workspaces, invite members, manage projects/tasks, workspace settings.
  - `MEMBER`: View permitted projects, create/update tasks, comment, upload attachments.
  - `GUEST`: Read/comment only on explicitly shared projects/workspaces.

## 6. WebSocket Events (Socket.IO)
Authenticated via JWT in handshake `auth.token` or cookies. Room scoping: `org:{orgId}`, `workspace:{workspaceId}`, `project:{projectId}`, `user:{userId}`.
- **Tasks**: `task:created`, `task:updated`, `task:deleted`, `task:moved`
- **Comments**: `comment:created`, `comment:updated`, `comment:deleted`
- **Notifications**: `notification:new`
- **Presence & Typing**: `presence:online`, `presence:offline`, `presence:list`, `user:typing`
- **Concurrency**: Task mutations include `version`; stale versions return `409 Conflict` so clients reconcile with server state.
