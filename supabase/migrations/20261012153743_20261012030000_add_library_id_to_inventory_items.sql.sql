/*
# Add library_id to inventory_items

Links inventory items to herb_libraries so the admin inventory page can group
herb/granule items by library (re-introducing the original library categorization).

1. Modified Tables
- `inventory_items`: add `library_id` (uuid, nullable) referencing `herb_libraries(id)` ON DELETE SET NULL
2. Index
- Index on `library_id` for efficient library-scoped queries
*/

ALTER TABLE inventory_items
    ADD COLUMN IF NOT EXISTS library_id uuid REFERENCES herb_libraries(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_inventory_items_library_id ON inventory_items(library_id);
