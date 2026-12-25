# Deployment Guide (Production Preparation)

> No automatic deployment is performed by the assistant. Follow these steps when ready to publish.

## 1. PostgreSQL Database
- Provision a managed PostgreSQL 16/17 database (e.g., Supabase, Neon, Railway, or Render Postgres).
- Create a dedicated non-superuser app user.
- Apply migrations in order:
  ```bash
  npm run db:migrate
  ```
- **Never** run `npm run db:seed` in production (the script blocks `NODE_ENV=production`).

## 2. Backend (`backend/`)
- Build command: `npm run build --workspace=backend`
- Start command: `npm run start --workspace=backend`
- Required environment variables:
  - `NODE_ENV=production`
  - `PORT=5000` (or platform-assigned)
  - `CORS_ORIGIN=https://your-frontend-domain.com`
  - `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_SSL=true`
  - `JWT_SECRET` (cryptographically random 64+ chars)
  - `COOKIE_SECURE=true`

## 3. Frontend (`frontend/`)
- Build command: `npm run build --workspace=frontend`
- Output directory: `frontend/dist`
- Environment variable: `VITE_API_BASE_URL=https://your-backend-domain.com/api`
- Configure SPA fallback rewrite (`/* -> /index.html`) on Vercel/Netlify/Cloudflare Pages.
- **Note on cross-domain cookies:** Serving frontend & API under the same parent domain (e.g., `app.example.com` and `api.example.com`) avoids third-party cookie blocking.

## 4. Pre-Deployment Security Checklist
- [ ] `backend/.env` and `frontend/.env` excluded from Git
- [ ] Strong unique `JWT_SECRET`
- [ ] `COOKIE_SECURE=true` over HTTPS
- [ ] `DB_SSL=true` enabled
- [ ] Dev-only `/system-health` route automatically disabled in production builds (`import.meta.env.DEV`)
