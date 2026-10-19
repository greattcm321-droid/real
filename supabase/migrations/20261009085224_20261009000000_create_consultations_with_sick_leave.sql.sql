/*
# Create consultations table with sick_leave support

1. New Tables
- `consultations`: stores TCM clinical records per appointment.
  - `id` (uuid PK)
  - `clinic_id` (text, not null) — clinic identifier
  - `appointment_id` (text, not null, unique) — one consultation per appointment
  - `patient_id` (text, not null) — patient identifier
  - `doctor_id` (text, not null) — doctor identifier
  - `clinical_notes` (jsonb) — structured clinical notes (chief complaint, diagnosis, etc.)
  - `prescription` (jsonb) — prescription formulas and herbs
  - `acupuncture` (jsonb) — acupuncture point selections
  - `other_treatments` (text) — free-text treatment notes
  - `billing` (jsonb) — billing line items
  - `sick_leave` (jsonb, nullable) — sick leave data: { startDate, days, endDate, reason }
  - `medical_documents` (jsonb, nullable) — medical documents data: { pregnancyCert, referralLetter }
  - `status` (text, 'draft' | 'completed')
  - `created_at`, `updated_at` (timestamptz)

2. Security
- Enable RLS on `consultations`.
- Authenticated users can SELECT/INSERT/UPDATE (clinic-scoped access via app logic).
*/

CREATE TABLE IF NOT EXISTS consultations (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    clinic_id        text NOT NULL,
    appointment_id   text NOT NULL,
    patient_id       text NOT NULL,
    doctor_id        text NOT NULL,

    clinical_notes   jsonb NOT NULL DEFAULT '{}'::jsonb,
    prescription     jsonb NOT NULL DEFAULT '{}'::jsonb,
    acupuncture      jsonb NOT NULL DEFAULT '[]'::jsonb,
    other_treatments text DEFAULT '',
    billing          jsonb NOT NULL DEFAULT '[]'::jsonb,
    sick_leave       jsonb DEFAULT NULL,
    medical_documents jsonb DEFAULT NULL,

    status           text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'completed')),

    created_at       timestamptz NOT NULL DEFAULT now(),
    updated_at       timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT consultations_appointment_id_key UNIQUE (appointment_id)
);

CREATE INDEX IF NOT EXISTS idx_consultations_clinic_patient
    ON consultations (clinic_id, patient_id);

CREATE INDEX IF NOT EXISTS idx_consultations_patient_status
    ON consultations (patient_id, status);

CREATE INDEX IF NOT EXISTS idx_consultations_created_at
    ON consultations (created_at DESC);

-- Auto-update updated_at trigger
CREATE OR REPLACE FUNCTION update_consultations_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_consultations_updated_at ON consultations;
CREATE TRIGGER trg_consultations_updated_at
    BEFORE UPDATE ON consultations
    FOR EACH ROW
    EXECUTE FUNCTION update_consultations_updated_at();

-- RLS
ALTER TABLE consultations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can SELECT consultations" ON consultations;
CREATE POLICY "Authenticated users can SELECT consultations"
    ON consultations FOR SELECT
    TO authenticated
    USING (true);

DROP POLICY IF EXISTS "Authenticated users can INSERT consultations" ON consultations;
CREATE POLICY "Authenticated users can INSERT consultations"
    ON consultations FOR INSERT
    TO authenticated
    WITH CHECK (true);

DROP POLICY IF EXISTS "Authenticated users can UPDATE consultations" ON consultations;
CREATE POLICY "Authenticated users can UPDATE consultations"
    ON consultations FOR UPDATE
    TO authenticated
    USING (true)
    WITH CHECK (true);
