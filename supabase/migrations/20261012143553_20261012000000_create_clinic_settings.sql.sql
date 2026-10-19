/*
# Create clinic_settings table

## Purpose
Stores clinic-wide configuration (name, address, phone, logo URL) as a single
row keyed by `id = 1`.  The admin settings page reads and updates this row.

## New Tables
- `clinic_settings`
  - `id`          (int, PK, default 1)  — singleton row
  - `name`        (text, not null)       — 診所名稱
  - `address`     (text, not null)       — 診所地址
  - `phone`       (text, not null)       — 電話號碼
  - `logo_url`    (text, nullable)       — Logo URL (optional)
  - `updated_at`  (timestamptz, default now())

## Seed
Inserts a default row with `id = 1` and placeholder values so the settings
page has data to load on first visit.

## Security
- RLS enabled.
- This app has a sign-in screen, so policies are scoped to `authenticated`.
  All authenticated clinic staff can read clinic settings.
  Only `clinic_admin` role can update.  (Role is read from the `users` table.)
- 4 separate policies: select / insert / update / delete.
*/

CREATE TABLE IF NOT EXISTS clinic_settings (
    id          int PRIMARY KEY DEFAULT 1,
    name        text NOT NULL,
    address     text NOT NULL,
    phone       text NOT NULL,
    logo_url    text,
    updated_at  timestamptz DEFAULT now(),
    CONSTRAINT clinic_settings_singleton CHECK (id = 1)
);

ALTER TABLE clinic_settings ENABLE ROW LEVEL SECURITY;

-- Seed the singleton row if it does not exist
INSERT INTO clinic_settings (id, name, address, phone)
VALUES (1, '杞子中醫診所', '香港中環德輔道中1號', '2525 0000')
ON CONFLICT (id) DO NOTHING;

-- SELECT: all authenticated staff can read
DROP POLICY IF EXISTS "select_clinic_settings" ON clinic_settings;
CREATE POLICY "select_clinic_settings"
ON clinic_settings FOR SELECT
TO authenticated
USING (true);

-- INSERT: clinic_admin only
DROP POLICY IF EXISTS "insert_clinic_settings" ON clinic_settings;
CREATE POLICY "insert_clinic_settings"
ON clinic_settings FOR INSERT
TO authenticated
WITH CHECK (
    EXISTS (
        SELECT 1 FROM users
        WHERE users.id = auth.uid()
        AND users.role = 'clinic_admin'
    )
);

-- UPDATE: clinic_admin only
DROP POLICY IF EXISTS "update_clinic_settings" ON clinic_settings;
CREATE POLICY "update_clinic_settings"
ON clinic_settings FOR UPDATE
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM users
        WHERE users.id = auth.uid()
        AND users.role = 'clinic_admin'
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1 FROM users
        WHERE users.id = auth.uid()
        AND users.role = 'clinic_admin'
    )
);

-- DELETE: clinic_admin only (not used by UI but provided for completeness)
DROP POLICY IF EXISTS "delete_clinic_settings" ON clinic_settings;
CREATE POLICY "delete_clinic_settings"
ON clinic_settings FOR DELETE
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM users
        WHERE users.id = auth.uid()
        AND users.role = 'clinic_admin'
    )
);
