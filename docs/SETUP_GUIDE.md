# Setup Guide (Windows 11)

## Prerequisites
- Node.js `>= 20` (tested on `v24.14.1`) & npm `>= 10`
- PostgreSQL `17.12` running on `localhost:5432`
- Git

## Step-by-Step Setup
```powershell
# 1. Install workspace dependencies
npm install

# 2. Create local env files (never commit .env!)
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env

# 3. Generate a private JWT_SECRET and paste it into backend\.env
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"

# 4. Run all pending SQL migrations (001, 002, 003)
npm run db:migrate
npm run db:migrate --workspace=backend -- --db=smart_campus_test

# 5. Seed development data (idempotent)
npm run db:seed
npm run db:verify

# 6. Start both servers (Backend :5000 + Frontend :5173)
npm run dev
```

## Troubleshooting
- **`503 Authentication is not configured yet`**: Generate a 32+ char `JWT_SECRET` and replace the placeholder in `backend\.env`.
- **`CSRF check failed`**: Clear browser cookies for `localhost`, sign in again.
- **Database connection refused**: Confirm PostgreSQL 17 service is running in Windows Services (`services.msc`).
- **Migration skipped**: Normal! `schema_migrations` ensures each `.sql` file runs exactly once.
