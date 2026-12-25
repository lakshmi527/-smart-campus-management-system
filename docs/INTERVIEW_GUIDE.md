# Interview Preparation Guide — Smart Campus Utility Hub (32 Q&A)

## Architecture & Full-Stack Basics
1. **Explain your project in 30 seconds.** — Smart Campus Utility Hub is a full-stack React + TypeScript + Express 5 + PostgreSQL 17 platform for CSBS/CSE/IT campuses, featuring RBAC portals, constraint-based timetable generation, CGPA-based elective allocation with waitlists, events/clubs, notifications, and analytics.
2. **Why did you use npm workspaces?** — To manage `frontend/` and `backend/` inside one repo with a single `npm install`, shared ESLint/Prettier config, and one `package-lock.json`.
3. **Why separate `app.ts` and `server.ts`?** — So Supertest can import and test Express routes without binding port `5000`.
4. **Why split Repository, Service, Controller, and Route layers?** — Clean separation of concerns: routes map URLs, controllers handle HTTP, services hold business/algorithm logic, and repositories hold parameterized SQL.
5. **What is the benefit of `React.lazy()` and `Suspense`?** — Route-based code splitting loads only the JS needed for the visited page, shrinking initial bundle size and speeding up startup.

## React, TypeScript & Styling
6. **Why TypeScript over plain JavaScript?** — Catches type mismatches, missing fields, and invalid API shapes at compile time before bugs reach users.
7. **Why TanStack Query instead of manual `useEffect` + `fetch`?** — It handles caching, loading/error states, automatic retries, query invalidation after mutations, and background polling (e.g., notification bell every 45s).
8. **How does your Light/Dark mode work without flashing white?** — A tiny inline script in `index.html` reads `localStorage.getItem('scuh-theme')` and sets `.dark` on `<html>` before React paints.
9. **How do you make the dashboard responsive on mobile?** — Collapsible fixed sidebar on desktop (`lg:flex`) swaps to a slide-over drawer with backdrop on mobile (`lg:hidden`), tables scroll horizontally inside `overflow-x-auto`, and grids collapse cleanly (`sm:grid-cols-2 lg:grid-cols-4`).
10. **What prevents XSS in React?** — React automatically escapes rendered text expressions, and we never use `dangerouslySetInnerHTML`.

## Node.js, Express 5 & REST APIs
11. **What changed in Express 5 that you handled?** — Async rejected promises automatically flow to error middleware, and wildcard routes use middleware (`app.use(notFoundHandler)`) instead of deprecated `app.get('*')`.
12. **How do you keep API responses consistent?** — Every endpoint returns `{ success, message, data, meta? }` and centralized `errorHandler` formats failures consistently.
13. **What is Zod and why use `.strict()` on auth/profile schemas?** — Zod validates runtime JSON payloads. `.strict()` rejects unexpected fields like `role: 'ADMIN'` or `cgpa: 10`, blocking mass-assignment / privilege-escalation attacks.
14. **Why add `helmet` and `express-rate-limit`?** — Helmet sets secure HTTP headers (XSS/clickjacking/MIME protection), and rate limiting slows brute-force login attempts and API floods.
15. **How do you prevent CSV formula injection?** — `escapeCsvCell` prefixes values starting with `=`, `+`, `-`, or `@` with a single quote so Excel never executes user input as a formula.

## Authentication & Security
16. **Authentication vs. Authorization?** — Authentication verifies identity (login); authorization verifies permissions (Student cannot hit `/api/admin/*` → `403`).
17. **Why store JWT in an `HttpOnly` cookie instead of `localStorage`?** — JavaScript/XSS cannot steal an `HttpOnly` cookie, whereas `localStorage` is readable by any injected script.
18. **How do you prevent CSRF when using cookies?** — Double-submit CSRF cookie pattern: backend sets readable `scuh_csrf`, Axios sends it in `X-CSRF-Token`, and backend compares both using `crypto.timingSafeEqual`.
19. **Why `crypto.timingSafeEqual` instead of `===`?** — Prevents timing side-channel leaks by taking constant time regardless of where strings differ.
20. **How does `bcrypt` protect passwords?** — One-way adaptive hashing with a per-user random salt; plaintext passwords are never stored or returned.
21. **How do you revoke JWTs immediately on password change?** — We store `token_version` in PostgreSQL and inside the JWT payload (`tv`). Changing the password increments `token_version`, instantly invalidating all old tokens.
22. **Why do self-registered students start as `PENDING` with `cgpa = 0`?** — Prevents unauthorized claiming of campus access or fake self-reported CGPAs until an admin approves and sets verified academic data.

## PostgreSQL & Database Engineering
23. **Why not use the `postgres` superuser in Node.js?** — Principle of least privilege: the dedicated `smart_campus_app` role can manage only `smart_campus_db` and `smart_campus_test`.
24. **How do you prevent SQL injection?** — Parameterized queries (`$1, $2, ...`) separate SQL syntax from user values.
25. **Why use UUID primary keys?** — Avoids sequential integer ID enumeration and works safely across distributed systems.
26. **What is a partial unique index in your schema?** — `uq_timetables_one_published_per_section` enforces `WHERE status = 'PUBLISHED'`, allowing unlimited drafts/archives while guaranteeing exactly one live timetable per section.
27. **Why use `SELECT ... FOR UPDATE` in elective allocation & event registration?** — Row-level locking inside a transaction stops two simultaneous requests from reading the same remaining seat count and overbooking.
28. **What makes migrations & seeds idempotent?** — `schema_migrations` tracks applied `.sql` files, and `seed.ts` uses `ON CONFLICT ... DO NOTHING` / safe updates so re-running never creates duplicates.

## Algorithms & Testing
29. **Is your timetable generator Machine Learning?** — No! It is an honest, deterministic **constraint-based backtracking algorithm** with heuristic scoring (MRV ordering, day spread, load balance) and a timeout guard.
30. **How do you guarantee lab sessions don't cross breaks?** — Consecutive slot windows are built per day and validated so every slot in the slice has `slot_type === 'CLASS'`.
31. **Explain your deterministic elective tie-breaking rule.** — `CGPA DESC` → earliest preference `submitted_at ASC` → `register_number ASC`, guaranteeing identical results every run.
32. **How do automatic waitlist promotions work?** — When an allocation is cancelled inside a transaction, we lock the earliest `WAITING` eligible student for that elective who has no active allocation, promote them to `WAITLIST_PROMOTED`, and insert an in-app notification atomically.
