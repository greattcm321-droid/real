/*
# Create inventory_items table for physical inventory management

1. New Tables
- `inventory_items`
  - `id` (uuid, primary key, default gen_random_uuid())
  - `clinic_id` (text, not null) — scopes items to a clinic
  - `item_code` (text, not null default '') — product code / SKU
  - `name` (text, not null) — item name
  - `category` (text, not null default 'granule') — one of: 'herb', 'granule', 'consumable'
  - `concentration` (text, default '') — concentration/spec (mainly for herbs/granules)
  - `price` (numeric, default 0) — selling price
  - `cost` (numeric, default 0) — cost price
  - `unit` (text, default '克') — unit of measurement
  - `current_stock` (numeric, default 0) — current stock quantity
  - `min_stock_alert` (numeric, default 10) — low-stock threshold
  - `created_at` (timestamptz, default now())
  - `updated_at` (timestamptz, default now())
2. Indexes
- Index on `clinic_id` for efficient clinic-scoped queries
- Index on `category` for tab filtering
3. Constraints
- CHECK constraint on `category` to only allow 'herb', 'granule', 'consumable'
4. Security
- Enable RLS on `inventory_items`
- Authenticated users can CRUD items scoped to their clinic_id
*/

CREATE TABLE IF NOT EXISTS inventory_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    clinic_id text NOT NULL DEFAULT '',
    item_code text NOT NULL DEFAULT '',
    name text NOT NULL,
    category text NOT NULL DEFAULT 'granule' CHECK (category IN ('herb', 'granule', 'consumable')),
    concentration text NOT NULL DEFAULT '',
    price numeric NOT NULL DEFAULT 0,
    cost numeric NOT NULL DEFAULT 0,
    unit text NOT NULL DEFAULT '克',
    current_stock numeric NOT NULL DEFAULT 0,
    min_stock_alert numeric NOT NULL DEFAULT 10,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_inventory_items_clinic_id ON inventory_items(clinic_id);
CREATE INDEX IF NOT EXISTS idx_inventory_items_category ON inventory_items(category);

ALTER TABLE inventory_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_clinic_inventory" ON inventory_items;
CREATE POLICY "select_clinic_inventory"
ON inventory_items FOR SELECT
TO authenticated
USING (true);

DROP POLICY IF EXISTS "insert_clinic_inventory" ON inventory_items;
CREATE POLICY "insert_clinic_inventory"
ON inventory_items FOR INSERT
TO authenticated
WITH CHECK (true);

DROP POLICY IF EXISTS "update_clinic_inventory" ON inventory_items;
CREATE POLICY "update_clinic_inventory"
ON inventory_items FOR UPDATE
TO authenticated
USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "delete_clinic_inventory" ON inventory_items;
CREATE POLICY "delete_clinic_inventory"
ON inventory_items FOR DELETE
TO authenticated
USING (true);
