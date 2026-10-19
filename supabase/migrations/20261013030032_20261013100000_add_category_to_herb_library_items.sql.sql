ALTER TABLE herb_library_items
    ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'herb';
