/*
# Add unique constraint on (clinic_id, item_code) to inventory_items

Ensures that within a single clinic, item_code values are unique. This enables
upsert behavior via .upsert(..., { onConflict: 'item_code' }) so that re-importing
a CSV with the same item codes updates existing rows instead of throwing
"duplicate key value violates unique constraint".

1. Modified Tables
- `inventory_items`: add UNIQUE constraint on (clinic_id, item_code)
*/

CREATE UNIQUE INDEX IF NOT EXISTS unique_item_code
ON inventory_items (clinic_id, item_code);
