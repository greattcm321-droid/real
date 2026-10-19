import { supabase } from '../config/supabase'
import type { HerbLibrary, HerbLibraryItem } from '../types'

interface HerbLibraryRow {
    id: string
    name: string
    color: string
    category: string
    is_default?: boolean
    created_at: string
}

interface HerbLibraryItemRow {
    id: string
    library_id: string
    clinic_id: string
    item_id: string
    name: string
    concentration: string
    price: number
    cost: number
    unit: string
    current_stock: number
    min_stock_alert: number
    created_at: string
    updated_at: string
}

function toLibrary(row: HerbLibraryRow): HerbLibrary {
    return {
        id: row.id,
        clinicId: '',
        name: row.name,
        color: row.color || 'blue',
        category: row.category || 'herb',
        isDefault: row.is_default === true,
        createdAt: row.created_at,
    }
}

function toItem(row: HerbLibraryItemRow): HerbLibraryItem {
    return {
        id: row.id,
        libraryId: row.library_id,
        clinicId: row.clinic_id || '',
        itemId: row.item_id,
        name: row.name,
        concentration: row.concentration,
        price: Number(row.price) || 0,
        cost: Number(row.cost) || 0,
        unit: row.unit || '克',
        currentStock: Number(row.current_stock) || 0,
        minStockAlert: Number(row.min_stock_alert) || 0,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
    }
}

export interface HerbLibraryItemInput {
    itemId: string
    name: string
    concentration: string
    price: number
    cost: number
    unit: string
    currentStock: number
    minStockAlert: number
}

