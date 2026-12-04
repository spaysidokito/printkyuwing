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