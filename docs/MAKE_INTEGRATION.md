# Make.com Integration & Data Store Guide

All Make.com communication is executed server-side via `server/services/makeClient.ts`. Webhook URLs and `MAKE_WEBHOOK_SECRET` are **never** exposed to the browser.

## Required Server Environment Variables

```env
MAKE_SUBMIT_WEBHOOK_URL=https://hook.eu1.make.com/...
MAKE_RESULTS_WEBHOOK_URL=https://hook.eu1.make.com/...
MAKE_CONFIG_WEBHOOK_URL=https://hook.eu1.make.com/...
MAKE_ADMIN_WEBHOOK_URL=https://hook.eu1.make.com/...
MAKE_WEBHOOK_SECRET=your-shared-secret
```

Every outbound webhook request includes:
- Header `x-make-webhook-secret`: matches `MAKE_WEBHOOK_SECRET`
- Header `x-idempotency-key`: unique key per write operation to prevent duplicate processing
- JSON body `{ "action": "<operation>", "timestamp": "...", ...payload }`

## Supported Webhook Actions (13 Operations)

1. `submit_suggestion` -> `MAKE_SUBMIT_WEBHOOK_URL`
2. `submit_vote` -> `MAKE_SUBMIT_WEBHOOK_URL`
3. `fetch_public_results` -> `MAKE_RESULTS_WEBHOOK_URL`
4. `fetch_leaderboard` -> `MAKE_RESULTS_WEBHOOK_URL`
5. `fetch_user_history` -> `MAKE_RESULTS_WEBHOOK_URL`
6. `fetch_campaign_config` -> `MAKE_CONFIG_WEBHOOK_URL`
7. `update_campaign_settings` -> `MAKE_CONFIG_WEBHOOK_URL`
8. `update_application_settings` -> `MAKE_CONFIG_WEBHOOK_URL`
9. `admin_approve` -> `MAKE_ADMIN_WEBHOOK_URL`
10. `admin_reject` -> `MAKE_ADMIN_WEBHOOK_URL`
11. `admin_edit_submission` -> `MAKE_ADMIN_WEBHOOK_URL`
12. `fetch_admin_dashboard` -> `MAKE_ADMIN_WEBHOOK_URL`
13. `fetch_users` -> `MAKE_ADMIN_WEBHOOK_URL`

## Make.com Scenario Setup

For each webhook scenario:
1. Add **Webhooks > Custom Webhook** as the trigger.
2. Immediately add a **Filter** checking `x-make-webhook-secret` equals your `MAKE_WEBHOOK_SECRET`.
3. Add a **Router** branching on `action` (e.g., `submit_suggestion`, `submit_vote`).
4. Connect **Data Store** modules (`Applications`, `Campaigns`, `Submissions`, `Suggestions`, `Votes`, `Users`, `AdminUsers`, `AuditLogs`) using stable IDs (`submission_id`, `suggestion_id`, `campaign_id`).
5. Return a **Webhook Response** (`200 OK`, `Content-Type: application/json`, `{ "ok": true }`).
