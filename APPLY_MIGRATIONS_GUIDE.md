# How to Apply Database Migrations

Your app is failing to load because the database tables don't exist yet. Here's how to fix it:

## Option 1: Via Supabase Dashboard (Recommended - 5 minutes)

### Step 1: Open Supabase Dashboard

1. Go to https://supabase.com/dashboard
2. Log in to your account
3. Select project: **xavtejsvtratxqfhcnej**

### Step 2: Open SQL Editor

1. In the left sidebar, click **SQL Editor**
2. Click **New query** button

### Step 3: Run First Migration

1. Copy the contents of `drizzle/migrations/0000_printqueue_core_tables.sql`
2. Paste into the SQL editor
3. Click **Run** (or press Ctrl+Enter)
4. Wait for "Success" message

### Step 4: Run Second Migration

1. Click **New query** again
2. Copy the contents of `drizzle/migrations/0001_printqueue_upload_access.sql`
3. Paste into the SQL editor
4. Click **Run**
5. Wait for "Success" message

### Step 5: Verify

1. In the left sidebar, click **Table Editor**
2. You should see these tables:
   - print_orders
   - print_order_files
   - print_order_pages
   - print_prices
   - print_settings
   - print_rate_limits

### Step 6: Refresh Your App

1. Go back to http://localhost:8080/
2. Refresh the page
3. The app should now load successfully! 🎉

---

## Option 2: Quick Copy-Paste Guide

If you prefer, here are the exact steps with the SQL ready to copy:

### Migration 1: Create Core Tables

```sql
CREATE SEQUENCE public.print_queue_number_seq START WITH 1;
GRANT USAGE, SELECT ON SEQUENCE public.print_queue_number_seq TO service_role;

CREATE TABLE public.print_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  status_token uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  queue_number bigint NOT NULL UNIQUE DEFAULT nextval('public.print_queue_number_seq'),
  queue_position bigint NOT NULL DEFAULT 0,
  student_name text,
  student_id text,
  section text,
  contact text,
  copies integer NOT NULL DEFAULT 1 CHECK (copies BETWEEN 1 AND 999),
  notes text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'printing', 'ready', 'done', 'cancelled')),
  is_paid boolean NOT NULL DEFAULT false,
  paid_at timestamptz,
  total_amount numeric(10,2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  submitted_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT print_orders_student_identity_check CHECK (
    length(trim(coalesce(student_name, ''))) > 0 OR length(trim(coalesce(student_id, ''))) > 0
  )
);
GRANT ALL ON public.print_orders TO service_role;
ALTER TABLE public.print_orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Server actions manage print orders" ON public.print_orders
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE TABLE public.print_order_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.print_orders(id) ON DELETE CASCADE,
  original_name text NOT NULL,
  storage_path text NOT NULL UNIQUE,
  mime_type text NOT NULL CHECK (mime_type IN ('application/pdf', 'image/jpeg', 'image/png')),
  file_size_bytes bigint NOT NULL CHECK (file_size_bytes > 0),
  page_count integer NOT NULL DEFAULT 0 CHECK (page_count >= 0),
  needs_review boolean NOT NULL DEFAULT false,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.print_order_files TO service_role;
ALTER TABLE public.print_order_files ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Server actions manage print order files" ON public.print_order_files
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE TABLE public.print_order_pages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  file_id uuid NOT NULL REFERENCES public.print_order_files(id) ON DELETE CASCADE,
  page_number integer NOT NULL CHECK (page_number > 0),
  paper_size text NOT NULL CHECK (paper_size IN ('short', 'a4', 'long', 'unknown')),
  print_type text NOT NULL CHECK (print_type IN ('bw', 'color_s', 'color_l')),
  color_percent numeric(6,3) NOT NULL DEFAULT 0 CHECK (color_percent BETWEEN 0 AND 100),
  confidence numeric(5,4) NOT NULL DEFAULT 1 CHECK (confidence BETWEEN 0 AND 1),
  unit_price_snapshot numeric(10,2) NOT NULL CHECK (unit_price_snapshot >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (file_id, page_number)
);
GRANT ALL ON public.print_order_pages TO service_role;
ALTER TABLE public.print_order_pages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Server actions manage print order pages" ON public.print_order_pages
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE TABLE public.print_prices (
  print_type text NOT NULL CHECK (print_type IN ('bw', 'color_s', 'color_l')),
  paper_size text NOT NULL CHECK (paper_size IN ('short', 'a4', 'long')),
  price_per_page numeric(10,2) NOT NULL CHECK (price_per_page >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (print_type, paper_size)
);
GRANT ALL ON public.print_prices TO service_role;
ALTER TABLE public.print_prices ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Server actions manage print prices" ON public.print_prices
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE TABLE public.print_settings (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  shop_name text NOT NULL DEFAULT 'PrintQueue',
  queue_open boolean NOT NULL DEFAULT true,
  max_file_size_bytes bigint NOT NULL DEFAULT 209715200 CHECK (max_file_size_bytes BETWEEN 1048576 AND 209715200),
  color_threshold_percent numeric(5,2) NOT NULL DEFAULT 15 CHECK (color_threshold_percent BETWEEN 0.1 AND 100),
  file_retention_days integer NOT NULL DEFAULT 30 CHECK (file_retention_days BETWEEN 1 AND 365),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.print_settings TO service_role;
ALTER TABLE public.print_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Server actions manage print settings" ON public.print_settings
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE TABLE public.print_rate_limits (
  identifier_hash text PRIMARY KEY,
  window_started_at timestamptz NOT NULL,
  request_count integer NOT NULL DEFAULT 0 CHECK (request_count >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.print_rate_limits TO service_role;
ALTER TABLE public.print_rate_limits ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Server actions manage print rate limits" ON public.print_rate_limits
  FOR ALL TO service_role USING (true) WITH CHECK (true);

INSERT INTO public.print_prices (print_type, paper_size, price_per_page) VALUES
  ('bw', 'short', 2.00), ('bw', 'a4', 2.50), ('bw', 'long', 3.00),
  ('color_s', 'short', 3.00), ('color_s', 'a4', 3.00), ('color_s', 'long', 3.00),
  ('color_l', 'short', 5.00), ('color_l', 'a4', 6.00), ('color_l', 'long', 6.00);

INSERT INTO public.print_settings (id) VALUES (1);
```

