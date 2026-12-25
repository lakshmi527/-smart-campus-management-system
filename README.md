# Smart Campus Utility Hub

A full-stack campus management platform built from scratch for **Students**, **Faculty**, and **Administrators**.

- **Project Owner:** Lakshmi G
- **Department:** Computer Science and Business Systems (CSBS)
- **Status:** Complete (Phases 1–11 implemented; static checks, unit tests, and production builds passing)

## Core Features
- **Secure Authentication & RBAC:** HTTP-only JWT cookies, double-submit CSRF protection (`crypto.timingSafeEqual`), `bcrypt` password hashing, `token_version` session revocation on password change, rate limiting, pending student verification workflow.
- **Role-Based Dashboards:** Collapsible sidebar, mobile drawer, notification bell dropdown, profile menu, light & dark mode, live PostgreSQL KPIs and Recharts visualizations.
- **Admin Management (CRUD):** Students (approval/rejection, CGPA updates, CSV export), Faculty (workload tracking, availability), Departments (dependency-safe removal), Subjects, Classrooms, Academic Settings & Audit Logs.
- **Smart Timetable Generator:** Honest rule-based constraint **backtracking solver** (no AI APIs required) enforcing zero clashes, consecutive lab blocks without crossing breaks, room types/capacity, workload caps, conflict reporting, draft/publish versions, `.ics` calendar export & print/PDF styling.
- **CGPA-Based Elective Allocation:** Configurable Top-N preference ranking, deterministic tie-breaking (`CGPA DESC` → `submitted_at ASC` → `register_number ASC`), transactional `SELECT ... FOR UPDATE` row locking, waitlists & automatic seat promotion, CSV export.
- **Events & Clubs Hub:** Event creation, search/filter, transaction-safe registration/cancellation, attendance tracking, CSV export, club memberships with approval workflow & announcements.
- **Notifications, Profile & Analytics:** Persistent in-app notifications with 45s polling, broadcast announcements, safe personal profile edits, interactive reports & printable PDFs.

## Tech Stack
- **Frontend:** React 19, TypeScript, Vite 6, Tailwind CSS v4, React Router 7 (`React.lazy` code-split), Axios, TanStack Query 5, Recharts, Lucide React, Framer Motion
- **Backend:** Node.js, Express 5, TypeScript, PostgreSQL 17 (`pg`), Zod, bcrypt, JWT, Helmet, CORS, Express Rate Limit, Cookie Parser
- **Testing & Tooling:** Vitest, Supertest, ESLint 9, Prettier, npm workspaces + `concurrently`

## Quick Start (Windows 11)
```powershell
npm install
npm run db:migrate
npm run db:migrate --workspace=backend -- --db=smart_campus_test
npm run db:seed
npm run dev
```
- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:5000/api/health`
- Dev System Health Page: `http://localhost:5173/system-health` *(disabled in production builds)*

## Documentation Index
- [Architecture & Algorithms](docs/ARCHITECTURE.md)
- [Database Schema & ER Diagram](docs/DATABASE.md)
- [API Documentation](docs/API_DOCUMENTATION.md)
- [Setup Guide (Windows 11)](docs/SETUP_GUIDE.md)
- [User Manual](docs/USER_MANUAL.md)
- [Testing Guide](docs/TESTING.md)
- [Deployment Guide](docs/DEPLOYMENT_GUIDE.md)
- [Interview Guide (32 Q&A)](docs/INTERVIEW_GUIDE.md)
- [Project Progress](PROJECT_PROGRESS.md) & [Development Log](DEVELOPMENT_LOG.md)
