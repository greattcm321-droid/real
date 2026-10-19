/*
# Add inventory columns to herb_library_items

Adds the stock-management columns that inventory_items has, so herb_library_items
can serve as the single source of truth for herb inventory (separate from
inventory_items which is now consumables-only).

Also adds a unique constraint on (library_id, item_id) to support upsert.
*/

ALTER TABLE herb_library_items
    ADD COLUMN IF NOT EXISTS unit TEXT NOT NULL DEFAULT '克',
    ADD COLUMN IF NOT EXISTS current_stock NUMERIC NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS min_stock_alert NUMERIC NOT NULL DEFAULT 10,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE UNIQUE INDEX IF NOT EXISTS unique_herb_library_item_id
ON herb_library_items (library_id, item_id);
