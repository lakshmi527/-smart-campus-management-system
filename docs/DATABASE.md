# Database Documentation — Smart Campus Utility Hub

**Database Engine:** PostgreSQL 17.12  
**Primary Database:** `smart_campus_db`  
**Separate Test Database:** `smart_campus_test`  
**Recommended Runtime User:** `smart_campus_app` _(dedicated non-superuser role)_

---

## 1. Entity-Relationship (ER) Diagram

```mermaid
erDiagram
    users ||--o| students : "has student profile"
    users ||--o| faculty : "has faculty profile"
    users ||--o{ notifications : "receives"
    users ||--o{ audit_logs : "performs"
    users ||--o{ event_registrations : "registers for"
    users ||--o{ club_memberships : "joins"

    departments ||--o{ sections : "contains"
    departments ||--o{ students : "enrolls"
    departments ||--o{ faculty : "employs"
    departments ||--o{ subjects : "offers"

    semesters ||--o{ sections : "schedules"
    semesters ||--o{ students : "tracks"
    semesters ||--o{ subjects : "groups"
    semesters ||--o{ electives : "runs"

    sections ||--o{ students : "contains"
    sections ||--o{ timetables : "owns"

    faculty ||--o{ subjects : "teaches"
    faculty ||--o{ faculty_availability : "sets"
    faculty ||--o{ electives : "coordinates"
    faculty ||--o{ clubs : "advises"

    time_slots ||--o{ faculty_availability : "defines"
    time_slots ||--o{ timetable_entries : "occupies"

    timetables ||--o{ timetable_entries : "contains"
    subjects ||--o{ timetable_entries : "scheduled in"
    faculty ||--o{ timetable_entries : "assigned to"
    classrooms ||--o{ timetable_entries : "hosted in"

    electives ||--o{ elective_preferences : "ranked by"
    electives ||--o{ elective_allocations : "allocated to"
    electives ||--o{ waitlists : "queues"

    students ||--o{ elective_preferences : "submits"
    students ||--o{ elective_allocations : "receives"
    students ||--o{ waitlists : "placed on"

    events ||--o{ event_registrations : "tracks"
    clubs ||--o{ club_memberships : "includes"
```

---

## 2. Tables Explained with Real-World College Examples

| Table                  | Real-World Example                                                         | Key Constraints & Purpose                                                    |
| ---------------------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `campus_settings`      | Admin sets working days = Mon–Sat, 8 periods × 50 min, Top 3 electives     | Key-value JSONB configuration (no permanent hardcoding)                      |
| `users`                | Login identity for any student, teacher, or admin                          | Unique lowercase `email`, `bcrypt` `password_hash`, `role` check             |
| `departments`          | **CSBS**, **CSE**, **IT**                                                  | Unique uppercase `code`, optional `hod_user_id`                              |
| `semesters`            | `Semester 5 (Odd 2026-27)`                                                 | Unique `(academic_year, semester_number)`, date order check                  |
| `sections`             | `CSBS Semester 5 Section A` (capacity 60)                                  | Unique `(department_id, semester_id, name)`                                  |
| `students`             | `Aarav Sharma`, Reg No `24CSBS001`, CGPA `9.42`                            | Separate from `users` so students cannot edit own CGPA/eligibility           |
| `faculty`              | `Dr. Aravind Nair`, `FAC-CSBS-001`, max 16 hrs/week                        | Unique `employee_code`, workload cap check                                   |
| `subjects`             | `CB3502 DBMS` (Theory), `CB3511 DBMS Lab` (2 consecutive periods)          | Links dept, semester, type (`THEORY`/`LAB`/`ELECTIVE`), weekly hours         |
| `classrooms`           | `CSBS-101` (Lecture, 65 seats), `LAB-AI-01` (Lab, 45 seats)                | Room type & positive capacity checks                                         |
| `time_slots`           | Mon Period 1 (`09:00–09:50`), Morning Break (`10:40–10:55`), Lunch         | Unique `(day_of_week, slot_order)`, end time > start time                    |
| `faculty_availability` | Marks when a teacher is free or unavailable for a slot                     | Unique `(faculty_id, time_slot_id)`                                          |
| `timetables`           | `CSBS-A Sem 5 Timetable v1` (`DRAFT` / `PUBLISHED`)                        | Partial unique index allows **only one** `PUBLISHED` version per section/sem |
| `timetable_entries`    | Mon P1: `DBMS` by `Prof. Raghavendra` in `CSBS-101`                        | Unique `(timetable_id, time_slot_id)` + faculty/room clash indexes           |
| `electives`            | `EL-AI-501 Artificial Intelligence` (8 seats, min CGPA 7.0)                | Deadline, capacity, eligible dept array, registration status                 |
| `elective_preferences` | `24CSBS001` ranks #1 AI, #2 ML, #3 Cloud                                   | Unique rank & unique elective per student per semester                       |
| `elective_allocations` | Final seat awarded with `cgpa_snapshot`                                    | Unique `(student_id, semester_id)` stops duplicate allocation                |
| `waitlists`            | Student queued at position #1 for full elective                            | Ordered queue for automatic promotion                                        |
| `events`               | `Smart Campus Hackathon 2026` at Main Auditorium                           | Capacity, registration deadline ≤ start time check                           |
| `event_registrations`  | Student RSVP (`REGISTERED`, `CANCELLED`, `ATTENDED`)                       | Unique `(event_id, user_id)` stops duplicate RSVPs                           |
| `clubs`                | `CSBS Innovation Hub`, `AI & Data Science Society`, `Cyber Security Forum` | Unique club name/slug, faculty coordinator                                   |
| `club_memberships`     | Student joins club as `MEMBER` / `COORDINATOR` / `LEAD`                    | Unique `(club_id, user_id)`                                                  |
| `notifications`        | "Timetable Published", "Elective Result Ready"                             | Unread index `(user_id, is_read, created_at DESC)`                           |
| `audit_logs`           | Records admin actions (seed, publish timetable, allocation runs)           | Immutable JSONB metadata log                                                 |
| `schema_migrations`    | Created automatically by `npm run db:migrate`                              | Tracks applied `.sql` filenames so migrations never double-run               |

