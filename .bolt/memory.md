# Project memory

## Product intent & audience

- Vite + React SPA clinic management system (zh-Hant UI); roles include admin (dashboard at `src/pages/admin/AdminDashboard.tsx`) and doctor (dashboard at `src/pages/doctor/DoctorDashboard.tsx`, patients page `src/pages/doctor/DoctorPatients.tsx`).
- Data source is Supabase; multi-clinic via `useAuth().activeClinicId` scoping on every query.
- Admin dashboard must show live metrics, not static mock data (explicit past fix): monthly appointments (excluding `cancelled`), total patients, monthly revenue (`payment_status='paid'`, sum `payment_details.totalAmount`, possibly JSON string requiring parsing), pending payments count.
- Doctor patients page is strictly read-only: search by name/phone, list shows name/phone/last visit date, click opens read-only detail (basic info + visit history). No create/update/delete of patient data.
- Knowledge base (`src/pages/doctor/DoctorKnowledge.tsx`) is currently a placeholder page that accepts a topic URL param (e.g. 「知識庫 — 傷寒論」); real tabs/content not yet built.

## Brand personality & voice

- Traditional Chinese (zh-Hant) UI copy; currency in HK$.

## Visual design & UX direction

- Dashboard pattern: stat cards row, appointments list panel (time, patient name, status badge), “today’s pending” panel (dispense `dispense_status='pending'`, pending payments), link to `/admin/inventory`.
- Doctor dashboard has quick-entry buttons linking to /doctor/consultations and knowledge base topics.
- Async panels require loading state (“載入中…”) and visible red error message on query failure; follow existing theme styles.

## Decisions, constraints & rationale

- `vercel.json` at root with SPA rewrite `{"rewrites":[{"source":"/(.*)","destination":"/index.html"}` — required to avoid 404 on subpage refresh after Vercel deploy.
- Avoid variable name collisions when refactoring (e.g. `stats`); build must pass after changes; edits kept minimal per user request (“其他功能不要改動”); no publish or data deletion unless asked.
- JSON-typed columns (like `payment_details`) may be stored as strings — always handle both cases when aggregating.
- Before wiring routes/links or querying Supabase, inspect actual nav/routes (`src/App.tsx`, `src/components/layout/Sidebar.tsx`) and real table columns via `patientService` — do not guess field names.
- Last visit date for patients is computed from completed appointments.
- Quick-entry links pass topic via URL param so future knowledge base tabs can adopt the same params.

## Open questions & assumptions

- Inventory alert semantics were reinterpreted as “today’s pending items” (dispense + payment counts); exact low-stock logic may still need definition.
- Assumes Supabase tables: `appointments`, `patients` (name, phone, gender, birth date, email, ID, allergies, medical history), payments with `payment_status` / `payment_details`, all keyed by clinic id.
- Knowledge base lacks real content/tabs; topic-param linking is provisional until it’s built.