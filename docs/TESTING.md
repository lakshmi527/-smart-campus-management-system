# Testing Guide & Verification Matrix

## Commands
```powershell
# Static & unit test suite (runs cleanly without DB credentials)
npm run typecheck
npm run lint
npm test
npm run build

# Full PostgreSQL integration suite (targets separate smart_campus_test DB)
npm run db:migrate --workspace=backend -- --db=smart_campus_test
$env:RUN_DB_TESTS="true"; npm test --workspace=backend; Remove-Item Env:RUN_DB_TESTS
```

## Automated Test Suites
- `backend/tests/health.test.ts` — API health, DB health safe response (no secret leak), error mapping, 404 shape
- `backend/tests/auth.unit.test.ts` — Zod validation, privilege-escalation rejection, JWT sign/verify/expiry, placeholder secret block, 401/403 route & CSRF guards
- `backend/tests/timetableSolver.test.ts` — Feasible lab+theory grid, consecutive lab block rule, break boundary respect, workload cap conflict, room capacity check, locked clash failure
- `backend/tests/electiveAllocator.test.ts` — CGPA DESC sorting, timestamp tie-break, register-number tie-break, overflow waitlisting, dept & eligibility filters, duplicate preference guard
- `backend/tests/helpers.test.ts` — CSV formula-injection neutralization, pagination clamping, slugify, PostgreSQL error mapping
- `backend/tests/database.integration.test.ts` — Seeded row counts & duplicate email uniqueness on `smart_campus_test`
- `backend/tests/auth.integration.test.ts` — Real Student/Faculty/Admin login, HttpOnly cookie check, RBAC 403 checks, wrong password 401, duplicate signup 409, pending approval block, bcrypt verification
- `frontend/src/utils/cn.test.ts` — UI class-name helper

## Manual Responsive & E2E Checklist
- Check widths: `375px` (mobile drawer), `768px` (tablet), `1366px` (laptop), `1920px` (desktop).
- Toggle **Dark / Light mode** and reload page (`F5`).
- Run full E2E flow: Student register → Admin approve → Student login → Admin generate & publish timetable → Student/Faculty view timetable → Elective ranking → Run & publish allocation → Cancel seat to verify auto waitlist promotion → Create & RSVP event → Join club → Check notifications & reports → Logout.
