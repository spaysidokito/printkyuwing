# PrintQueue build plan

## Goal
Build PrintQueue as a mobile-first school print shop app. Students submit one or more files, see an automatic page-by-page estimate, and track their order. One shared admin login manages the queue, prices, settings, receipts, and daily totals. Student identification is satisfied by either a name or student ID; no separate admin profile is stored.

## Proposed database schema

- `print_orders`: order ID, private public-status token, queue number/position, student name and/or student ID, optional section/contact, copies, notes, status, paid state, total, submitted/updated timestamps. A validation rule requires at least one of name or student ID.
- `print_order_files`: order/file relationship, original filename, private storage path, MIME type, size, detected page count, and review flag.
- `print_order_pages`: one row per analyzed page, linked to a file, with page number, detected paper size, print type, color percentage/confidence, and the per-page price snapshot used for the order.
- `print_prices`: the nine page-type and paper-size rates, seeded from the brief and editable by the admin.
- `print_settings`: the shop name, open/paused state, upload limit, color threshold (15% initial), and file-retention days.
- `print_rate_limits`: short-lived hashed request counters to throttle upload-ticket and order-submission actions.

Each public order lookup uses an unguessable token and returns only the student-facing status fields. The file bucket remains private; student uploads use short-lived direct-upload tickets, while admin downloads require the shared admin session. Database policies and server checks prevent public access to other students’ contact details or files.

## Proposed source structure

```text
src/
  routes/
    index.tsx                 # student intake and estimate
    status.$token.tsx         # public-safe order status
    admin.tsx                 # admin sign-in and queue/settings workspace
    api/public/cleanup.ts     # authenticated scheduled file cleanup
  components/
    print/                    # upload, analysis progress, price breakdown
    admin/                    # queue rows, order editor, receipt, QR, settings
  lib/
    print.types.ts            # shared types and validation
    print-pricing.ts          # rate lookup and snapshot calculations
    print-analysis.ts         # browser PDF/image analysis helpers
    print.functions.ts        # public student and admin server functions
    admin-session.functions.ts# shared-password session operations
    admin-session.server.ts   # server-only session checks
```

Cloud-generated integration files remain managed and untouched. Database schema changes use the project’s migration tool; the private file bucket and its access policies use the Cloud storage workflow.

## Build sequence

1. Apply the schema, grants, row policies, initial nine prices, and a private upload bucket. Set up the shared admin gate without creating admin accounts or profiles.
2. Replace the home placeholder with the student flow: file upload, unsupported-format guidance, PDF/image page analysis, progress, per-page rates, editable copies, and a price summary that cannot be changed by the student.
3. Submit the validated snapshot and show a queue number. Add a public status page that refreshes every five seconds and exposes only status/receipt-safe details.
4. Add the admin workspace: sign-in, live queue, status/payment actions, editing and reordering, private downloads, printable receipts, rates/settings, public URL QR, and date-filtered CSV daily summary.
5. Add basic request throttling, configurable retention cleanup, setup notes, and focused tests for the specified rates and pricing rules. Verify the actual student and admin paths before completion.

## Technical details and boundaries

This project uses TanStack Start and Lovable Cloud. I’ll implement equivalent app behavior with Lovable Cloud database/storage and the project’s server functions; the supplied Next.js, Vercel Blob/Cron, Neon, and Prisma deployment instructions do not apply here. Browser analysis stays client-side; private admin/session checks run on the server. No profile table or per-admin role system is planned.
