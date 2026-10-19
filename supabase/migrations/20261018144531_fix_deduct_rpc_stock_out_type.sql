/*
# Align deduct_prescription_stock_by_name with actual inventory_transactions columns

## Problem
Previous version inserted into transaction_type/reference_id/remarks/created_by,
which don't exist in the deployed table. Real columns: type (check: stock_in/
stock_out/adjustment), user_id, note. Dispense failed at runtime.

## Changes
- INSERT uses type='stock_out', user_id, note (appointment id + remark text)
- Deduction logic unchanged: match by name, skip missing/insufficient stock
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
    qty numeric;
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

        qty := (item_record.value ->> 'quantity')::numeric;
        IF qty IS NULL OR qty <= 0 THEN
            CONTINUE;
        END IF;

        IF matched.current_stock < qty THEN
            CONTINUE;
        END IF;

        UPDATE herb_library_items
            SET current_stock = current_stock - qty,
                updated_at = now()
            WHERE id = matched.id;

        INSERT INTO inventory_transactions
            (herb_library_item_id, clinic_id, user_id, type, quantity, balance_after, note)
        VALUES (
            matched.id,
            p_clinic_id,
            p_user_id,
            'stock_out',
            qty,
            matched.current_stock - qty,
            '處方配藥扣減 - 預約: ' || COALESCE(p_appointment_id, 'N/A')
        );

        deducted := deducted + 1;
    END LOOP;

    RETURN deducted;
END;
$$;

REVOKE ALL ON FUNCTION deduct_prescription_stock_by_name(text, text, uuid, jsonb) FROM anon;
GRANT EXECUTE ON FUNCTION deduct_prescription_stock_by_name(text, text, uuid, jsonb) TO authenticated;
