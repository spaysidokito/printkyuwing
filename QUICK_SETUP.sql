  -- ============================================
  -- PrintQueue Database Setup
  -- Copy this ENTIRE file and paste into Supabase SQL Editor
  -- ============================================

  -- Step 1: Create sequence for queue numbers
  CREATE SEQUENCE IF NOT EXISTS public.print_queue_number_seq START WITH 1;
  GRANT USAGE, SELECT ON SEQUENCE public.print_queue_number_seq TO service_role;

  -- Step 2: Create print_orders table
  CREATE TABLE IF NOT EXISTS public.print_orders (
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
  DROP POLICY IF EXISTS "Server actions manage print orders" ON public.print_orders;
  CREATE POLICY "Server actions manage print orders" ON public.print_orders
    FOR ALL TO service_role USING (true) WITH CHECK (true);

  -- Step 3: Create print_order_files table
  CREATE TABLE IF NOT EXISTS public.print_order_files (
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
  DROP POLICY IF EXISTS "Server actions manage print order files" ON public.print_order_files;
  CREATE POLICY "Server actions manage print order files" ON public.print_order_files
    FOR ALL TO service_role USING (true) WITH CHECK (true);

  -- Step 4: Create print_order_pages table
  CREATE TABLE IF NOT EXISTS public.print_order_pages (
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
  DROP POLICY IF EXISTS "Server actions manage print order pages" ON public.print_order_pages;
  CREATE POLICY "Server actions manage print order pages" ON public.print_order_pages
    FOR ALL TO service_role USING (true) WITH CHECK (true);

  -- Step 5: Create print_prices table
  CREATE TABLE IF NOT EXISTS public.print_prices (
    print_type text NOT NULL CHECK (print_type IN ('bw', 'color_s', 'color_l')),
    paper_size text NOT NULL CHECK (paper_size IN ('short', 'a4', 'long')),
    price_per_page numeric(10,2) NOT NULL CHECK (price_per_page >= 0),
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (print_type, paper_size)
  );
  GRANT ALL ON public.print_prices TO service_role;
  ALTER TABLE public.print_prices ENABLE ROW LEVEL SECURITY;
  DROP POLICY IF EXISTS "Server actions manage print prices" ON public.print_prices;
  CREATE POLICY "Server actions manage print prices" ON public.print_prices
    FOR ALL TO service_role USING (true) WITH CHECK (true);

  -- Step 6: Create print_settings table
  CREATE TABLE IF NOT EXISTS public.print_settings (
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
  DROP POLICY IF EXISTS "Server actions manage print settings" ON public.print_settings;
  CREATE POLICY "Server actions manage print settings" ON public.print_settings
    FOR ALL TO service_role USING (true) WITH CHECK (true);

  -- Step 7: Create print_rate_limits table
  CREATE TABLE IF NOT EXISTS public.print_rate_limits (
    identifier_hash text PRIMARY KEY,
    window_started_at timestamptz NOT NULL,
    request_count integer NOT NULL DEFAULT 0 CHECK (request_count >= 0),
    updated_at timestamptz NOT NULL DEFAULT now()
  );
  GRANT ALL ON public.print_rate_limits TO service_role;
  ALTER TABLE public.print_rate_limits ENABLE ROW LEVEL SECURITY;
  DROP POLICY IF EXISTS "Server actions manage print rate limits" ON public.print_rate_limits;
  CREATE POLICY "Server actions manage print rate limits" ON public.print_rate_limits
    FOR ALL TO service_role USING (true) WITH CHECK (true);

  -- Step 8: Insert default pricing data
  INSERT INTO public.print_prices (print_type, paper_size, price_per_page) VALUES
    ('bw', 'short', 2.00), ('bw', 'a4', 2.50), ('bw', 'long', 3.00),
    ('color_s', 'short', 3.00), ('color_s', 'a4', 3.00), ('color_s', 'long', 3.00),
    ('color_l', 'short', 5.00), ('color_l', 'a4', 6.00), ('color_l', 'long', 6.00)
  ON CONFLICT (print_type, paper_size) DO NOTHING;

  -- Step 9: Insert default settings
  INSERT INTO public.print_settings (id) VALUES (1)
  ON CONFLICT (id) DO NOTHING;

-- Step 10: Setup storage bucket for print files
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'printqueue-files',
  'printqueue-files',
  false,
  209715200,
  ARRAY['application/pdf', 'image/jpeg', 'image/png']
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = 209715200,
  allowed_mime_types = ARRAY['application/pdf', 'image/jpeg', 'image/png'];

-- Step 11: Setup storage policies
DROP POLICY IF EXISTS "Service role can upload print files" ON storage.objects;
CREATE POLICY "Service role can upload print files" ON storage.objects
  FOR INSERT TO service_role
  WITH CHECK (bucket_id = 'printqueue-files');

DROP POLICY IF EXISTS "Service role can read print files" ON storage.objects;
CREATE POLICY "Service role can read print files" ON storage.objects
  FOR SELECT TO service_role
  USING (bucket_id = 'printqueue-files');

DROP POLICY IF EXISTS "Service role can delete print files" ON storage.objects;
CREATE POLICY "Service role can delete print files" ON storage.objects
  FOR DELETE TO service_role
  USING (bucket_id = 'printqueue-files');

DROP POLICY IF EXISTS "Students can upload new print files to incoming paths" ON storage.objects;
CREATE POLICY "Students can upload new print files to incoming paths"
ON storage.objects
FOR INSERT
TO anon
WITH CHECK (
  bucket_id = 'printqueue-files'
  AND name ~ '^incoming/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(pdf|jpg|png)$'
););

  -- Done!
  SELECT 'PrintQueue database setup complete!' as status;
