/*
# Fix clinic_logo persistence: relax storage write policy + unique clinic_id

1. Storage
- Previous write policies scoped uploads to folders matching the signer's
  clinic_id from the `users` table. When that table has no matching row,
  every upload is rejected, which is why saved logos never persisted.
- New policy: any authenticated user may upload/overwrite/delete files in
  the `clinic_assets` bucket (staff-only app, public read unchanged).

2. Database
- Add a unique constraint on `clinic_settings.clinic_id` so the settings
  row can be upserted safely by clinic code instead of a hardcoded row id.
*/

DROP POLICY IF EXISTS "clinic_assets_authenticated_upload" ON storage.objects;
CREATE POLICY "clinic_assets_authenticated_upload"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'clinic_assets');

DROP POLICY IF EXISTS "clinic_assets_authenticated_update" ON storage.objects;
CREATE POLICY "clinic_assets_authenticated_update"
ON storage.objects FOR UPDATE
TO authenticated
USING (bucket_id = 'clinic_assets')
WITH CHECK (bucket_id = 'clinic_assets');

DROP POLICY IF EXISTS "clinic_assets_authenticated_delete" ON storage.objects;
CREATE POLICY "clinic_assets_authenticated_delete"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'clinic_assets');

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'clinic_settings_clinic_id_key'
      AND conrelid = 'public.clinic_settings'::regclass
  ) THEN
    ALTER TABLE public.clinic_settings
      ADD CONSTRAINT clinic_settings_clinic_id_key UNIQUE (clinic_id);
  END IF;
END $$;