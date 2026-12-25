# API Documentation — Smart Campus Utility Hub

**Base URL (local):** `http://localhost:5000/api`  
**Response Shape:** `{ success: boolean, message: string, data?: unknown, meta?: object, errors?: object }`  
**Auth Mechanism:** HTTP-only `scuh_access` JWT cookie + `X-CSRF-Token` header on mutating requests (`POST`/`PUT`/`PATCH`/`DELETE`).

## Health & System
| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| GET | `/health` | Public | API status, uptime, DB readiness, academic defaults |
| GET | `/health/database` | Public | Live PostgreSQL query check (200 or 503 safe JSON) |

## Authentication & Profile
| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| GET | `/auth/options` | Public | Departments, semesters & sections for student registration |
| POST | `/auth/register` | Public | Student-only pending signup (strict Zod, transaction) |
| POST | `/auth/login` | Public | Verifies bcrypt password, sets HttpOnly JWT + CSRF cookies |
| POST | `/auth/logout` | CSRF | Clears auth & CSRF cookies cleanly |
| GET | `/auth/me` | Auth | Returns logged-in user + role profile |
| POST | `/auth/change-password` | Auth + CSRF | Updates bcrypt hash & increments `token_version` |
| GET | `/profile` | Auth | User profile & notification preferences |
| PATCH | `/profile` | Auth + CSRF | Updates allowed personal details only (no CGPA/role) |

## Role Dashboards
| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| GET | `/dashboards/student` | STUDENT | CGPA, today's classes, electives, allocation, events, clubs, alerts |
| GET | `/dashboards/faculty` | FACULTY | Subjects, students, today's classes, workload chart, electives |
| GET | `/dashboards/admin` | ADMIN | Campus KPIs, dept charts, elective demand, audit activity |

## Admin Management (`/api/admin/*` — ADMIN only)
- `GET /students`, `GET /students/export/csv`, `POST /students`, `PATCH /students/:id`, `POST /students/:id/approve`, `POST /students/:id/reject`
- `GET /faculty`, `POST /faculty`, `PATCH /faculty/:id`, `GET /faculty/:id/availability`, `PUT /faculty/:id/availability`
- `GET /departments`, `POST /departments`, `PATCH /departments/:id`, `DELETE /departments/:id`
- `GET /subjects`, `POST /subjects`, `PATCH /subjects/:id`, `DELETE /subjects/:id`
- `GET /classrooms`, `POST /classrooms`, `PATCH /classrooms/:id`, `DELETE /classrooms/:id`
- `GET /academic`, `POST /semesters`, `POST /sections`, `PUT /settings/:key`, `GET /audit-logs`

## Faculty Academic Views (`/api/faculty/*` — FACULTY only)
- `GET /subjects`, `GET /students`, `GET /elective-students`

## Smart Timetable (`/api/timetables/*`)
| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| GET | `/my-student` | STUDENT | Published timetable for student's section |
| GET | `/my-faculty` | FACULTY | Published teaching schedule |
| GET | `/classroom/:classroomId` | ADMIN, FACULTY | Room schedule |
| GET | `/:id/export/ics` | Auth | iCalendar `.ics` download |
| GET | `/` | ADMIN | List all timetable versions |
| GET | `/:id` | ADMIN | Detailed timetable + slots |
| POST | `/generate` | ADMIN + CSRF | Constraint-based backtracking solver |
| PATCH | `/:id/entries/:entryId` | ADMIN + CSRF | Manual period edit with live clash revalidation |
| POST | `/:id/publish` | ADMIN + CSRF | Archives previous version, publishes & notifies users |
| DELETE | `/:id` | ADMIN + CSRF | Deletes draft timetables only |

## Electives & Allocation (`/api/electives/*`)
- `GET /` (all auth) — list electives & live seats
- `GET /my-preferences`, `PUT /my-preferences` (STUDENT) — rank & submit Top N preferences
- `POST /`, `PATCH /:id` (ADMIN) — manage electives
- `GET /admin/allocations`, `POST /admin/preview`, `POST /admin/run`, `POST /admin/publish`, `POST /admin/allocations/:id/cancel` (auto waitlist promotion), `GET /admin/export/csv`

## Events & Clubs
- Events: `GET /events`, `GET /events/my-registrations`, `POST /events` (Admin/Faculty), `PATCH /events/:id`, `POST /events/:id/register` (locked txn), `POST /events/:id/cancel`, `GET /events/:id/participants`, `PATCH /events/:id/participants/:regId`, `GET /events/:id/participants/export/csv`
- Clubs: `GET /clubs`, `POST /clubs` (Admin), `POST /clubs/:id/join`, `DELETE /clubs/:id/leave`, `GET /clubs/:id/members`, `PATCH /clubs/:id/members/:membershipId`, `GET /clubs/:id/announcements`, `POST /clubs/:id/announcements`

## Notifications & Reports
- `GET /notifications`, `PATCH /notifications/:id/read`, `POST /notifications/read-all`, `POST /notifications/broadcast` (Admin)
- `GET /reports/overview`, `GET /reports/export/departments` (Admin)
