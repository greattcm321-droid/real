/*
# Fix deduct_prescription_stock_by_name RPC to match actual inventory_transactions schema

## Problem
The RPC inserted into columns `type`, `note`, `user_id` which don't exist on
inventory_transactions. Actual columns: transaction_type (check: in/out/dispense/adjustment),
remarks, created_by, reference_id. This caused dispensing completion to fail.

## Changes
Rewrite the function body so the transaction insert uses the real schema:
- transaction_type = 'dispense'
- reference_id = appointment id
- remarks = note text
- created_by = acting user uuid
Deduction logic unchanged: match herb_library_items by name, skip missing/insufficient rows.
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
            (herb_library_item_id, clinic_id, transaction_type, quantity,
             balance_after, reference_id, remarks, created_by)
        VALUES (
            matched.id,
            p_clinic_id,
            'dispense',
            (item_record.value ->> 'quantity')::numeric,
            matched.current_stock - (item_record.value ->> 'quantity')::numeric,
            p_appointment_id,
            '處方配藥扣減 - 預約: ' || COALESCE(p_appointment_id, 'N/A'),
            p_user_id
        );

        deducted := deducted + 1;
    END LOOP;

    RETURN deducted;
END;
$$;

REVOKE ALL ON FUNCTION deduct_prescription_stock_by_name(text, text, uuid, jsonb) FROM anon;
GRANT EXECUTE ON FUNCTION deduct_prescription_stock_by_name(text, text, uuid, jsonb) TO authenticated;
