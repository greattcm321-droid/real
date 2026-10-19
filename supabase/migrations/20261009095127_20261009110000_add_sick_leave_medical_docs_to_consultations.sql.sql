/*
# Add sick_leave and medical_documents columns to consultations

1. Modified Tables
- `consultations`: adds two nullable jsonb columns
  - `sick_leave` (jsonb, nullable) — stores sick leave data: { startDate, days, endDate, reason }
  - `medical_documents` (jsonb, nullable) — stores medical documents data: { pregnancyCert, referralLetter }

2. Security
- No RLS policy changes needed. Existing policies cover the new columns.
*/

ALTER TABLE consultations ADD COLUMN IF NOT EXISTS sick_leave jsonb DEFAULT NULL;
ALTER TABLE consultations ADD COLUMN IF NOT EXISTS medical_documents jsonb DEFAULT NULL;

NOTIFY pgrst, 'reload schema';
