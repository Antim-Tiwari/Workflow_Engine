# Deployment Guide (Render Node + Neon DB + Upstash Redis)

## 1. Environment Variables (`workflow-engine/.env`)

- **Prod**:
  - `DB_CONNECTION_STRING`: Neon DB pooled PostgreSQL connection string (`sslmode=require` enables SSL automatically)
  - `REDIS_URL`: Redis connection URL (`rediss://...` enables TLS automatically; paste without surrounding quotes in Render's UI)
- **Local fallback** (used when `DB_CONNECTION_STRING` / `REDIS_URL` are unset):
  - `DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD`, `DB_NAME`
  - `REDIS_HOST`, `REDIS_PORT`
- **Server & Notifications**:
  - `PORT` (default `3000`)
  - `RESEND_API_KEY`, `RESEND_FROM` (for `EMAIL` steps; `RESEND_FROM` defaults to `onboarding@resend.dev`)
  - `DISCORD_WEBHOOK_URL` (optional default webhook for `DISCORD` steps)

## 2. Database Migrations (Neon DB)

Run migrations against Neon DB manually from `workflow-engine/`:
```bash
npm run migration:run
```
Or use `npm run start:migrate:prod` as the start command to run pending migrations automatically on boot.

## 3. Backend (`workflow-engine`) on Render (Node Runtime)

- **Root Directory**: `workflow-engine`
- **Runtime**: `Node`
- **Build Command**: `npm ci --include=dev && npm run build`
- **Start Command**: `npm run start:migrate:prod`
- **Health Check Path**: `/health`

## 4. Frontend (`workflow_frontend`) on Render (Static Site)

- **Root Directory**: `workflow_frontend`
- **Build Command**: `npm ci --include=dev && npm run build`
- **Publish Directory**: `dist`
- **Environment Variable**: `VITE_API_URL` = your deployed backend URL (e.g. `https://workflow-engine.onrender.com`)
