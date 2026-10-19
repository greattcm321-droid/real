/*
# Fix clinic_assets write policies to scope by clinic folder

Replaces the user-id-scoped write policies with clinic-folder scoping:
a signed-in user may only upload/overwrite/delete files under the folder
named after their own clinic (`<clinic_id>/...`).
*/

DROP POLICY IF EXISTS "clinic_assets_authenticated_upload" ON storage.objects;
CREATE POLICY "clinic_assets_authenticated_upload"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'clinic_assets'
  AND (storage.foldername(name))[1] IN (
    SELECT clinic_id FROM public.users WHERE id = auth.uid()
  )
);

DROP POLICY IF EXISTS "clinic_assets_authenticated_update" ON storage.objects;
CREATE POLICY "clinic_assets_authenticated_update"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'clinic_assets'
  AND (storage.foldername(name))[1] IN (
    SELECT clinic_id FROM public.users WHERE id = auth.uid()
  )
)
WITH CHECK (
  bucket_id = 'clinic_assets'
  AND (storage.foldername(name))[1] IN (
    SELECT clinic_id FROM public.users WHERE id = auth.uid()
  )
);

DROP POLICY IF EXISTS "clinic_assets_authenticated_delete" ON storage.objects;
CREATE POLICY "clinic_assets_authenticated_delete"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'clinic_assets'
  AND (storage.foldername(name))[1] IN (
    SELECT clinic_id FROM public.users WHERE id = auth.uid()
  )
);