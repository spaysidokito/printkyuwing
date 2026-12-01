-- ============================================
-- Fix Storage Bucket Setup
-- Run this if you get "The related resource does not exist" error
-- ============================================

-- Option 1: If you created bucket as 'print-files', rename it
UPDATE storage.buckets 
SET id = 'printqueue-files', name = 'printqueue-files'
WHERE id = 'print-files';

-- Option 2: If bucket doesn't exist, create it
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'printqueue-files',
  'printqueue-files',
  false,
  26214400,
  ARRAY['application/pdf', 'image/jpeg', 'image/png']
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = 26214400,
  allowed_mime_types = ARRAY['application/pdf', 'image/jpeg', 'image/png'];

-- Drop old policies
DROP POLICY IF EXISTS "Service role can upload print files" ON storage.objects;
DROP POLICY IF EXISTS "Service role can read print files" ON storage.objects;
DROP POLICY IF EXISTS "Service role can delete print files" ON storage.objects;
DROP POLICY IF EXISTS "Students can upload new print files to incoming paths" ON storage.objects;

-- Create new policies with correct bucket name
CREATE POLICY "Service role can upload print files" ON storage.objects
  FOR INSERT TO service_role
  WITH CHECK (bucket_id = 'printqueue-files');

CREATE POLICY "Service role can read print files" ON storage.objects
  FOR SELECT TO service_role
  USING (bucket_id = 'printqueue-files');

CREATE POLICY "Service role can delete print files" ON storage.objects
  FOR DELETE TO service_role
  USING (bucket_id = 'printqueue-files');

CREATE POLICY "Students can upload new print files to incoming paths"
ON storage.objects
FOR INSERT
TO anon
WITH CHECK (
  bucket_id = 'printqueue-files'
  AND name ~ '^incoming/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(pdf|jpg|png)$'
);

-- Verify bucket exists
SELECT id, name, public, file_size_limit FROM storage.buckets WHERE id = 'printqueue-files';
