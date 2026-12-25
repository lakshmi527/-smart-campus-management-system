# User Manual — Smart Campus Utility Hub

## Development Login Accounts
See Section 5 of [DATABASE.md](./DATABASE.md) for the seeded student, faculty, and administrator email addresses and local dev-only password.

## Student Workflow
1. New students click **Create Student Account** (`/register`), pick department/semester/section, and submit.
2. Accounts stay **Pending** until approved by an Administrator.
3. After signing in (`/login`), students access:
   - **Dashboard:** CGPA, today's classes, elective allocation, events, clubs, alerts.
   - **My Timetable:** Weekly grid highlighting today's classes, lab blocks, Print/PDF, and `.ics` calendar download.
   - **Elective Selection:** Rank up to Top 3 electives (configurable) with up/down ordering before the deadline.
   - **My Allocations:** View allocated subject or waitlist queue position.
   - **Campus Events & My Registrations:** Search/filter, RSVP, cancel before event start.
   - **Clubs:** Request to join, view announcements, leave clubs.
   - **Notifications, Profile & Change Password.**

## Faculty Workflow
- **Dashboard:** Subjects, assigned students, weekly teaching load chart, today's classes.
- **My Schedule:** Published teaching grid across all sections + Print.
- **Assigned Subjects, My Students & Elective Students.**
- **Events & Clubs:** Create events, track participant attendance, export participant CSV, approve club membership requests, post club announcements.

## Administrator Workflow
- **Student Management:** Search, filter, add, edit CGPA/eligibility, approve/reject pending signups with reason, deactivate accounts, export CSV.
- **Faculty, Departments, Subjects, Classrooms & Settings:** Full academic configuration, availability tracking, configurable defaults (`elective_preference_limit`, `periods_per_day`), audit logs.
- **Timetable Generator:** Pick dept/sem/section → Generate Draft → Preview grid / review conflicts → Publish (archives old version & notifies users).
- **Elective Management & Allocation:** Manage electives → Run transactional CGPA allocation → Publish results → Cancel to trigger automatic waitlist promotion → Export CSV.
- **Reports & Analytics:** Interactive Recharts views, printable PDF report, department CSV export.
