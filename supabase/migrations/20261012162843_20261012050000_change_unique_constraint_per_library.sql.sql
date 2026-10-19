/*
# Change unique constraint to be per-library

The previous unique constraint was (clinic_id, item_code) which prevented the same
item_code from existing in different herb libraries. Now we use two partial indexes:

1. For items WITH a library_id: unique on (clinic_id, library_id, item_code)
   → same item_code allowed in different libraries
2. For items WITHOUT a library_id (consumables): unique on (clinic_id, item_code)
   → same item_code still updates via upsert
*/

DROP INDEX IF EXISTS unique_item_code;

CREATE UNIQUE INDEX IF NOT EXISTS unique_item_code_per_library
ON inventory_items (clinic_id, library_id, item_code)
WHERE library_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS unique_item_code_no_library
ON inventory_items (clinic_id, item_code)
WHERE library_id IS NULL;
