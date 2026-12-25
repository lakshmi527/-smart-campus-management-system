# System Architecture — Smart Campus Utility Hub

## High-Level Architecture

```mermaid
flowchart LR
    Browser["Browser (React 19 + TS + Tailwind v4 + Recharts)"]
    API["Express 5 REST API (TypeScript + Zod + Helmet + Rate Limit)"]
    Auth["JWT HttpOnly Cookie + Double-Submit CSRF + RBAC"]
    Solvers["Pure Services (Timetable Backtracker + Elective Allocator)"]
    DB[("PostgreSQL 17 (smart_campus_db)")]

    Browser -->|"Axios (withCredentials + X-CSRF-Token)"| API
    API --> Auth
    Auth --> Solvers
    Auth --> DB
    Solvers --> DB
```

## Authentication & Session Flow

```mermaid
sequenceDiagram
    participant U as User Browser
    participant A as Express API
    participant P as PostgreSQL

    U->>A: POST /api/auth/login (email, password)
    A->>P: SELECT user WHERE email = $1
    A->>A: bcrypt.compare(password, password_hash)
    A->>A: Check is_active & account_status = 'APPROVED'
    A->>A: Sign JWT { sub, role, tv: token_version }
    A-->>U: Set-Cookie: scuh_access (HttpOnly) + scuh_csrf (Readable)
    U->>A: POST /api/electives/my-preferences (Cookie + X-CSRF-Token)
    A->>A: Verify JWT, token_version, role, and CSRF header match
    A-->>U: 200 OK JSON response
```

## Layering Strategy
- **Frontend:** Pages (`React.lazy` code-split) → Layouts (`DashboardLayout`, `AuthSplitLayout`) → Shared UI Kit → Axios API client (`withCredentials` + CSRF interceptor) → TanStack Query cache.
- **Backend:** Express Routers → Middleware (`requireAuth`, `requireRole`, `requireCsrfToken`, `validateBody`) → Controllers/Routes → Pure Domain Services (`timetableSolver.ts`, `electiveAllocator.ts`, `authService.ts`) → Parameterized SQL Repositories (`pg` Pool).
- **Database:** 25 normalized tables (including `club_announcements` + `schema_migrations`), UUID PKs, FK integrity, `CHECK` constraints, partial unique indexes, `updated_at` triggers, transaction row locks (`FOR UPDATE`).

## Algorithms
1. **Constraint-Based Timetable Generator (`backend/src/services/timetableSolver.ts`):** Rule-based backtracking with MRV ordering (consecutive lab blocks first, high-hour subjects next), break-boundary respect, external published-schedule lock checking, heuristic day-spread & room-balance scoring, and strict timeout guard (`2500 ms`). Not ML/AI.
2. **CGPA-Based Elective Allocation (`backend/src/services/electiveAllocator.ts`):** Deterministic sort `CGPA DESC` → `earliestSubmittedAt ASC` → `registerNumber ASC`, eligibility check, preference deduplication, `SELECT ... FOR UPDATE` transaction locking, waitlist creation, and automatic promotion on seat cancellation.
