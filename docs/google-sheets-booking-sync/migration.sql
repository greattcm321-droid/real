-- Google Sheets「Booking List」同步 — 狀態表
-- 用法：喺正式 Supabase Dashboard → SQL Editor 貼上並執行。
-- （Bolt 環境無法存取正式項目，故以文件形式交付而非自動 migration。）

CREATE TABLE IF NOT EXISTS sheets_booking_sync (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    clinic_id text NOT NULL DEFAULT 'great-001',
    external_key text NOT NULL UNIQUE,
    system_id text,
    sync_status text NOT NULL DEFAULT 'error',
    last_message text NOT NULL DEFAULT '',
    last_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sheets_booking_sync_system_id_idx
    ON sheets_booking_sync (system_id)
    WHERE system_id IS NOT NULL;

-- 安全：RLS 開啟、無任何 anon/authenticated 政策（預設拒絕），
-- 只有 service_role（sheets-booking-sync Edge Function 內部）可存取。
ALTER TABLE sheets_booking_sync ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON sheets_booking_sync FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON sheets_booking_sync TO service_role;