### Migration 2: Configure Storage Access

```sql
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'print-files',
  'print-files',
  false,
  209715200,
  ARRAY['application/pdf', 'image/jpeg', 'image/png']
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = 209715200,
  allowed_mime_types = ARRAY['application/pdf', 'image/jpeg', 'image/png'];

CREATE POLICY "Service role can upload print files" ON storage.objects
  FOR INSERT TO service_role
  WITH CHECK (bucket_id = 'print-files');

CREATE POLICY "Service role can read print files" ON storage.objects
  FOR SELECT TO service_role
  USING (bucket_id = 'print-files');

CREATE POLICY "Service role can delete print files" ON storage.objects
  FOR DELETE TO service_role
  USING (bucket_id = 'print-files');
```

---

## Troubleshooting

### "Relation already exists" error

This means tables are already created. Skip to Step 6 and refresh your app.

### "Permission denied" error

Make sure you're logged into the correct Supabase account and selected the right project.

### App still doesn't load after migrations

1. Check browser console for errors (F12)
2. Check dev server terminal for errors
3. Verify all 6 tables exist in Table Editor
4. Try stopping (Ctrl+C) and restarting dev server: `npm run dev`

### Need help?

The migration files are located at:

- `drizzle/migrations/0000_printqueue_core_tables.sql`
- `drizzle/migrations/0001_printqueue_upload_access.sql`

You can open these files and copy their contents directly.

---

## After Migrations are Applied

Once successful, you can:

1. **Test Student Flow**
   - Go to http://localhost:8080/
   - Upload a PDF, or a DOC/DOCX file after configuring the Word conversion service
   - See the page analysis and pricing
   - Submit an order

2. **Test Admin Access**
   - Go to http://localhost:8080/admin
   - Login with password: `printqueue-admin`
   - View the queue
   - Manage orders

3. **Test Status Page**
   - After submitting an order, you'll get a status link
   - Open it to see real-time queue position

Happy printing! 🖨️✨
