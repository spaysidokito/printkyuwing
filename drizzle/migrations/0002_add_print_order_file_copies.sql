ALTER TABLE public.print_order_files
ADD COLUMN copies integer NOT NULL DEFAULT 1
CHECK (copies BETWEEN 1 AND 999);