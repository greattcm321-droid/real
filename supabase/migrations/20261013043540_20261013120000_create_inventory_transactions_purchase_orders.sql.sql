/*
# Create inventory_transactions, purchase_orders, purchase_order_items tables and deduct_prescription_stock RPC

## Overview
Adds inventory management infrastructure: transaction logging for stock adjustments,
purchase orders for reordering, and an RPC function for atomic prescription stock deduction.

## New Tables

### inventory_transactions
- `id` (uuid, PK)
- `herb_library_item_id` (uuid, FK → herb_library_items, ON DELETE CASCADE)
- `clinic_id` (text, not null)
- `user_id` (uuid, nullable — the user who made the adjustment)
- `type` (text: 'stock_in' | 'stock_out' | 'adjustment', not null)
- `quantity` (numeric, not null — amount changed)
- `balance_after` (numeric, nullable — stock level after the change)
- `note` (text, nullable)
- `created_at` (timestamptz, default now())

### purchase_orders
- `id` (uuid, PK)
- `clinic_id` (text, not null)
- `po_number` (text, unique, not null — auto-generated)
- `status` (text: 'pending' | 'received' | 'cancelled', default 'pending')
- `created_by` (uuid, nullable)
- `created_at` (timestamptz, default now())

### purchase_order_items
- `id` (uuid, PK)
- `purchase_order_id` (uuid, FK → purchase_orders, ON DELETE CASCADE)
- `herb_library_item_id` (uuid, FK → herb_library_items, ON DELETE SET NULL)
- `item_name` (text, not null)
- `item_code` (text, not null)
- `current_stock` (numeric, not null)
- `min_stock_alert` (numeric, not null)
- `order_quantity` (numeric, not null)
- `unit` (text, not null)

## RPC Function
- `deduct_prescription_stock(p_clinic_id text, p_appointment_id uuid, p_user_id uuid, p_items jsonb)`
  Atomically deducts stock for each item in p_items from herb_library_items.
  p_items format: [{"item_id": "<uuid>", "quantity": <number>}]
  Throws an exception if any item has insufficient stock.

## Security
- RLS enabled on all three new tables.
- Policies: anon + authenticated full CRUD (matches existing herb_library_items pattern).
- The RPC function is SECURITY DEFINER so it can update rows regardless of RLS.
*/

-- ── inventory_transactions ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS inventory_transactions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    herb_library_item_id uuid NOT NULL REFERENCES herb_library_items(id) ON DELETE CASCADE,
    clinic_id text NOT NULL DEFAULT '',
    user_id uuid,
    type text NOT NULL CHECK (type IN ('stock_in', 'stock_out', 'adjustment')),
    quantity numeric NOT NULL DEFAULT 0,
    balance_after numeric,
    note text,
    created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE inventory_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_inventory_transactions" ON inventory_transactions;
CREATE POLICY "select_inventory_transactions" ON inventory_transactions FOR SELECT
    TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "insert_inventory_transactions" ON inventory_transactions;
CREATE POLICY "insert_inventory_transactions" ON inventory_transactions FOR INSERT
    TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "update_inventory_transactions" ON inventory_transactions;
CREATE POLICY "update_inventory_transactions" ON inventory_transactions FOR UPDATE
    TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "delete_inventory_transactions" ON inventory_transactions;
CREATE POLICY "delete_inventory_transactions" ON inventory_transactions FOR DELETE
    TO anon, authenticated USING (true);

CREATE INDEX IF NOT EXISTS idx_inventory_transactions_item_id ON inventory_transactions(herb_library_item_id);
CREATE INDEX IF NOT EXISTS idx_inventory_transactions_created_at ON inventory_transactions(created_at DESC);

-- ── purchase_orders ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS purchase_orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    clinic_id text NOT NULL DEFAULT '',
    po_number text UNIQUE NOT NULL,
    status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'received', 'cancelled')),
    created_by uuid,
    created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE purchase_orders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_purchase_orders" ON purchase_orders;
