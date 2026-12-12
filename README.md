# CollabFlow — Real-Time Collaborative Project Management SaaS

[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Next.js](https://img.shields.io/badge/Next.js-15-000000?logo=next.js&logoColor=white)](https://nextjs.org/)
[![NestJS](https://img.shields.io/badge/NestJS-10-E0234E?logo=nestjs&logoColor=white)](https://nestjs.com/)
[![Prisma](https://img.shields.io/badge/Prisma-5.22-2D3748?logo=prisma&logoColor=white)](https://www.prisma.io/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Socket.IO](https://img.shields.io/badge/Socket.IO-4.8-010101?logo=socket.io&logoColor=white)](https://socket.io/)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)](https://www.docker.com/)

**CollabFlow** is a production-oriented, multi-tenant, real-time collaborative project management SaaS combining the structured workflows of **Jira**, the speed of **Linear**, and the live team communication of **Slack**.

Built as a full-stack TypeScript monorepo (`apps/web`, `apps/api`, `packages/shared`, `packages/validation`, `packages/config`).

---

## Key Engineering Highlights

- **Multi-Tenant Architecture & RBAC**: Strict organization and workspace isolation enforced at the backend (`PermissionsService`) with `OWNER`, `ADMIN`, `MEMBER`, and `GUEST` roles, plus an append-only `AuditLog`.
- **Secure Authentication**: `bcryptjs` password hashing, short-lived JWT access tokens + `HttpOnly` cookies, and **refresh token rotation with `familyId` reuse detection**.
- **Real-Time Kanban Boards (`dnd-kit` + Socket.IO)**: Optimistic UI drag-and-drop, automatic rollback on error, and **optimistic concurrency control (`version` checks)** returning `409 Conflict` on stale updates.
- **Real-Time Project Group Chat & Presence**: Dedicated per-project team chat (`ProjectChatModule`), live typing indicators, online member avatars, and instant task/comment/notification broadcasts.
- **Personal AI Agent (`AiModule`)**: Permission-scoped AI assistant drawer for daily briefings, natural-language task creation/movement, and one-click subtask breakdown (supports Gemini API with a built-in local fallback).
- **S3 / MinIO File Attachments**: Multipart uploads stored in S3-compatible object storage with authorized presigned download URLs.
- **Live Analytics & Global Search**: Recharts visualizations backed by live PostgreSQL aggregations and `Ctrl+K` permission-scoped global search.

---

## System Architecture

```mermaid
flowchart LR
  Web["Next.js 15 App Router (apps/web)"] -- "REST /api/v1 + Cookies" --> API["NestJS API (apps/api)"]
  Web -- "Socket.IO (JWT Handshake)" --> WS["CollabGateway"]
  API --> PG["PostgreSQL + Prisma"]
  API --> Redis["Redis (Cache / Rate Limit / Adapter)"]
  API --> S3["MinIO / S3 Object Storage"]
  API --> AI["Gemini API / Local AI Fallback"]
```

For detailed database relationships, API endpoints, RBAC matrix, and WebSocket event contracts, see [ARCHITECTURE.md](./ARCHITECTURE.md).

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, TanStack Query, Zustand, React Hook Form + Zod, `dnd-kit`, Recharts, Socket.IO Client, Lucide Icons |
| **Backend** | Node.js 22, NestJS 10, TypeScript, REST API (`/api/v1`), Swagger/OpenAPI (`/api/docs`), Socket.IO, Passport JWT, `class-validator`, Helmet, Throttler |
| **Data & Storage** | PostgreSQL 16, Prisma ORM, Redis 7, MinIO / AWS S3 |
| **Testing & DevOps** | Jest, React Testing Library, Supertest, Playwright E2E, Docker, Docker Compose, GitHub Actions CI |

---

## Quick Start

### Option 1: Docker Compose (Recommended)
```bash
cp .env.example .env
docker compose up --build
```
- **Web App**: `http://localhost:3000`
- **API & Swagger Docs**: `http://localhost:4000/api/v1` and `http://localhost:4000/api/docs`
- **MinIO Console**: `http://localhost:9001` (`minioadmin` / `minioadmin`)

### Option 2: Local Development
1. Start PostgreSQL (or `docker compose up -d postgres redis minio`).
2. Copy `.env.example` to `.env` and set `DATABASE_URL` (and optionally `GEMINI_API_KEY`).
3. Install, migrate, seed, and run:
   ```bash
   npm install
   npm run db:generate
   npx prisma db push --schema=apps/api/prisma/schema.prisma
   npm run db:seed
   npm run dev
   ```

### Demo Login Credentials
After running `npm run db:seed`:
- **Owner**: `alice@collabflow.dev` / `Password123!`
- **Admin**: `bob@collabflow.dev` / `Password123!`
- **Member**: `clara@collabflow.dev` / `Password123!`
- **Member**: `david@collabflow.dev` / `Password123!`

---

## Verification & Testing

```bash
npm run typecheck   # TypeScript checks across all 5 workspaces
npm test            # Backend & Frontend Jest unit tests
npm run build       # Production builds for shared packages, API, and Web
```

Playwright end-to-end tests are located in [apps/web/e2e/collabflow.spec.ts](apps/web/e2e/collabflow.spec.ts).

---

## License
Licensed under the [MIT License](./LICENSE).
