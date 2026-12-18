# NEXUS — Development Log

## Current Implementation Phase
**Phase 6 — Final Polish & Delivery (Complete)**

---

## Architecture Overview
- **Frontend (`client/`)**: React 18 + Vite + Tailwind CSS + React Router + Lucide React + Recharts + React Hook Form + Zod.
- **Backend (`server/`)**: Node.js + Express.js + Prisma ORM + SQLite + JWT + bcryptjs + Multer + ws (WebSockets) + Helmet + Express Rate Limit.
- **Shared (`shared/`)**: Role, status, and priority constants.
- **Testing**: Vitest + Supertest (`server/tests/api.test.js`), Vitest + React Testing Library (`client/src/tests/App.test.jsx`), Playwright E2E (`e2e/nexus.spec.js`).

## Completed Features
- [x] **Authentication & Security**: Register, Login, Forgot Password, Reset Password, Profile Setup, JWT auth, bcryptjs hashing, Helmet headers, rate limiting, and strict workspace isolation.
- [x] **Dashboard**: Real-time DB KPIs, Weekly Productivity area chart, Task Completion bar chart, Project Progress overview, Upcoming Deadlines, Team Performance, and Recent Activity timeline.
- [x] **Projects**: Full CRUD, archive/restore, Grid & List views, search, status/priority filters, sorting, pagination, and Project Detail page.
- [x] **Tasks**: Synchronized Kanban (drag-and-drop), Table (with bulk status/assign/delete), and Calendar views; task comments, labels, progress, dependencies, and recurring tasks (`DAILY`/`WEEKLY`/`MONTHLY`).
- [x] **Team & RBAC**: Workspace role-based access control (`OWNER`, `ADMIN`, `MANAGER`, `MEMBER`), invitations, role editing, project assignments, and individual activity timelines.
- [x] **Messaging & Notifications**: Real-time WebSocket direct messages & group channels, read indicators, unread counters, message search, notification center, and approaching deadline sync.
- [x] **Calendar, Files, Analytics, Settings**: Monthly/Weekly/Daily calendar; secure file upload/download/delete; analytics with date/project filters and CSV export; profile/avatar, password change, Light/Dark/System theme, notification preferences, workspace management, and account deletion.
- [x] **Advanced Features**: Global `Ctrl/Cmd + K` Command Palette, keyboard shortcuts (`G+D/P/T/M/C`, `?`), workspace switcher & creation, onboarding walkthrough.

## Bugs Discovered & Fixed
1. **Relative import depth in modal components (`ProjectFormModal.jsx`, `TaskModal.jsx`)**: Vite build caught `../components/ui/...` instead of `../ui/...` and `../../services/api`. Fixed.
2. **Prisma `User` deletion foreign key (`Project.owner` `onDelete: Restrict`)**: Fixed test teardown order in `server/tests/api.test.js` and updated `DELETE /api/settings/account` to reassign surviving workspace projects before deleting the user.
3. **Label association (`Input.jsx`)**: Added React `useId()` fallback for `htmlFor`/`id` so controlled inputs without explicit `id`/`name` props remain accessible to screen readers and automated selectors.
4. **Local port 4000 collision**: Switched default API port to `4005` (`server/.env`, `client/vite.config.js`, `playwright.config.js`) to avoid colliding with an existing process on port 4000.

## Testing Results
- **Frontend Production Build (`npm --prefix client run build`)**: Passed (`dist/index.html`, `2064 modules transformed`).
- **Backend API & Persistence (`npm --prefix server test`)**: Passed — `9/9` tests in `server/tests/api.test.js`.
- **Frontend Components (`npm --prefix client test`)**: Passed — `4/4` tests in `client/src/tests/App.test.jsx`.
- **End-to-End Browser Journeys (`npx playwright test`)**: Passed — `3/3` Chromium journeys in `e2e/nexus.spec.js` (0 uncaught page errors).
