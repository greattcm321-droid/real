/*
# Add inventory_item_id to inventory_transactions

## Problem
The `inventory_transactions` table was originally created with only `herb_library_item_id`
(NOT NULL) as the item reference. Consumable (non-herb) stock adjustments need to reference
`inventory_items` instead, but the `inventory_item_id` column did not exist — causing both
INSERT and SELECT queries for consumable transactions to fail with "column does not exist".

## Changes
1. Add `inventory_item_id` column (uuid, nullable, FK → inventory_items ON DELETE CASCADE).
2. Alter `herb_library_item_id` from NOT NULL to nullable, so consumable transactions
   (which have no herb library item) can be inserted.
3. Add an index on `inventory_item_id` for efficient lookups.
4. Add a CHECK constraint ensuring at least one of the two item FK columns is populated.

## Security
- No RLS policy changes — existing policies already allow anon + authenticated full CRUD.
*/

-- 1. Add inventory_item_id column
ALTER TABLE inventory_transactions
    ADD COLUMN IF NOT EXISTS inventory_item_id uuid REFERENCES inventory_items(id) ON DELETE CASCADE;

-- 2. Make herb_library_item_id nullable (consumables don't have a herb library item)
ALTER TABLE inventory_transactions
    ALTER COLUMN herb_library_item_id DROP NOT NULL;

-- 3. Index for consumable transaction lookups
CREATE INDEX IF NOT EXISTS idx_inventory_transactions_inventory_item_id
    ON inventory_transactions(inventory_item_id);

-- 4. Ensure at least one item reference is populated
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'check_item_reference'
    ) THEN
        ALTER TABLE inventory_transactions
            ADD CONSTRAINT check_item_reference
            CHECK (herb_library_item_id IS NOT NULL OR inventory_item_id IS NOT NULL);
    END IF;
END $$;
