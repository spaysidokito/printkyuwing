# PrintQueue

A mobile-first school print shop intake, page/color estimator, and queue management app built with TanStack Start and Lovable Cloud.

**Live app**: https://printkyuwing.lovable.app

## Features

- **Student intake (`/`)**: Drag-and-drop PDF, DOC, or DOCX files; Word documents are converted to PDF by the self-hosted converter before in-browser page-by-page paper size and color analysis.
- **Public order status (`/status/$token`)**: Unguessable ticket link with 5-second auto-refresh, queue position ahead of you, payment badge, and receipt-safe order summary.
- **Staff admin workspace (`/admin`)**: Shared-password encrypted session sign-in, live queue actions (`waiting`, `printing`, `ready`, `done`, `cancelled`), payment toggles, queue reordering, per-page override & total recalculation, private file downloads, printable receipts, 9-rate price matrix, shop settings (open/paused toggle, max file size, color threshold, retention days), counter QR poster, and date-filtered CSV export.
- **Scheduled retention cleanup (`/api/public/cleanup`)**: Authenticated cron endpoint that removes expired print files from private Cloud storage and cleans up old rate-limit counters.

## Required Secrets (Lovable Cloud / Local `.env`)

Configure these server secrets in Lovable Cloud (or in `.env` for local development — never commit secrets):

- `ADMIN_PASSWORD` — Shared staff password for `/admin`
- `SESSION_SECRET` — Random 32+ character string used to encrypt the admin session cookie
- `LOVABLE_CRON_SECRET` — Bearer secret checked by `/api/public/cleanup` (provided automatically when scheduled in Lovable Cloud)
- `DOC_CONVERTER_URL` — HTTPS origin of the self-hosted Word converter (see [converter setup](./services/word-converter/README.md))
- `DOC_CONVERTER_SHARED_SECRET` — Random 32+ character secret shared with the converter service

## Development

```sh
npm install
npm run dev
```

Verify types, tests, and production build:

```sh
npx tsc --noEmit
npm test
npm run build
```
