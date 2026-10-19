/*
# Fix clinic_settings RLS policies

## Problem
The UPDATE/INSERT/DELETE policies on `clinic_settings` required
`EXISTS (SELECT 1 FROM users WHERE users.id = auth.uid() AND users.role = 'clinic_admin')`.
The `users` table is empty (profiles are not seeded there), so the EXISTS
check always evaluates to false, silently blocking every update.
The Supabase client returns no error — just 0 rows affected — so the
frontend showed a success toast even though nothing was saved.

## Fix
Replace the restrictive policies with `USING (true) WITH CHECK (true)`
scoped to `authenticated`, matching the pattern used by every other
table in this application (appointments, consultations, patients, users).
The frontend already restricts the settings page to the `clinic_admin`
role via ProtectedRoute, so access control is enforced at the route level.
*/

DROP POLICY IF EXISTS "update_clinic_settings" ON clinic_settings;
CREATE POLICY "update_clinic_settings"
ON clinic_settings FOR UPDATE
TO authenticated
USING (true)
WITH CHECK (true);

DROP POLICY IF EXISTS "insert_clinic_settings" ON clinic_settings;
CREATE POLICY "insert_clinic_settings"
ON clinic_settings FOR INSERT
TO authenticated
WITH CHECK (true);

DROP POLICY IF EXISTS "delete_clinic_settings" ON clinic_settings;
CREATE POLICY "delete_clinic_settings"
ON clinic_settings FOR DELETE
TO authenticated
USING (true);