---

## 3. Step-by-Step Local PostgreSQL Setup (Windows 11)

> **Security rule:** Never use the `postgres` superuser inside your Node.js app, and never paste real passwords into chat or GitHub.

### Step A — Open `psql` as your existing `postgres` superuser (one-time setup)

Open PowerShell and run:

```powershell
psql -U postgres -h localhost -p 5432
```

Enter your existing PostgreSQL password when prompted.

### Step B — Create the dedicated app user and both databases

Inside `psql`, replace `YOUR_STRONG_APP_PASSWORD` with your own private password (choose something unique that you remember):

```sql
CREATE ROLE smart_campus_app WITH LOGIN PASSWORD 'YOUR_STRONG_APP_PASSWORD';

CREATE DATABASE smart_campus_db OWNER smart_campus_app;
CREATE DATABASE smart_campus_test OWNER smart_campus_app;
```

Quit `psql`:

```sql
\q
```

_(Why `OWNER smart_campus_app`? In PostgreSQL 15+, the database owner gets permission to create tables inside the `public` schema safely without being a superuser!)_

### Step C — Create your private `backend/.env`

In PowerShell from the project root:

```powershell
Copy-Item backend\.env.example backend\.env
```

Open `backend\.env` in VS Code / Antigravity and update only `DB_PASSWORD` with the password you chose in Step B:

```env
DB_HOST=localhost
DB_PORT=5432
DB_NAME=smart_campus_db
DB_USER=smart_campus_app
DB_PASSWORD=YOUR_STRONG_APP_PASSWORD
TEST_DB_NAME=smart_campus_test
```

_(Confirm `backend/.env` is ignored by `.gitignore` — it already is!)_

---

## 4. Running Migrations, Seed Data & Verification

Run these from the **project root**:

```powershell
# 1. Create all tables, constraints, indexes & triggers on smart_campus_db
npm run db:migrate

# 2. Insert realistic Indian college development sample data (idempotent!)
npm run db:seed

# 3. Verify record counts and foreign-key integrity
npm run db:verify

# 4. (Optional) Re-run db:seed to prove zero duplicates are created
npm run db:seed
```

### Setting up & testing the separate Test Database

```powershell
npm run db:migrate --workspace=backend -- --db=smart_campus_test
npm run db:seed --workspace=backend -- --db=smart_campus_test
$env:RUN_DB_TESTS="true"; npm test --workspace=backend; Remove-Item Env:RUN_DB_TESTS
```

---

## 5. Development-Only Sample Login Accounts

> **Important:** These accounts are ONLY for local development and are blocked from seeding when `NODE_ENV=production`. All passwords are stored as `bcrypt` hashes — never plaintext.

- **Default Dev Password (unless overridden via `SEED_DEFAULT_PASSWORD`):** `Campus@Dev2026`
- **Admin:** `admin@smartcampus.edu.in` (`Meenakshi Sundaram`)
- **Faculty (8 total):** e.g. `aravind.nair@smartcampus.edu.in` (CSBS HOD), `deepika.menon@smartcampus.edu.in` (CSE HOD), `prakash.iyer@smartcampus.edu.in` (IT HOD)
- **Students (30 total):** e.g. `aarav.sharma@smartcampus.edu.in` (`24CSBS001`, CGPA `9.42`), `isha.kulkarni@smartcampus.edu.in` (`24CSE001`, CGPA `9.55`), `aishwarya.rao@smartcampus.edu.in` (`24IT001`, CGPA `9.28`)

_Note: Login UI & endpoints will be built in Phase 3._

---

## 6. How to View Your Tables in pgAdmin 4

1. Open **pgAdmin 4** from the Start Menu.
2. Expand **Servers → PostgreSQL 17 → Databases → `smart_campus_db`**.
3. Expand **Schemas → `public` → Tables** (you should see 24 tables).
4. Right-click any table (e.g., `students`) → **View/Edit Data → All Rows** to browse records visually!
5. Right-click `smart_campus_db` → **Query Tool** to run SQL like:
   ```sql
   SELECT d.code, COUNT(s.id) AS student_count
   FROM departments d
   LEFT JOIN students s ON s.department_id = d.id
   GROUP BY d.code
   ORDER BY d.code;
   ```
