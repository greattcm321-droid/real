/*
# Add independent discount column to consultations

1. Purpose
- Fixes a bug where repeatedly saving a draft or re-closing a consultation pushed
  a new "折扣" row into the billing JSONB array every save, so receipts showed
  duplicated discount line items.

2. New Columns
- `consultations.discount` (jsonb, nullable): stores the discount as its own
  attribute, e.g. {"type": "fixed" | "percentage", "value": number}. Null means
  no discount.

3. Modified Tables
- `consultations`: added `discount` jsonb column. The existing `billing` array
  must no longer contain any item named "折扣" or "Discount".

4. Security
- No RLS changes; the column inherits the table's existing policies.

5. Data cleanup
- Removes any historical rows named "折扣" / "Discount" from the `billing`
  arrays of existing records, so old duplicated discount entries no longer
  surface in receipts or when loading drafts.
*/

ALTER TABLE consultations ADD COLUMN IF NOT EXISTS discount jsonb;

UPDATE consultations
SET billing = COALESCE(
    (SELECT jsonb_agg(elem)
     FROM jsonb_array_elements(billing) AS elem
     WHERE elem->>'name' NOT IN ('折扣', 'Discount')),
    '[]'::jsonb
)
WHERE billing IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM jsonb_array_elements(billing) AS elem
    WHERE elem->>'name' IN ('折扣', 'Discount')
  );