# NEXUS — Project Management & Team Collaboration SaaS

NEXUS is a full-stack project management, task execution, and real-time team collaboration SaaS platform inspired by Linear, Notion, Stripe, and Vercel.

---

## Key Features

- **Authentication & Security**: JWT authentication, bcrypt password hashing (12 rounds), protected routes, password reset flow, Helmet security headers, rate limiting, and strict workspace-level data isolation.
- **Dashboard**: Live workspace KPIs, Weekly Productivity & Task Completion charts (Recharts), Project Progress overview, Upcoming Deadlines, Team Performance, and Recent Activity feed.
- **Project Management**: Full CRUD, archive/restore, Grid & List views, search, status/priority filtering, sorting, pagination, team assignments, and project detail pages.
- **Task Management**: Synchronized **Kanban Board** (drag-and-drop), **Table View** (with bulk status/assignee/delete actions), and **Calendar View**. Includes task comments, labels, progress tracking, task dependencies, and recurring task automation (`DAILY` / `WEEKLY` / `MONTHLY`).
- **Team & RBAC**: Workspace role-based access control (`OWNER`, `ADMIN`, `MANAGER`, `MEMBER`), member invitations, role editing, member activity timelines, and project assignments.
- **Real-Time Messaging & Notifications**: Direct messages and group conversations over WebSockets (`ws`), unread counters, read indicators, message search, notification center, and granular notification preferences.
- **Calendar, Files, Analytics & Settings**: Interactive Monthly/Weekly/Daily calendar combining events with project & task deadlines; secure file upload/download/delete (Multer + path-traversal guards + MIME/extension allowlist); analytics with date filters & CSV export; Light/Dark/System themes; workspace switching; and `Ctrl/Cmd + K` global command palette.

---

## Tech Stack

- **Frontend**: React 18, Vite, Tailwind CSS, React Router, Lucide React, Recharts, React Hook Form, Zod
- **Backend**: Node.js, Express.js, Prisma ORM, SQLite, JWT, bcryptjs, Multer, ws, Helmet, Express Rate Limit
- **Testing**: Vitest, Supertest, React Testing Library, Playwright

---

## Getting Started

### 1. Install Dependencies
```bash
npm install
npm --prefix server install
npm --prefix client install
```

### 2. Environment Configuration
Copy or review `server/.env`:
```env
PORT=4005
NODE_ENV=development
DATABASE_URL="file:./dev.db"
JWT_SECRET="nexus-dev-super-secret-jwt-key-change-in-production-2026"
JWT_EXPIRES_IN="7d"
CLIENT_URL="http://localhost:5173"
MAX_FILE_SIZE_MB=10
```

### 3. Database Setup & Seed Data
```bash
npm --prefix server run db:generate
npm --prefix server run db:migrate
npm --prefix server run db:seed
```

### 4. Run the Application
Run both the Express API (`http://localhost:4005`) and Vite frontend (`http://localhost:5173`) concurrently:
```bash
npm run dev
```

---

## Demo Account Credentials

All seeded demo accounts use the password: **`NexusDemo123!`**

| Name | Email | Role |
| :--- | :--- | :--- |
| Alex Rivera | `alex@nexus.app` | Owner |
| Maya Lin | `maya@nexus.app` | Admin |
| Jordan Vance | `jordan@nexus.app` | Manager |
| Sam Patel | `sam@nexus.app` | Member |

---

## Running Tests

- **Backend API & Persistence Tests (Vitest + Supertest)**:
  ```bash
  npm run test:server
  ```
- **Frontend Unit & Component Tests (Vitest + React Testing Library)**:
  ```bash
  npm run test:client
  ```
- **End-to-End Browser Tests (Playwright)**:
  ```bash
  npx playwright install chromium
  npm run test:e2e
  ```