export const herbLibraryService = {
    async getLibraries(_clinicId?: string): Promise<HerbLibrary[]> {
        const { data, error } = await supabase
            .from('herb_libraries')
            .select('*')
            .order('created_at', { ascending: true })
        if (error) throw error
        return (data || []).map((r: any) => toLibrary(r as HerbLibraryRow))
    },

    async createLibrary(_clinicId: string, name: string, color: string = 'blue'): Promise<HerbLibrary> {
        const { data, error } = await supabase
            .from('herb_libraries')
            .insert({ name, color })
            .select('*')
            .single()
        if (error) throw error
        return toLibrary(data as HerbLibraryRow)
    },

    async renameLibrary(id: string, name: string): Promise<void> {
        const { error } = await supabase
            .from('herb_libraries')
            .update({ name })
            .eq('id', id)
        if (error) throw error
    },

    async updateLibraryColor(id: string, color: string): Promise<void> {
        const { error } = await supabase
            .from('herb_libraries')
            .update({ color })
            .eq('id', id)
        if (error) throw error
    },

    async updateLibraryCategory(id: string, category: string): Promise<void> {
        const { error } = await supabase
            .from('herb_libraries')
            .update({ category })
            .eq('id', id)
        if (error) throw error
    },

    async setDefaultLibrary(libraryId: string): Promise<void> {
        const { error: clearErr } = await supabase
            .from('herb_libraries')
            .update({ is_default: false })
            .neq('id', libraryId)
        if (clearErr) throw clearErr
        const { error } = await supabase
            .from('herb_libraries')
            .update({ is_default: true })
            .eq('id', libraryId)
        if (error) throw error
    },

    async deleteLibrary(id: string): Promise<void> {
        const { error } = await supabase
            .from('herb_libraries')
            .delete()
            .eq('id', id)
        if (error) throw error
    },

    // ── Items: read ─────────────────────────────────────────────────────────────

    async getItems(libraryId: string): Promise<HerbLibraryItem[]> {
        const { data, error } = await supabase
            .from('herb_library_items')
            .select('*')
            .eq('library_id', libraryId)
            .order('created_at', { ascending: true })
        if (error) throw error
        return (data || []).map((r: any) => toItem(r as HerbLibraryItemRow))
    },

    async getItemsByLibrary(libraryId: string): Promise<HerbLibraryItem[]> {
        return this.getItems(libraryId)
    },

    async getAllItems(libraryIds?: string[]): Promise<HerbLibraryItem[]> {
        let query = supabase.from('herb_library_items').select('*')
        if (libraryIds && libraryIds.length > 0) {
            query = query.in('library_id', libraryIds)
        }
        const { data, error } = await query.order('name', { ascending: true })
        if (error) throw error
        return (data || []).map((r: any) => toItem(r as HerbLibraryItemRow))
    },

    // ── Items: create / upsert ──────────────────────────────────────────────────

    async insertItem(libraryId: string, item: { itemId: string; name: string; concentration: string; price: number; cost: number }): Promise<HerbLibraryItem> {
        const { data, error } = await supabase
            .from('herb_library_items')
            .upsert({
                library_id: libraryId,
                item_id: item.itemId,
                name: item.name,
                concentration: item.concentration,
                price: item.price,
                cost: item.cost,
            }, { onConflict: 'library_id,item_id' })
            .select('*')
            .single()
        if (error) throw error
        return toItem(data as HerbLibraryItemRow)
    },

    async createItem(libraryId: string, input: HerbLibraryItemInput): Promise<HerbLibraryItem> {
        const { data, error } = await supabase
            .from('herb_library_items')
            .upsert({
                library_id: libraryId,
                item_id: input.itemId,
                name: input.name,
                concentration: input.concentration,
                price: input.price,
                cost: input.cost,
                unit: input.unit,
                current_stock: input.currentStock,
                min_stock_alert: input.minStockAlert,
            }, { onConflict: 'library_id,item_id' })
            .select('*')
            .single()
        if (error) throw error
        return toItem(data as HerbLibraryItemRow)
    },

    async batchCreateItems(libraryId: string, inputs: HerbLibraryItemInput[]): Promise<void> {
        const rows = inputs.map(it => ({
            library_id: libraryId,
            item_id: it.itemId,
            name: it.name,
            concentration: it.concentration,
            price: it.price,
            cost: it.cost,
            unit: it.unit,
            current_stock: it.currentStock,
            min_stock_alert: it.minStockAlert,
        }))
        const { error } = await supabase
            .from('herb_library_items')
            .upsert(rows, { onConflict: 'library_id,item_id' })
        if (error) throw error
    },

    // ── Items: update / delete / stock ───────────────────────────────────────────

    async updateItem(id: string, fields: Partial<Pick<HerbLibraryItem, 'itemId' | 'name' | 'concentration' | 'price' | 'cost' | 'unit' | 'currentStock' | 'minStockAlert'>>): Promise<void> {
        const update: Record<string, any> = { updated_at: new Date().toISOString() }
        if (fields.itemId !== undefined) update.item_id = fields.itemId
        if (fields.name !== undefined) update.name = fields.name
        if (fields.concentration !== undefined) update.concentration = fields.concentration
        if (fields.price !== undefined) update.price = fields.price
        if (fields.cost !== undefined) update.cost = fields.cost
        if (fields.unit !== undefined) update.unit = fields.unit
        if (fields.currentStock !== undefined) update.current_stock = fields.currentStock
        if (fields.minStockAlert !== undefined) update.min_stock_alert = fields.minStockAlert
        const { error } = await supabase
            .from('herb_library_items')
            .update(update)
            .eq('id', id)
        if (error) throw error
    },

    async adjustStock(id: string, newStock: number): Promise<void> {
        const { error } = await supabase
            .from('herb_library_items')
            .update({ current_stock: newStock, updated_at: new Date().toISOString() })
            .eq('id', id)
        if (error) throw error
    },

    async deleteItem(id: string): Promise<void> {
        const { error } = await supabase
            .from('herb_library_items')
            .delete()
            .eq('id', id)
        if (error) throw error
    },

    async deleteItemsByLibrary(libraryId: string): Promise<void> {
        const { error } = await supabase
            .from('herb_library_items')
            .delete()
            .eq('library_id', libraryId)
        if (error) throw error
    },

    async setCategoryByLibrary(libraryId: string, category: string): Promise<void> {
        const { error } = await supabase
            .from('herb_library_items')
            .update({ category, updated_at: new Date().toISOString() })
            .eq('library_id', libraryId)
        if (error) throw error
    },

    async setStockByLibrary(libraryId: string, stock: number): Promise<void> {
        const { error } = await supabase
            .from('herb_library_items')
            .update({ current_stock: stock, updated_at: new Date().toISOString() })
            .eq('library_id', libraryId)
        if (error) throw error
    },

    async setMinStockAlertByLibrary(libraryId: string, minStockAlert: number): Promise<void> {
        const { error } = await supabase
            .from('herb_library_items')
            .update({ min_stock_alert: minStockAlert, updated_at: new Date().toISOString() })
            .eq('library_id', libraryId)
        if (error) throw error
    },

    // ── Preserved alias (used by older code paths) ──────────────────────────────

    async batchInsertItems(_clinicId: string, libraryId: string, items: Omit<HerbLibraryItem, 'id' | 'libraryId' | 'clinicId' | 'createdAt' | 'updatedAt'>[]): Promise<void> {
        const rows = items.map(it => ({
            library_id: libraryId,
            item_id: it.itemId,
            name: it.name,
            concentration: it.concentration,
            price: it.price,
            cost: it.cost,
        }))
        const { error } = await supabase
            .from('herb_library_items')
            .upsert(rows, { onConflict: 'library_id,item_id' })
        if (error) throw error
    },

    // ── Transaction-aware stock adjustment ───────────────────────────────────

    async adjustStockWithTransaction(
        itemId: string,
        quantity: number,
        type: 'stock_in' | 'stock_out' | 'adjustment',
        clinicId: string,
        userId?: string,
        note?: string,
    ): Promise<number> {
        const { data: item, error: fetchErr } = await supabase
            .from('herb_library_items')
            .select('current_stock')
            .eq('id', itemId)
            .single()
        if (fetchErr) throw fetchErr

        const current = Number(item?.current_stock) || 0
        let newStock: number
        if (type === 'stock_in') {
            newStock = current + Math.abs(quantity)
        } else if (type === 'stock_out') {
            newStock = Math.max(0, current - Math.abs(quantity))
        } else {
            newStock = Math.max(0, quantity)
        }

        const { error: updateErr } = await supabase
            .from('herb_library_items')
            .update({ current_stock: newStock, updated_at: new Date().toISOString() })
            .eq('id', itemId)
        if (updateErr) throw updateErr

        const { error: txErr } = await supabase
            .from('inventory_transactions')
            .insert({
                herb_library_item_id: itemId,
                clinic_id: clinicId,
                created_by: userId || null,
                transaction_type: type,
                quantity: type === 'adjustment' ? newStock - current : Math.abs(quantity),
                balance_after: newStock,
                remarks: note || null,
            })
        if (txErr) throw txErr

        return newStock
    },

    async getTransactionHistory(itemId: string): Promise<InventoryTransaction[]> {
        const { data, error } = await supabase
            .from('inventory_transactions')
            .select('*')
            .eq('herb_library_item_id', itemId)
            .order('created_at', { ascending: false })
        if (error) throw error
        return (data || []).map((r: any): InventoryTransaction => ({
            id: r.id,
            herbLibraryItemId: r.herb_library_item_id,
            inventoryItemId: r.inventory_item_id,
            clinicId: r.clinic_id,
            userId: r.created_by,
            type: r.transaction_type,
            quantity: Number(r.quantity) || 0,
            balanceAfter: r.balance_after !== null ? Number(r.balance_after) : null,
            note: r.remarks || '',
            createdAt: r.created_at,
        }))
    },

    // ── Purchase orders ──────────────────────────────────────────────────────

    async createPurchaseOrder(
        clinicId: string,
        items: PurchaseOrderItemInput[],
        createdBy?: string,
    ): Promise<PurchaseOrder> {
        const poNumber = `PO-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`

        const { data: po, error: poErr } = await supabase
            .from('purchase_orders')
            .insert({
                clinic_id: clinicId,
                po_number: poNumber,
                status: 'pending',
                created_by: createdBy || null,
            })
            .select('*')
            .single()
        if (poErr) throw poErr

        const poId = po.id
        const rows = items.map(it => ({
            purchase_order_id: poId,
            herb_library_item_id: it.herbLibraryItemId,
            item_name: it.itemName,
            item_code: it.itemCode,
            current_stock: it.currentStock,
            min_stock_alert: it.minStockAlert,
            order_quantity: it.orderQuantity,
            unit: it.unit,
        }))
        const { error: itemsErr } = await supabase
            .from('purchase_order_items')
            .insert(rows)
        if (itemsErr) throw itemsErr

        return {
            id: poId,
            clinicId,
            poNumber,
            status: 'pending',
            createdAt: po.created_at,
            items: items,
        }
    },

// ── RPC: deduct prescription stock ────────────────────────────────────────

    async deductStockViaRPC(
        clinicId: string,
        appointmentId: string,
        userId: string | null,
        items: { itemId: string; quantity: number }[],
    ): Promise<void> {
        // 🔥 關鍵修復：將 quantity 改為 qty，對齊資料庫 RPC 的預期名稱
        const payload = items.map(it => ({
            item_id: it.itemId,
            qty: it.quantity, 
        }))
        
        const { error } = await supabase.rpc('deduct_prescription_stock', {
            p_clinic_id: clinicId,
            p_appointment_id: appointmentId,
            p_user_id: userId,
            p_items: payload, // Supabase 會自動處理 JSON 陣列
        })
        
        if (error) throw error
    },
  };

// ── Types for transactions and purchase orders ──────────────────────────────

export interface InventoryTransaction {
    id: string
    herbLibraryItemId: string | null
    inventoryItemId: string | null
    clinicId: string
    userId: string | null
    type: 'stock_in' | 'stock_out' | 'adjustment'
    quantity: number
    balanceAfter: number | null
    note: string
    createdAt: string
}

export interface PurchaseOrderItemInput {
    herbLibraryItemId: string
    itemName: string
    itemCode: string
    currentStock: number
    minStockAlert: number
    orderQuantity: number
    unit: string
}

export interface PurchaseOrder {
    id: string
    clinicId: string
    poNumber: string
    status: string
    createdAt: string
    items: PurchaseOrderItemInput[]
}
