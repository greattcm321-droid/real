import { supabase } from '../config/supabase'
import type { InventoryItem } from '../types'
import type { InventoryTransaction } from './herbLibraryService';

interface InventoryItemRow {
    id: string
    clinic_id: string
    library_id: string | null
    item_code: string
    name: string
    category: string
    concentration: string
    price: number
    cost: number
    unit: string
    current_stock: number
    min_stock_alert: number
    created_at: string
    updated_at: string
}

function toItem(row: InventoryItemRow): InventoryItem {
    return {
        id: row.id,
        clinicId: row.clinic_id,
        libraryId: row.library_id || null,
        itemCode: row.item_code || '',
        name: row.name,
        category: row.category as InventoryItem['category'],
        concentration: row.concentration || '',
        price: Number(row.price) || 0,
        cost: Number(row.cost) || 0,
        unit: row.unit || '克',
        currentStock: Number(row.current_stock) || 0,
        minStockAlert: Number(row.min_stock_alert) || 0,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
    }
}

export interface InventoryItemInput {
    itemCode: string
    name: string
    category: 'herb' | 'granule' | 'consumable'
    concentration: string
    price: number
    cost: number
    unit: string
    currentStock: number
    minStockAlert: number
    libraryId?: string | null
}

export const inventoryService = {
  async adjustStockWithTransaction(
        itemId: string,
        quantity: number,
        type: 'stock_in' | 'stock_out' | 'adjustment',
        clinicId: string,
        userId?: string,
        note?: string,
    ): Promise<number> {
        // 1. 先取得當前庫存
        const { data: item, error: fetchErr } = await supabase
            .from('inventory_items')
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

        // 2. 更新當前庫存
        const { error: updateErr } = await supabase
            .from('inventory_items')
            .update({ current_stock: newStock, updated_at: new Date().toISOString() })
            .eq('id', itemId)
        if (updateErr) throw updateErr

        // 3. 寫入交易紀錄 (注意這裡是用 inventory_item_id)
const { error: txErr } = await supabase
            .from('inventory_transactions')
            .insert({
                inventory_item_id: itemId,
                clinic_id: clinicId,
                user_id: userId || null,
                type: type,
                quantity: type === 'adjustment' ? newStock - current : Math.abs(quantity),
                balance_after: newStock,
                note: note || null,
            })
        if (txErr) throw txErr

        return newStock
    },

    // ── 新增：取得消耗品的交易紀錄 ──
    async getTransactionHistory(itemId: string): Promise<InventoryTransaction[]> {
        const { data, error } = await supabase
            .from('inventory_transactions')
            .select('*')
            .eq('inventory_item_id', itemId) // 🌟 這是消耗品的 ID 欄位
            .order('created_at', { ascending: false })
        if (error) throw error
return (data || []).map((r: any): InventoryTransaction => ({
            id: r.id,
            herbLibraryItemId: r.herb_library_item_id,
            inventoryItemId: r.inventory_item_id, 
            clinicId: r.clinic_id,
            userId: r.user_id,
            type: r.type,
            quantity: Number(r.quantity) || 0,
            balanceAfter: r.balance_after !== null ? Number(r.balance_after) : null,
            note: r.note || '',
            createdAt: r.created_at,
        }))
    },
  
    async getByCategory(clinicId: string, categories: string[], libraryId?: string): Promise<InventoryItem[]> {
        let query = supabase
            .from('inventory_items')
            .select('*')
            .eq('clinic_id', clinicId)
            .in('category', categories)
        if (libraryId) {
            query = query.eq('library_id', libraryId)
        }
        const { data, error } = await query.order('name', { ascending: true })
        if (error) throw error
        return (data || []).map((r: any) => toItem(r as InventoryItemRow))
    },

    async create(clinicId: string, input: InventoryItemInput): Promise<InventoryItem> {
        const { data, error } = await supabase
            .from('inventory_items')
            .upsert({
                clinic_id: clinicId,
                library_id: input.libraryId || 'default', // 若無藥庫則歸類為 default，確保約束有效
                item_code: input.itemCode,
                name: input.name,
                category: input.category,
                concentration: input.concentration,
                price: input.price,
                cost: input.cost,
                unit: input.unit,
                current_stock: input.currentStock,
                min_stock_alert: input.minStockAlert,
            }, { onConflict: 'library_id,item_code' }) // 🔥 衝突判定改為：藥庫與編號組合
            .select('*')
            .single()
        if (error) throw error
        return toItem(data as InventoryItemRow)
    },

    async batchCreate(clinicId: string, inputs: InventoryItemInput[]): Promise<void> {
        const rows = inputs.map(it => ({
            clinic_id: clinicId,
            library_id: it.libraryId || 'default', // 確保 null 值不會導致判定失效
            item_code: it.itemCode,
            name: it.name,
            category: it.category,
            concentration: it.concentration,
            price: it.price,
            cost: it.cost,
            unit: it.unit,
            current_stock: it.currentStock,
            min_stock_alert: it.minStockAlert,
        }))

        // 🔥 CSV 自體去重也升級：現在根據「藥庫ID + 藥品編號」來過濾 CSV 內部可能重複的行
        const uniqueRows = Array.from(new Map(rows.map(r => [`${r.library_id}_${r.item_code}`, r])).values());

        const { error } = await supabase
            .from('inventory_items')
            .upsert(uniqueRows, { onConflict: 'library_id,item_code' }) // 🔥 衝突判定更新
            
        if (error) throw error
    },

    async update(id: string, fields: Partial<InventoryItemInput>): Promise<void> {
        const update: Record<string, any> = { updated_at: new Date().toISOString() }
        if (fields.itemCode !== undefined) update.item_code = fields.itemCode
        if (fields.name !== undefined) update.name = fields.name
        if (fields.category !== undefined) update.category = fields.category
        if (fields.concentration !== undefined) update.concentration = fields.concentration
        if (fields.price !== undefined) update.price = fields.price
        if (fields.cost !== undefined) update.cost = fields.cost
        if (fields.unit !== undefined) update.unit = fields.unit
        if (fields.currentStock !== undefined) update.current_stock = fields.currentStock
        if (fields.minStockAlert !== undefined) update.min_stock_alert = fields.minStockAlert
        if (fields.libraryId !== undefined) update.library_id = fields.libraryId
        const { error } = await supabase
            .from('inventory_items')
            .update(update)
            .eq('id', id)
        if (error) throw error
    },

    async adjustStock(id: string, newStock: number): Promise<void> {
        const { error } = await supabase
            .from('inventory_items')
            .update({ current_stock: newStock, updated_at: new Date().toISOString() })
            .eq('id', id)
        if (error) throw error
    },

    async delete(id: string): Promise<void> {
        const { error } = await supabase
            .from('inventory_items')
            .delete()
            .eq('id', id)
        if (error) throw error
    },

    async deleteByLibrary(libraryId: string): Promise<void> {
        const { error } = await supabase
            .from('inventory_items')
            .delete()
            .eq('library_id', libraryId)
        if (error) throw error
    },
}
