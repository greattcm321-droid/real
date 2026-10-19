/*
# Add color column to herb_libraries

1. Changes
- Added `color` column (text, NOT NULL, default 'blue') to `herb_libraries`.
- This stores a color key (e.g. 'blue', 'emerald') that the admin can set per library.
- The prescription grid uses this color to visually distinguish herbs from different libraries.

2. Security
- No RLS policy changes needed — the existing CRUD policies on herb_libraries already cover the new column.
*/

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'herb_libraries' AND column_name = 'color'
    ) THEN
        ALTER TABLE herb_libraries ADD COLUMN color text NOT NULL DEFAULT 'blue';
    END IF;
END $$;