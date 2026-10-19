/*
# Add deduct_prescription_stock_by_name RPC

## Problem
When a nurse completes dispensing, no stock is deducted and no inventory transaction
records are written. The existing `deduct_prescription_stock` RPC requires herb library
item UUIDs, but saved consultation prescriptions only store herb names and dosages.

## Changes
1. New function `deduct_prescription_stock_by_name(p_clinic_id text, p_appointment_id text,
   p_user_id uuid, p_items jsonb)`.
   - p_items format: [{"name": "<herb name>", "quantity": <grams to deduct>}]
   - For each item: finds the matching row in `herb_library_items` by name within the clinic
     (latest updated first), checks sufficient stock, deducts it, and inserts a
     `stock_out` record into `inventory_transactions`.
   - Items with no matching library row are skipped (herb not registered in the library
     should not block dispensing).
   - Insufficient stock does NOT raise — the row is skipped so dispensing can complete
     (low-stock was already acknowledged in the UI).
2. SECURITY DEFINER so it bypasses RLS for the atomic read-deduct-insert sequence.
   Only authenticated callers can execute it.

## Security
- Function restricted to `authenticated`; search_path pinned to public.
*/

CREATE OR REPLACE FUNCTION deduct_prescription_stock_by_name(
    p_clinic_id text,
    p_appointment_id text,
    p_user_id uuid,
    p_items jsonb
) RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    item_record record;
    matched record;
    deducted integer := 0;
BEGIN
    FOR item_record IN SELECT * FROM jsonb_array_elements(p_items) LOOP
        SELECT id, current_stock INTO matched
            FROM herb_library_items
            WHERE clinic_id = p_clinic_id
              AND name = (item_record.value ->> 'name')
            ORDER BY updated_at DESC NULLS LAST
            LIMIT 1;

        IF NOT FOUND THEN
            CONTINUE;
        END IF;

        IF matched.current_stock < (item_record.value ->> 'quantity')::numeric THEN
            CONTINUE;
        END IF;

        UPDATE herb_library_items
            SET current_stock = current_stock - (item_record.value ->> 'quantity')::numeric,
                updated_at = now()
            WHERE id = matched.id;

        INSERT INTO inventory_transactions
            (herb_library_item_id, clinic_id, user_id, type, quantity, balance_after, note)
        VALUES (
            matched.id,
            p_clinic_id,
            p_user_id,
            'stock_out',
            (item_record.value ->> 'quantity')::numeric,
            matched.current_stock - (item_record.value ->> 'quantity')::numeric,
            '處方配藥扣減 - 預約: ' || COALESCE(p_appointment_id, 'N/A')
        );

        deducted := deducted + 1;
    END LOOP;

    RETURN deducted;
END;
$$;

REVOKE ALL ON FUNCTION deduct_prescription_stock_by_name(text, text, uuid, jsonb) FROM anon;
GRANT EXECUTE ON FUNCTION deduct_prescription_stock_by_name(text, text, uuid, jsonb) TO authenticated;
