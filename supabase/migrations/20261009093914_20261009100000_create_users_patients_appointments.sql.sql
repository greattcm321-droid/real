/*
# Create users, patients, and appointments tables

1. New Tables
- `users`: clinic staff. id is uuid to match auth.users.id.
  - id (uuid, PK, references auth.users(id))
  - clinic_id (text), email (text), name (text), role (text)
  - avatar_url, specialization, reg_no, theme_key (text, nullable)
  - bookmarks (jsonb, default '[]')
  - created_at (timestamptz, default now())

- `patients`: patient records per clinic. id is text (gen_random_uuid cast).
  - clinic_id, name, gender, dob, phone, email, hkid, id_card_number, address
  - emergency_contact_name, emergency_contact_phone
  - allergies (jsonb), medical_history (text)
  - voucher_eligible (bool), voucher_balance (numeric)
  - assigned_doctor_id, notes, created_at

- `appointments`: booking records.
  - clinic_id, patient_id, patient_name, doctor_id, nurse_id
  - scheduled_at, duration, status, dispense_status, payment_status
  - payment_details (jsonb), type, notes, external_booking_id, source, date_str
  - created_at

2. Security
- RLS enabled on all three. Authenticated users get full CRUD (clinic-scoped in app logic).
*/

-- ─── users table ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS users (
    id              uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    clinic_id       text NOT NULL DEFAULT '',
    email           text NOT NULL DEFAULT '',
    name            text NOT NULL DEFAULT '',
    role            text NOT NULL DEFAULT 'doctor',
    avatar_url      text,
    specialization  text,
    bookmarks       jsonb NOT NULL DEFAULT '[]'::jsonb,
    reg_no          text,
    theme_key       text,
    created_at      timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE users ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "users_select_all" ON users;
CREATE POLICY "users_select_all" ON users FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "users_insert_all" ON users;
CREATE POLICY "users_insert_all" ON users FOR INSERT TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "users_update_all" ON users;
CREATE POLICY "users_update_all" ON users FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

-- ─── patients table ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS patients (
    id                      text PRIMARY KEY DEFAULT gen_random_uuid()::text,
    clinic_id               text NOT NULL DEFAULT '',
    name                    text NOT NULL DEFAULT '',
    gender                  text NOT NULL DEFAULT 'other',
    dob                     text NOT NULL DEFAULT '',
    phone                   text NOT NULL DEFAULT '',
    email                   text,
    hkid                    text,
    id_card_number          text,
    address                 text,
    emergency_contact_name  text,
    emergency_contact_phone text,
    allergies               jsonb DEFAULT '[]'::jsonb,
    medical_history         text DEFAULT '',
    voucher_eligible        boolean DEFAULT false,
    voucher_balance         numeric DEFAULT 0,
    assigned_doctor_id      text,
    notes                   text,
    created_at              timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE patients ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "patients_select_all" ON patients;
CREATE POLICY "patients_select_all" ON patients FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "patients_insert_all" ON patients;
CREATE POLICY "patients_insert_all" ON patients FOR INSERT TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "patients_update_all" ON patients;
CREATE POLICY "patients_update_all" ON patients FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

-- ─── appointments table ──────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS appointments (
    id                  text PRIMARY KEY DEFAULT gen_random_uuid()::text,
    clinic_id           text NOT NULL DEFAULT '',
    patient_id          text NOT NULL DEFAULT '',
    patient_name        text NOT NULL DEFAULT '',
    doctor_id           text NOT NULL DEFAULT '',
    nurse_id            text,
    scheduled_at        timestamptz NOT NULL DEFAULT now(),
    duration            integer NOT NULL DEFAULT 30,
    status              text NOT NULL DEFAULT 'pending',
    dispense_status     text DEFAULT 'pending',
    payment_status      text DEFAULT 'pending',
    payment_details     jsonb DEFAULT '{}'::jsonb,
    type                text NOT NULL DEFAULT 'initial',
    notes               text,
    external_booking_id text,
    source              text NOT NULL DEFAULT 'internal',
    date_str            text NOT NULL DEFAULT '',
    created_at          timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE appointments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "appts_select_all" ON appointments;
CREATE POLICY "appts_select_all" ON appointments FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "appts_insert_all" ON appointments;
CREATE POLICY "appts_insert_all" ON appointments FOR INSERT TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "appts_update_all" ON appointments;
CREATE POLICY "appts_update_all" ON appointments FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "appts_delete_all" ON appointments;
CREATE POLICY "appts_delete_all" ON appointments FOR DELETE TO authenticated USING (true);

CREATE INDEX IF NOT EXISTS idx_appointments_clinic_date ON appointments (clinic_id, date_str);
CREATE INDEX IF NOT EXISTS idx_appointments_doctor ON appointments (doctor_id);
CREATE INDEX IF NOT EXISTS idx_appointments_patient ON appointments (patient_id);
CREATE INDEX IF NOT EXISTS idx_patients_clinic ON patients (clinic_id);

NOTIFY pgrst, 'reload schema';
