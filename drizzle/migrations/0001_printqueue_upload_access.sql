CREATE POLICY "Students can upload new print files to incoming paths"
ON storage.objects
FOR INSERT
TO anon
WITH CHECK (
  bucket_id = 'printqueue-files'
  AND name ~ '^incoming/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(pdf|jpg|png)$'
);