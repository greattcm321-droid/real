/*
# Fix RLS policies to include anon role

The frontend uses the anon key (not authenticated session) for Supabase queries.
The existing policies only allow `authenticated`, causing empty results.

1. Changes
- Drop and recreate all 8 policies on herb_libraries and herb_library_items.
- Change `TO authenticated` to `TO anon, authenticated` so the anon-key client can read/write.
*/

-- ─── herb_libraries ──────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "select_herb_libraries" ON herb_libraries;
CREATE POLICY "select_herb_libraries"
    ON herb_libraries FOR SELECT
    TO anon, authenticated
    USING (true);

DROP POLICY IF EXISTS "insert_herb_libraries" ON herb_libraries;
CREATE POLICY "insert_herb_libraries"
    ON herb_libraries FOR INSERT
    TO anon, authenticated
    WITH CHECK (true);

DROP POLICY IF EXISTS "update_herb_libraries" ON herb_libraries;
CREATE POLICY "update_herb_libraries"
    ON herb_libraries FOR UPDATE
    TO anon, authenticated
    USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "delete_herb_libraries" ON herb_libraries;
CREATE POLICY "delete_herb_libraries"
    ON herb_libraries FOR DELETE
    TO anon, authenticated
    USING (true);

-- ─── herb_library_items ──────────────────────────────────────────────────────
DROP POLICY IF EXISTS "select_herb_library_items" ON herb_library_items;
CREATE POLICY "select_herb_library_items"
    ON herb_library_items FOR SELECT
    TO anon, authenticated
    USING (true);

DROP POLICY IF EXISTS "insert_herb_library_items" ON herb_library_items;
CREATE POLICY "insert_herb_library_items"
    ON herb_library_items FOR INSERT
    TO anon, authenticated
    WITH CHECK (true);

DROP POLICY IF EXISTS "update_herb_library_items" ON herb_library_items;
CREATE POLICY "update_herb_library_items"
    ON herb_library_items FOR UPDATE
    TO anon, authenticated
    USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "delete_herb_library_items" ON herb_library_items;
CREATE POLICY "delete_herb_library_items"
    ON herb_library_items FOR DELETE
    TO anon, authenticated
    USING (true);

NOTIFY pgrst, 'reload schema';