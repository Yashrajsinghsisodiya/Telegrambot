# Community Requests — Telegram Mini App & Live Community Platform

A production-ready, modular Telegram Mini App platform built with React, TypeScript, Vite, Tailwind CSS, shadcn/ui, and an Express verification & BFF server.

The initial configured application is **Community Requests** (Loader Requests), and administrators can create, customize, and launch new campaigns (Feature Requests, Bug Reports, Polls, Feedback, Event Registrations, Custom Forms) directly from the Admin Dashboard without modifying source code.

---

## Architecture Overview

- **Frontend (`src/`)**: React 19 + TypeScript + Vite + Tailwind CSS + shadcn/ui + `@twa-dev/sdk`.
- **Centralized API Layer (`src/services/api/`)**: `ApiClient` selects a `BackendAdapter` (`ProxyAdapter`, `MakeAdapter`, `SupabaseAdapter`, or `LocalAdapter`) via `VITE_BACKEND_PROVIDER`.
- **Backend Verification & BFF (`server/`)**:
  - Validates Telegram `initData` HMAC-SHA256 signatures using `TELEGRAM_BOT_TOKEN`.
  - Issues short-lived signed session tokens (`SESSION_SECRET`) with expiration and logout revocation.
  - Enforces RBAC (`owner` > `admin` > `moderator`), rate limiting, Zod validation, and `Idempotency-Key` deduplication.
  - Dispatches automation events to **Make.com** webhooks (`MAKE_*_WEBHOOK_URL` + `MAKE_WEBHOOK_SECRET`) without exposing secrets to the frontend.
  - Persists records to a file-backed Data Store (`DATA_FILE_PATH`) with optional Supabase integration.

---

## Quick Start (Local Development)

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   ```bash
   cp .env.example .env
   ```
   Set `DEV_AUTH_ENABLED=true` for local browser preview (never enabled when `NODE_ENV=production`).

3. **Start the backend API server (Terminal 1):**
   ```bash
   npm run server
   ```

4. **Start the Vite frontend dev server (Terminal 2):**
   ```bash
   npm run dev
   ```
   Vite proxies `/api/*` requests to `http://127.0.0.1:3001`.

5. **Run automated tests & production build:**
   ```bash
   npm test
   npm run build
   ```

---

## Connecting to Your Telegram Bot (BotFather)

1. Open [@BotFather](https://t.me/BotFather) in Telegram and select or create your bot (`/newbot`).
2. Copy the **Bot Token** into your server `.env` as `TELEGRAM_BOT_TOKEN=...`.
3. Add your numeric Telegram User ID to `ADMIN_TELEGRAM_IDS=...` to grant Owner privileges.
4. Deploy the frontend over **HTTPS** (e.g. Vercel) and the backend API over **HTTPS** (e.g. Railway, Render, Fly.io, or Vercel Serverless).
5. In `@BotFather`, run `/newapp` (or `/setmenubutton`) and set the **Web App URL** to your HTTPS frontend URL.
6. Set `NODE_ENV=production`, `DEV_AUTH_ENABLED=false`, and a strong 64-character `SESSION_SECRET`.

---

## Additional Documentation

- [Make.com Webhook & Data Store Guide](docs/MAKE_INTEGRATION.md)
- [Environment Template](.env.example)
