/*
# Create herb_libraries and herb_library_items tables

1. New Tables
- `herb_libraries`: stores drug library categories (one per CSV import).
  - id (uuid, PK)
  - clinic_id (text) — clinic identifier
  - name (text) — the library name, editable by admin; defaults to the uploaded CSV filename
  - created_at (timestamptz)
- `herb_library_items`: stores individual drug entries within a library.
  - id (uuid, PK)
  - library_id (uuid, FK to herb_libraries, ON DELETE CASCADE)
  - clinic_id (text) — clinic identifier
  - item_id (text) — 編號 (ID) from CSV
  - name (text) — 藥品名稱 (Name)
  - concentration (text) — 參考濃度 (Concentration)
  - price (numeric) — 售價 (Price)
  - cost (numeric) — 成本 (Cost)
  - created_at (timestamptz)

2. Indexes
- idx_herb_libraries_clinic on herb_libraries(clinic_id)
- idx_herb_library_items_library on herb_library_items(library_id)
- idx_herb_library_items_name on herb_library_items(name)

3. Security
- Enable RLS on both tables.
- Authenticated users can CRUD (clinic-level isolation handled in app logic).
*/

CREATE TABLE IF NOT EXISTS herb_libraries (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    clinic_id   text NOT NULL DEFAULT '',
    name        text NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_herb_libraries_clinic
    ON herb_libraries (clinic_id);

CREATE TABLE IF NOT EXISTS herb_library_items (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    library_id      uuid NOT NULL REFERENCES herb_libraries(id) ON DELETE CASCADE,
    clinic_id       text NOT NULL DEFAULT '',
    item_id         text NOT NULL DEFAULT '',
    name            text NOT NULL DEFAULT '',
    concentration   text NOT NULL DEFAULT '',
    price           numeric(10,2) NOT NULL DEFAULT 0,
    cost            numeric(10,2) NOT NULL DEFAULT 0,
    created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_herb_library_items_library
    ON herb_library_items (library_id);

CREATE INDEX IF NOT EXISTS idx_herb_library_items_name
    ON herb_library_items (name);

-- ─── RLS: herb_libraries ─────────────────────────────────────────────────────
ALTER TABLE herb_libraries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_herb_libraries" ON herb_libraries;
CREATE POLICY "select_herb_libraries"
    ON herb_libraries FOR SELECT
    TO authenticated
    USING (true);

DROP POLICY IF EXISTS "insert_herb_libraries" ON herb_libraries;
CREATE POLICY "insert_herb_libraries"
    ON herb_libraries FOR INSERT
    TO authenticated
    WITH CHECK (true);

DROP POLICY IF EXISTS "update_herb_libraries" ON herb_libraries;
CREATE POLICY "update_herb_libraries"
    ON herb_libraries FOR UPDATE
    TO authenticated
    USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "delete_herb_libraries" ON herb_libraries;
CREATE POLICY "delete_herb_libraries"
    ON herb_libraries FOR DELETE
    TO authenticated
    USING (true);

-- ─── RLS: herb_library_items ──────────────────────────────────────────────────
ALTER TABLE herb_library_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_herb_library_items" ON herb_library_items;
CREATE POLICY "select_herb_library_items"
    ON herb_library_items FOR SELECT
    TO authenticated
    USING (true);

DROP POLICY IF EXISTS "insert_herb_library_items" ON herb_library_items;
CREATE POLICY "insert_herb_library_items"
    ON herb_library_items FOR INSERT
    TO authenticated
    WITH CHECK (true);

DROP POLICY IF EXISTS "update_herb_library_items" ON herb_library_items;
CREATE POLICY "update_herb_library_items"
    ON herb_library_items FOR UPDATE
    TO authenticated
    USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "delete_herb_library_items" ON herb_library_items;
CREATE POLICY "delete_herb_library_items"
    ON herb_library_items FOR DELETE
    TO authenticated
    USING (true);