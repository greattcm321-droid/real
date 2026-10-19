ALTER TABLE users ADD COLUMN IF NOT EXISTS appointment_interval integer DEFAULT 30;

COMMENT ON COLUMN users.appointment_interval IS '預約時間間隔（分鐘），可選 10/15/30，預設 30，僅醫師角色使用';