CREATE POLICY "select_purchase_orders" ON purchase_orders FOR SELECT
    TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "insert_purchase_orders" ON purchase_orders;
CREATE POLICY "insert_purchase_orders" ON purchase_orders FOR INSERT
    TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "update_purchase_orders" ON purchase_orders;
CREATE POLICY "update_purchase_orders" ON purchase_orders FOR UPDATE
    TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "delete_purchase_orders" ON purchase_orders;
CREATE POLICY "delete_purchase_orders" ON purchase_orders FOR DELETE
    TO anon, authenticated USING (true);

CREATE INDEX IF NOT EXISTS idx_purchase_orders_clinic_id ON purchase_orders(clinic_id);

-- ── purchase_order_items ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS purchase_order_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    purchase_order_id uuid NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
    herb_library_item_id uuid REFERENCES herb_library_items(id) ON DELETE SET NULL,
    item_name text NOT NULL DEFAULT '',
    item_code text NOT NULL DEFAULT '',
    current_stock numeric NOT NULL DEFAULT 0,
    min_stock_alert numeric NOT NULL DEFAULT 0,
    order_quantity numeric NOT NULL DEFAULT 0,
    unit text NOT NULL DEFAULT '克'
);

ALTER TABLE purchase_order_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_purchase_order_items" ON purchase_order_items;
CREATE POLICY "select_purchase_order_items" ON purchase_order_items FOR SELECT
    TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "insert_purchase_order_items" ON purchase_order_items;
CREATE POLICY "insert_purchase_order_items" ON purchase_order_items FOR INSERT
    TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "update_purchase_order_items" ON purchase_order_items;
CREATE POLICY "update_purchase_order_items" ON purchase_order_items FOR UPDATE
    TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "delete_purchase_order_items" ON purchase_order_items;
CREATE POLICY "delete_purchase_order_items" ON purchase_order_items FOR DELETE
    TO anon, authenticated USING (true);

CREATE INDEX IF NOT EXISTS idx_purchase_order_items_po_id ON purchase_order_items(purchase_order_id);

-- ── Sequence for PO numbers ──────────────────────────────────────────────────
CREATE SEQUENCE IF NOT EXISTS po_number_seq START 1;

-- ── deduct_prescription_stock RPC ───────────────────────────────────────────
CREATE OR REPLACE FUNCTION deduct_prescription_stock(
    p_clinic_id text,
    p_appointment_id uuid,
    p_user_id uuid,
    p_items jsonb
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    item_record record;
    current_stock_val numeric;
    deduct_qty numeric;
BEGIN
    FOR item_record IN SELECT * FROM jsonb_array_elements(p_items) LOOP
        deduct_qty := (item_record.value ->> 'quantity')::numeric;
        SELECT current_stock INTO current_stock_val
            FROM herb_library_items
            WHERE id = (item_record.value ->> 'item_id')::uuid;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Item % not found', item_record.value ->> 'item_id';
        END IF;

        IF current_stock_val < deduct_qty THEN
            RAISE EXCEPTION 'Insufficient stock for item %: have %, need %',
                item_record.value ->> 'item_id', current_stock_val, deduct_qty;
        END IF;

        UPDATE herb_library_items
            SET current_stock = current_stock - deduct_qty,
                updated_at = now()
            WHERE id = (item_record.value ->> 'item_id')::uuid;

        INSERT INTO inventory_transactions (herb_library_item_id, clinic_id, user_id, type, quantity, balance_after, note)
        VALUES (
            (item_record.value ->> 'item_id')::uuid,
            p_clinic_id,
            p_user_id,
            'stock_out',
            deduct_qty,
            current_stock_val - deduct_qty,
            'Prescription deduction - appointment: ' || COALESCE(p_appointment_id::text, 'N/A')
        );
    END LOOP;
END;
$$;
