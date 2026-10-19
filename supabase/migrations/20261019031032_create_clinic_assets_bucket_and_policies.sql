/*
# Create clinic_assets storage bucket and access policies

1. Storage Bucket
- `clinic_assets`: public bucket for clinic logo images.

2. Security
- Enable read access for anon + authenticated (logos are displayed publicly).
- Allow authenticated users to upload/overwrite files scoped to their own clinic folder (`<clinic_id>/...`).
*/

INSERT INTO storage.buckets (id, name, public)
VALUES ('clinic_assets', 'clinic_assets', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "clinic_assets_public_read" ON storage.objects;
CREATE POLICY "clinic_assets_public_read"
ON storage.objects FOR SELECT
TO anon, authenticated
USING (bucket_id = 'clinic_assets');

DROP POLICY IF EXISTS "clinic_assets_authenticated_upload" ON storage.objects;
CREATE POLICY "clinic_assets_authenticated_upload"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'clinic_assets'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

DROP POLICY IF EXISTS "clinic_assets_authenticated_update" ON storage.objects;
CREATE POLICY "clinic_assets_authenticated_update"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'clinic_assets'
  AND (storage.foldername(name))[1] = auth.uid()::text
)
WITH CHECK (
  bucket_id = 'clinic_assets'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

DROP POLICY IF EXISTS "clinic_assets_authenticated_delete" ON storage.objects;
CREATE POLICY "clinic_assets_authenticated_delete"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'clinic_assets'
  AND (storage.foldername(name))[1] = auth.uid()::text
);