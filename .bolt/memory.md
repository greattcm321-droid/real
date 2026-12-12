# Project memory

## Product intent & audience

- Vite + React SPA clinic management system (Admin console at `src/pages/admin/AdminDashboard.tsx`), users are clinic administrators.
- Data source is Supabase; multi-clinic via `useAuth().activeClinicId` scoping on every query.
- Admin dashboard must show live metrics, not static mock data (this was an explicit past fix): monthly appointments (excluding `cancelled`), total patients, monthly revenue (`payment_status='paid'`, sum `payment_details.totalAmount`, which may be a JSON string requiring parsing), pending payments count (`payment_status='pending'`).

## Brand personality & voice

- Traditional Chinese (zh-Hant) UI copy; currency in HK$.

## Visual design & UX direction

- Dashboard pattern: stat cards row, appointments list panel (time, patient name, status badge), a “today’s pending” panel (e.g. pending dispense via `dispense_status='pending'`, pending payments), and a link/button to `/admin/inventory`.
- Async panels require loading state (“載入中…”) and visible red error message on query failure.

## Decisions, constraints & rationale

- `vercel.json` at root with SPA rewrite `{"rewrites":[{"source":"/(.*)","destination":"/index.html"}]}` — required to avoid 404 on subpage refresh after Vercel deploy.
- Avoid variable name collisions when refactoring (e.g. `stats`); build must pass after changes; scope of edits kept minimal per user request (“其他功能不要改動”).
- JSON-typed columns (like `payment_details`) may be stored as strings — always handle both cases when aggregating.

## Open questions & assumptions

- Inventory alert semantics were reinterpreted as “today’s pending items” (dispense + payment counts); exact inventory-low-stock logic may still need definition.
- Assumes Supabase tables: `appointments`, `patients`, and payments with `payment_status` / `payment_details` fields, all keyed by clinic id.