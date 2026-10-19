import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
    Upload, Edit2, Trash2, Check, X, Package, Boxes,
    AlertCircle, Plus, Minus, Printer, ShoppingCart, Tag, Layers, ShieldAlert, History,
    Clock, ArrowDownAZ, Star,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { inventoryService, type InventoryItemInput } from '../../services/inventoryService';
import { herbLibraryService, type HerbLibraryItemInput, type InventoryTransaction, type PurchaseOrderItemInput } from '../../services/herbLibraryService';
import type { InventoryItem, HerbLibrary, HerbLibraryItem } from '../../types';
import LoadingSpinner from '../../components/ui/LoadingSpinner';

// ─── Preserved exports (used by PrescriptionGrid) ────────────────────────────
const LIBRARY_COLORS = [
    { key: 'blue',     label: '藍',   dot: 'bg-blue-500',     ring: 'ring-blue-400' },
    { key: 'emerald',  label: '翠綠', dot: 'bg-emerald-500',  ring: 'ring-emerald-400' },
    { key: 'amber',    label: '琥珀', dot: 'bg-amber-500',    ring: 'ring-amber-400' },
    { key: 'rose',     label: '玫瑰', dot: 'bg-rose-500',     ring: 'ring-rose-400' },
    { key: 'cyan',     label: '青',   dot: 'bg-cyan-500',     ring: 'ring-cyan-400' },
    { key: 'teal',     label: '藍綠', dot: 'bg-teal-500',     ring: 'ring-teal-400' },
    { key: 'orange',   label: '橙',   dot: 'bg-orange-500',   ring: 'ring-orange-400' },
    { key: 'lime',     label: '萊姆', dot: 'bg-lime-500',     ring: 'ring-lime-400' },
    { key: 'sky',      label: '天藍', dot: 'bg-sky-500',      ring: 'ring-sky-400' },
    { key: 'green',    label: '綠',   dot: 'bg-green-500',    ring: 'ring-green-400' },
];

export function getLibraryColorClasses(colorKey: string) {
    switch (colorKey) {
        case 'blue':    return { border: 'border-l-blue-500',    bg: 'bg-blue-50',    text: 'text-blue-700' };
        case 'emerald': return { border: 'border-l-emerald-500', bg: 'bg-emerald-50', text: 'text-emerald-700' };
        case 'amber':   return { border: 'border-l-amber-500',   bg: 'bg-amber-50',   text: 'text-amber-700' };
        case 'rose':    return { border: 'border-l-rose-500',    bg: 'bg-rose-50',    text: 'text-rose-700' };
        case 'cyan':    return { border: 'border-l-cyan-500',    bg: 'bg-cyan-50',    text: 'text-cyan-700' };
        case 'teal':    return { border: 'border-l-teal-500',    bg: 'bg-teal-50',    text: 'text-teal-700' };
        case 'orange':  return { border: 'border-l-orange-500',  bg: 'bg-orange-50',  text: 'text-orange-700' };
        case 'lime':    return { border: 'border-l-lime-500',    bg: 'bg-lime-50',    text: 'text-lime-700' };
        case 'sky':     return { border: 'border-l-sky-500',     bg: 'bg-sky-50',     text: 'text-sky-700' };
        case 'green':   return { border: 'border-l-green-500',   bg: 'bg-green-50',   text: 'text-green-700' };
        default:        return { border: 'border-l-gray-400',    bg: 'bg-gray-50',    text: 'text-gray-600' };
    }
}

// ─── CSV Parsing ──────────────────────────────────────────────────────────────
interface ParsedCsvRow {
    itemCode: string;
    name: string;
    concentration: string;
    price: number;
    cost: number;
}

function parseCsv(text: string): ParsedCsvRow[] {
    text = text.replace(/^\uFEFF/, '');
    const lines = text.split(/\r\n|\n|\r/).filter(l => l.trim());
    if (lines.length < 2) return [];

    const delim = lines[0].includes('\t') ? '\t' : ',';

    function splitLine(line: string): string[] {
        if (delim === '\t') return line.split('\t').map(c => c.trim().replace(/^"|"$/g, ''));
        const result: string[] = [];
        let current = '';
        let inQuotes = false;
        for (let i = 0; i < line.length; i++) {
            const char = line[i];
            if (char === '"') {
                if (inQuotes && line[i + 1] === '"') { current += '"'; i++; }
                else { inQuotes = !inQuotes; }
            } else if (char === ',' && !inQuotes) {
                result.push(current);
                current = '';
            } else {
                current += char;
            }
        }
        result.push(current);
        return result.map(s => s.trim().replace(/^"|"$/g, ''));
    }

    const headers = splitLine(lines[0]).map(h => h.toLowerCase());
    const findIdx = (keywords: string[]): number => {
        for (let i = 0; i < headers.length; i++) {
            if (keywords.some(k => headers[i] === k.toLowerCase())) return i;
        }
        for (let i = 0; i < headers.length; i++) {
            if (keywords.some(k => headers[i].includes(k.toLowerCase()))) return i;
        }
        return -1;
    };

    const idxId = findIdx(['id', '編號', '代碼', 'code', '編碼', 'item_code', 'itemcode']);
    const idxName = findIdx(['name', '名稱', '藥品', '品名', '項目']);
    const idxConc = findIdx(['conc', '濃度', '參考', '規格']);
    const idxPrice = findIdx(['price', '售價', '單價', '價格']);
    const idxCost = findIdx(['cost', '成本', '進價']);

    const parseNum = (val: string) => {
        if (!val) return 0;
        const num = parseFloat(val.replace(/[^0-9.-]+/g, ''));
        return isNaN(num) ? 0 : num;
    };

    const rows: ParsedCsvRow[] = [];
    for (let i = 1; i < lines.length; i++) {
        const cols = splitLine(lines[i]);
        const itemCode = idxId >= 0 ? cols[idxId] || '' : '';
        const name = idxName >= 0 ? cols[idxName] || '' : '';
        if (!itemCode && !name) continue;
        rows.push({
            itemCode: itemCode || `item-${i}`,
            name: name || '未命名',
            concentration: idxConc >= 0 ? (cols[idxConc] || '') : '',
            price: idxPrice >= 0 ? parseNum(cols[idxPrice]) : 0,
            cost: idxCost >= 0 ? parseNum(cols[idxCost]) : 0,
        });
    }
    return rows;
}

// ─── Unified display row ──────────────────────────────────────────────────────
interface DisplayRow {
    id: string;
    itemCode: string;
    name: string;
    concentration: string;
    price: number;
    cost: number;
    unit: string;
    currentStock: number;
    minStockAlert: number;
}

function inventoryItemToRow(it: InventoryItem): DisplayRow {
    return {
        id: it.id, itemCode: it.itemCode, name: it.name, concentration: it.concentration,
        price: it.price, cost: it.cost, unit: it.unit,
        currentStock: it.currentStock, minStockAlert: it.minStockAlert,
    };
}

function herbItemToRow(it: HerbLibraryItem): DisplayRow {
    return {
        id: it.id, itemCode: it.itemId, name: it.name, concentration: it.concentration,
        price: it.price, cost: it.cost, unit: it.unit,
        currentStock: it.currentStock, minStockAlert: it.minStockAlert,
    };
}

// ─── Types ────────────────────────────────────────────────────────────────────
type TabKey = 'herbs' | 'consumables';
type ModalMode = 'add' | 'edit' | 'stock' | 'order' | 'batchStock' | 'batchAlert' | 'history';

interface EditForm {
    id?: string;
    itemCode: string;
    name: string;
    concentration: string;
    price: number;
    cost: number;
    unit: string;
    currentStock: number;
    minStockAlert: number;
}

const EMPTY_FORM: EditForm = {
    itemCode: '', name: '', concentration: '', price: 0, cost: 0,
    unit: '克', currentStock: 0, minStockAlert: 10,
};

const TAB_CATEGORIES: Record<TabKey, string[]> = {
    herbs: ['herb', 'granule'],
    consumables: ['consumable'],
};

const TAB_DEFAULT_CATEGORY: Record<TabKey, 'granule' | 'consumable'> = {
    herbs: 'granule',
    consumables: 'consumable',
};

// ─── Component ────────────────────────────────────────────────────────────────
export default function AdminInventory() {
    const { activeClinicId } = useAuth();
    const clinicId = activeClinicId;

    const [activeTab, setActiveTab] = useState<TabKey>('herbs');
    const [items, setItems] = useState<DisplayRow[]>([]);
    const [loading, setLoading] = useState(true);

    // Herb library state (herbs tab only)
    const [libraries, setLibraries] = useState<HerbLibrary[]>([]);
    const [selectedLibraryId, setSelectedLibraryId] = useState<string>('');
    const [renamingLibraryId, setRenamingLibraryId] = useState<string | null>(null);
    const [renameValue, setRenameValue] = useState('');
    const [showColorPicker, setShowColorPicker] = useState(false);
    const [showCategoryPicker, setShowCategoryPicker] = useState(false);
    const [librarySortOrder, setLibrarySortOrder] = useState<'created_asc' | 'name_asc'>('created_asc');

    const sortedLibraries = useMemo(() => {
        const list = [...libraries];
        if (librarySortOrder === 'name_asc') {
            list.sort((a, b) => a.name.localeCompare(b.name, 'zh-TW'));
        } else {
            list.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
        }
        return list;
    }, [libraries, librarySortOrder]);

    const CATEGORY_OPTIONS: { key: 'herb' | 'granule'; label: string }[] = [
        { key: 'herb', label: '中藥材' },
        { key: 'granule', label: '顆粒' },
    ];

    const fileInputRef = useRef<HTMLInputElement>(null);
    const [importing, setImporting] = useState(false);
    const [importMsg, setImportMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

    const [modal, setModal] = useState<{ mode: ModalMode } | null>(null);
    const [editForm, setEditForm] = useState<EditForm>(EMPTY_FORM);
    const [stockAmount, setStockAmount] = useState('');
    const [stockItem, setStockItem] = useState<DisplayRow | null>(null);
    const [stockMode, setStockMode] = useState<'in' | 'out'>('in');
    const [saving, setSaving] = useState(false);

    // History modal state
    const [historyItem, setHistoryItem] = useState<DisplayRow | null>(null);
    const [historyData, setHistoryData] = useState<InventoryTransaction[]>([]);
    const [historyLoading, setHistoryLoading] = useState(false);

    // Purchase order state
    const [poCreated, setPoCreated] = useState<string | null>(null);

    const isHerbs = activeTab === 'herbs';

    // ── Fetch herb libraries ───────────────────────────────────────────────────
    const fetchLibraries = useCallback(async () => {
        if (!isHerbs) return;
        try {
            const data = await herbLibraryService.getLibraries(clinicId);
            setLibraries(data);
        } catch (err) {
            console.error('Failed to load herb libraries:', err);
            setLibraries([]);
        }
    }, [clinicId, isHerbs]);

    useEffect(() => { fetchLibraries(); }, [fetchLibraries]);

    const selectedLibrary = libraries.find(l => l.id === selectedLibraryId);

    // ── Fetch items ───────────────────────────────────────────────────────────
    const fetchItems = useCallback(async () => {
        if (!clinicId) { setLoading(false); return; }
        setLoading(true);
        try {
            if (isHerbs) {
                // Read from herb_library_items
                if (selectedLibraryId) {
                    const data = await herbLibraryService.getItems(selectedLibraryId);
                    setItems(data.map(herbItemToRow));
                } else {
                    // All libraries
                    const allLibs = libraries.length > 0 ? libraries.map(l => l.id) : undefined;
                    if (allLibs && allLibs.length > 0) {
                        const data = await herbLibraryService.getAllItems(allLibs);
                        setItems(data.map(herbItemToRow));
                    } else {
                        setItems([]);
                    }
                }
            } else {
                // Consumables: read from inventory_items
                const data = await inventoryService.getByCategory(clinicId, TAB_CATEGORIES[activeTab]);
                setItems(data.map(inventoryItemToRow));
            }
        } catch (err) {
            console.error('Failed to load inventory:', err);
            setItems([]);
        } finally {
            setLoading(false);
        }
    }, [clinicId, activeTab, isHerbs, selectedLibraryId, libraries]);

    useEffect(() => { fetchItems(); }, [fetchItems]);

    // ── CSV Import ─────────────────────────────────────────────────────────────
    const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setImporting(true);
        setImportMsg(null);

        try {
            const text = await file.text();
            const rows = parseCsv(text);
            if (rows.length === 0) {
                setImportMsg({ type: 'error', text: 'CSV 檔案為空或欄位無法匹配 (需包含編號與名稱)' });
                setImporting(false);
                return;
            }

            if (isHerbs) {
                // Create a new library from filename, import into herb_library_items
                const libName = file.name.replace(/\.[^/.]+$/, '');
                const newLib = await herbLibraryService.createLibrary(clinicId, libName);
                setLibraries(prev => [...prev, newLib]);
                setSelectedLibraryId(newLib.id);

                const inputs: HerbLibraryItemInput[] = rows.map(r => ({
                    itemId: r.itemCode,
                    name: r.name,
                    concentration: r.concentration,
                    price: r.price,
                    cost: r.cost,
                    unit: '克',
                    currentStock: 0,
                    minStockAlert: 10,
                }));
                await herbLibraryService.batchCreateItems(newLib.id, inputs);
            } else {
                const inputs: InventoryItemInput[] = rows.map(r => ({
                    itemCode: r.itemCode,
                    name: r.name,
                    category: TAB_DEFAULT_CATEGORY[activeTab],
                    concentration: r.concentration,
                    price: r.price,
                    cost: r.cost,
                    unit: '件',
                    currentStock: 0,
                    minStockAlert: 10,
                }));
                await inventoryService.batchCreate(clinicId, inputs);
            }

            await fetchItems();
            setImportMsg({ type: 'success', text: `已成功匯入 ${rows.length} 筆項目${isHerbs ? '至新藥庫' : ''}` });
        } catch (err: any) {
            setImportMsg({ type: 'error', text: err.message || '匯入過程發生未知錯誤' });
        } finally {
            setImporting(false);
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    // ── Library management ─────────────────────────────────────────────────────
    const handleColorChange = async (lib: HerbLibrary, colorKey: string) => {
        try {
            await herbLibraryService.updateLibraryColor(lib.id, colorKey);
            setLibraries(prev => prev.map(l => l.id === lib.id ? { ...l, color: colorKey } : l));
            setShowColorPicker(false);
        } catch (err) {
            console.error('Update color failed:', err);
        }
    };

    const handleCategoryChange = async (lib: HerbLibrary, category: 'herb' | 'granule') => {
        try {
            await herbLibraryService.updateLibraryCategory(lib.id, category);
            await herbLibraryService.setCategoryByLibrary(lib.id, category);
            setLibraries(prev => prev.map(l => l.id === lib.id ? { ...l, category } : l));
            setShowCategoryPicker(false);
            await fetchItems();
        } catch (err) {
            console.error('Update category failed:', err);
            alert(`更新類別失敗：${(err as any)?.message || '未知錯誤'}`);
        }
    };

    const handleSetDefaultLibrary = async () => {
        if (!selectedLibrary) return;
        try {
            await herbLibraryService.setDefaultLibrary(selectedLibrary.id);
            await fetchLibraries();
        } catch (err) {
            console.error('Set default library failed:', err);
            alert('設為預設藥庫失敗');
        }
    };

    const startRename = (lib: HerbLibrary) => {
        setRenamingLibraryId(lib.id);
        setRenameValue(lib.name);
    };

    const confirmRename = async () => {
        if (!renamingLibraryId || !renameValue.trim()) return;
        try {
            await herbLibraryService.renameLibrary(renamingLibraryId, renameValue.trim());
            setLibraries(prev => prev.map(l => l.id === renamingLibraryId ? { ...l, name: renameValue.trim() } : l));
            setRenamingLibraryId(null);
        } catch (err) {
            console.error('Rename failed:', err);
        }
    };

    const handleDeleteLibrary = async (id: string) => {
        if (!window.confirm('確定要刪除此藥庫？所有藥品資料將一併刪除。')) return;
        try {
            await herbLibraryService.deleteItemsByLibrary(id);
            await herbLibraryService.deleteLibrary(id);
            const remaining = libraries.filter(l => l.id !== id);
            setLibraries(remaining);
            if (selectedLibraryId === id) {
                setSelectedLibraryId(remaining.length > 0 ? remaining[0].id : '');
            }
            setItems(prev => prev.filter(it => !it.id || true));
            await fetchItems();
        } catch (err) {
            console.error('Delete library failed:', err);
            alert('刪除藥庫失敗');
        }
    };

    // ── Add / Edit ─────────────────────────────────────────────────────────────
    const openAddModal = () => {
        setEditForm({ ...EMPTY_FORM, unit: isHerbs ? '克' : '件' });
        setModal({ mode: 'add' });
    };

    const openEditModal = (item: DisplayRow) => {
        setEditForm({
            id: item.id,
            itemCode: item.itemCode,
            name: item.name,
            concentration: item.concentration,
            price: item.price,
            cost: item.cost,
            unit: item.unit,
            currentStock: item.currentStock,
            minStockAlert: item.minStockAlert,
        });
        setModal({ mode: 'edit' });
    };

    const handleSaveItem = async () => {
        if (!editForm.name.trim()) { alert('請輸入名稱'); return; }
        setSaving(true);
        try {
            if (modal?.mode === 'add') {
                if (isHerbs) {
                    if (!selectedLibraryId) {
                        alert('請先選擇一個藥庫');
                        setSaving(false);
                        return;
                    }
                    const created = await herbLibraryService.createItem(selectedLibraryId, {
                        itemId: editForm.itemCode.trim(),
                        name: editForm.name.trim(),
                        concentration: editForm.concentration.trim(),
                        price: editForm.price,
                        cost: editForm.cost,
                        unit: editForm.unit,
                        currentStock: editForm.currentStock,
                        minStockAlert: editForm.minStockAlert,
                    });
                    setItems(prev => [...prev, herbItemToRow(created)]);
                } else {
                    const created = await inventoryService.create(clinicId, {
                        itemCode: editForm.itemCode.trim(),
                        name: editForm.name.trim(),
                        category: TAB_DEFAULT_CATEGORY[activeTab],
                        concentration: editForm.concentration.trim(),
                        price: editForm.price,
                        cost: editForm.cost,
                        unit: editForm.unit,
                        currentStock: editForm.currentStock,
                        minStockAlert: editForm.minStockAlert,
                    });
                    setItems(prev => [...prev, inventoryItemToRow(created)]);
                }
            } else if (modal?.mode === 'edit' && editForm.id) {
                const updatedFields = {
                    name: editForm.name.trim(),
                    concentration: editForm.concentration.trim(),
                    price: editForm.price,
                    cost: editForm.cost,
                    unit: editForm.unit,
                    currentStock: editForm.currentStock,
                    minStockAlert: editForm.minStockAlert,
                };
                if (isHerbs) {
                    await herbLibraryService.updateItem(editForm.id, updatedFields);
                } else {
                    await inventoryService.update(editForm.id, {
                        ...updatedFields,
                        itemCode: editForm.itemCode.trim(),
                    });
                }
                setItems(prev => prev.map(it => it.id === editForm.id ? {
                    ...it,
                    itemCode: editForm.itemCode.trim(),
                    name: editForm.name.trim(),
                    concentration: editForm.concentration.trim(),
                    price: editForm.price,
                    cost: editForm.cost,
                    unit: editForm.unit,
                    currentStock: editForm.currentStock,
                    minStockAlert: editForm.minStockAlert,
                } : it));
            }
            setModal(null);
        } catch (err: any) {
            alert(`儲存失敗：${err.message || '未知錯誤'}`);
        } finally {
            setSaving(false);
        }
    };

    // ── Delete ─────────────────────────────────────────────────────────────────
    const handleDelete = async (id: string) => {
        if (!window.confirm('確定要刪除此項目？')) return;
        try {
            if (isHerbs) {
                await herbLibraryService.deleteItem(id);
            } else {
                await inventoryService.delete(id);
            }
            setItems(prev => prev.filter(it => it.id !== id));
        } catch (err) {
            console.error('Delete failed:', err);
            alert('刪除失敗');
        }
    };

    // ── Stock Adjust ───────────────────────────────────────────────────────────
    const openStockModal = (item: DisplayRow, mode: 'in' | 'out') => {
        setStockItem(item);
        setStockMode(mode);
        setStockAmount('');
        setModal({ mode: 'stock' });
    };

const handleStockAdjust = async () => {
        if (!stockItem) return;
        const amt = parseFloat(stockAmount);
        if (isNaN(amt) || amt <= 0) { alert('請輸入有效數量'); return; }
        setSaving(true);
        try {
            if (isHerbs) {
                const newStock = await herbLibraryService.adjustStockWithTransaction(
                    stockItem.id,
                    amt,
                    stockMode === 'in' ? 'stock_in' : 'stock_out',
                    clinicId,
                    undefined,
                    stockMode === 'in' ? '進貨入庫' : '手動扣減',
                );
                setItems(prev => prev.map(it => it.id === stockItem.id ? { ...it, currentStock: newStock } : it));
            } else {
                // 👇 ===== 修改這裡，讓消耗品也寫入交易紀錄 ===== 👇
                const newStock = await inventoryService.adjustStockWithTransaction(
                    stockItem.id,
                    amt,
                    stockMode === 'in' ? 'stock_in' : 'stock_out',
                    clinicId,
                    undefined,
                    stockMode === 'in' ? '消耗品進貨' : '消耗品扣減'
                );
                setItems(prev => prev.map(it => it.id === stockItem.id ? { ...it, currentStock: newStock } : it));
                // 👆 ========================================== 👆
            }
            setModal(null);
        } catch (err: any) {
            alert(`更新失敗：${err.message || '未知錯誤'}`);
        } finally {
            setSaving(false);
        }
    };

    // ── History ───────────────────────────────────────────────────────────────
const openHistoryModal = async (item: DisplayRow) => {
        setHistoryItem(item);
        setHistoryData([]); // 先清空舊資料
        setHistoryLoading(true);
        setModal({ mode: 'history' });
        
        try {
            let data: InventoryTransaction[] = [];
            
            if (isHerbs) {
                // 如果是中藥頁籤，呼叫中藥的交易紀錄
                data = await herbLibraryService.getTransactionHistory(item.id);
            } else {
                // 如果是消耗品頁籤，呼叫消耗品的交易紀錄
                // ⚠️ 請確保 inventoryService 也有 getTransactionHistory 方法
                if (typeof inventoryService.getTransactionHistory === 'function') {
                    data = await inventoryService.getTransactionHistory(item.id);
                } else {
                    console.warn('inventoryService 尚未實作 getTransactionHistory');
                }
            }
            
            setHistoryData(data);
        } catch (err: any) {
            console.error('[AdminInventory] Failed to load transaction history:', err);
            alert(`無法載入進出貨紀錄：${err?.message || '未知錯誤'}`);
        } finally {
            setHistoryLoading(false);
        }
    };

    // ── Purchase Order ────────────────────────────────────────────────────────
    const handleCreatePurchaseOrder = async () => {
        if (lowStockItems.length === 0) return;
        setSaving(true);
        try {
            const poItems: PurchaseOrderItemInput[] = lowStockItems.map(it => ({
                herbLibraryItemId: it.id,
                itemName: it.name,
                itemCode: it.itemCode,
                currentStock: it.currentStock,
                minStockAlert: it.minStockAlert,
                orderQuantity: Math.max(0, it.minStockAlert * 2 - it.currentStock),
                unit: it.unit,
            }));
            const po = await herbLibraryService.createPurchaseOrder(clinicId, poItems);
            setPoCreated(po.poNumber);
        } catch (err: any) {
            alert(`建立訂藥單失敗：${err.message || '未知錯誤'}`);
        } finally {
            setSaving(false);
        }
    };

    // ── Order List ─────────────────────────────────────────────────────────────
    const lowStockItems = items.filter(it => it.currentStock <= it.minStockAlert);
    const openOrderModal = () => { setPoCreated(null); setModal({ mode: 'order' }); };

    // ── Batch stock / alert ────────────────────────────────────────────────────
    const [batchValue, setBatchValue] = useState('');
    const openBatchStockModal = () => { setBatchValue(''); setModal({ mode: 'batchStock' }); };
    const openBatchAlertModal = () => { setBatchValue(''); setModal({ mode: 'batchAlert' }); };

    const handleBatchSet = async () => {
        if (!selectedLibraryId) { alert('請先選擇一個藥庫'); return; }
        const val = parseFloat(batchValue);
        if (isNaN(val) || val < 0) { alert('請輸入有效數值'); return; }
        setSaving(true);
        try {
            if (modal?.mode === 'batchStock') {
                await herbLibraryService.setStockByLibrary(selectedLibraryId, val);
            } else if (modal?.mode === 'batchAlert') {
                await herbLibraryService.setMinStockAlertByLibrary(selectedLibraryId, val);
            }
            await fetchItems();
            setModal(null);
        } catch (err: any) {
            alert(`批量更新失敗：${err.message || '未知錯誤'}`);
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="p-8 min-h-screen bg-theme-bg text-theme-text animate-fade-in">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
                <div>
                    <h1 className="text-2xl font-black text-theme-primary flex items-center gap-2">
                        <Boxes className="w-6 h-6" /> 庫存管理
                    </h1>
                    <p className="text-xs font-semibold text-theme-text-muted mt-1">
                        管理藥材庫存與消耗品庫存。
                    </p>
                </div>
            </div>

            {/* Tabs */}
            <div className="flex gap-1.5 mb-6">
                <button
                    onClick={() => setActiveTab('herbs')}
                    className={`px-4 py-2 text-sm font-bold rounded-sm border transition-all ${activeTab === 'herbs' ? 'bg-theme-primary/10 text-theme-primary border-theme-primary/20' : 'bg-theme-surface border-theme-border text-theme-text-muted hover:text-theme-text hover:bg-theme-bg'}`}
                >
                    <Package className="w-4 h-4 inline-block mr-1.5 -mt-0.5" /> 藥物庫存
                </button>
                <button
                    onClick={() => setActiveTab('consumables')}
                    className={`px-4 py-2 text-sm font-bold rounded-sm border transition-all ${activeTab === 'consumables' ? 'bg-theme-primary/10 text-theme-primary border-theme-primary/20' : 'bg-theme-surface border-theme-border text-theme-text-muted hover:text-theme-text hover:bg-theme-bg'}`}
                >
                    <Boxes className="w-4 h-4 inline-block mr-1.5 -mt-0.5" /> 消耗品庫存
                </button>
            </div>

            {/* ── Herbs Tab: Library Management Bar ─────────────────────────────── */}
            {isHerbs && (
                <div className="bg-theme-surface border border-theme-border rounded-sm p-4 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4 mb-4">
                    <div className="flex items-center gap-3 flex-wrap">
                        <label className="text-xs font-black text-theme-text-muted uppercase tracking-wider">藥庫：</label>
                        <select
                            value={selectedLibraryId}
                            onChange={e => setSelectedLibraryId(e.target.value)}
                            className="bg-theme-bg border border-theme-border rounded-sm px-3 py-2 text-sm font-bold focus:border-theme-primary outline-none cursor-pointer min-w-[180px]"
                        >
                            <option value="">— 全部藥庫 —</option>
                            {sortedLibraries.map(lib => (
                                <option key={lib.id} value={lib.id}>{lib.name}</option>
                            ))}
                        </select>
                        <button
                            type="button"
                            onClick={() => setLibrarySortOrder(o => o === 'created_asc' ? 'name_asc' : 'created_asc')}
                            className="p-2 text-theme-text-muted hover:bg-theme-bg rounded-sm transition-colors border border-theme-border"
                            title="切換排序方式 (時間 / 名稱)"
                        >
                            {librarySortOrder === 'created_asc' ? <Clock size={16} /> : <ArrowDownAZ size={16} />}
                        </button>

                        {selectedLibrary && !selectedLibrary.isDefault && (
                            <button
                                type="button"
                                onClick={handleSetDefaultLibrary}
                                className="px-3 py-1.5 text-xs font-bold bg-theme-bg border border-theme-border rounded-sm hover:bg-amber-50 hover:border-amber-300 hover:text-amber-700 transition-colors text-theme-text flex items-center gap-1.5"
                                title="將此藥庫設為系統預設藥庫"
                            >
                                <Star className="w-3 h-3" /> 設為預設
                            </button>
                        )}
                        {selectedLibrary?.isDefault && (
                            <span className="px-3 py-1.5 text-xs font-bold text-amber-600 bg-amber-50 border border-amber-200 rounded-sm flex items-center gap-1.5">
                                <Star className="w-3 h-3 fill-amber-500 text-amber-500" /> 預設藥庫
                            </span>
                        )}

                        {selectedLibrary && renamingLibraryId !== selectedLibrary.id && (
                            <>
                                <div className="relative">
                                    <button
                                        onClick={() => setShowColorPicker(!showColorPicker)}
                                        className="px-3 py-1.5 text-xs font-bold bg-theme-bg border border-theme-border rounded-sm hover:bg-theme-bg/60 transition-colors text-theme-text flex items-center gap-1.5"
                                    >
                                        <span className={`w-3 h-3 rounded-full ${LIBRARY_COLORS.find(c => c.key === selectedLibrary.color)?.dot || 'bg-gray-400'}`} />
                                        顏色
                                    </button>
                                    {showColorPicker && (
                                        <div className="absolute top-full left-0 mt-1 z-50 bg-theme-surface border border-theme-border rounded-sm shadow-lg p-3 flex flex-wrap gap-2 w-[180px]">
                                            {LIBRARY_COLORS.map(c => (
                                                <button
                                                    key={c.key}
                                                    onClick={() => handleColorChange(selectedLibrary, c.key)}
                                                    className={`w-8 h-8 rounded-full ${c.dot} ${selectedLibrary.color === c.key ? `ring-2 ring-offset-2 ${c.ring}` : 'hover:scale-110'} transition-all`}
                                                    title={c.label}
                                                />
                                            ))}
                                        </div>
                                    )}
                                </div>
                                <div className="relative">
                                    <button
                                        onClick={() => setShowCategoryPicker(!showCategoryPicker)}
                                        className="px-3 py-1.5 text-xs font-bold bg-theme-bg border border-theme-border rounded-sm hover:bg-theme-bg/60 transition-colors text-theme-text flex items-center gap-1.5"
                                    >
                                        <Tag className="w-3 h-3" />
                                        類別：{CATEGORY_OPTIONS.find(c => c.key === selectedLibrary.category)?.label || '中藥材'}
                                    </button>
                                    {showCategoryPicker && (
                                        <div className="absolute top-full left-0 mt-1 z-50 bg-theme-surface border border-theme-border rounded-sm shadow-lg p-2 flex flex-col gap-1 w-[120px]">
                                            {CATEGORY_OPTIONS.map(c => (
                                                <button
                                                    key={c.key}
                                                    onClick={() => handleCategoryChange(selectedLibrary, c.key)}
                                                    className="px-3 py-1.5 text-xs font-bold rounded-sm hover:bg-theme-primary/10 hover:text-theme-primary transition-colors text-left"
                                                >
                                                    {c.label}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                                <button
                                    onClick={openBatchStockModal}
                                    className="px-3 py-1.5 text-xs font-bold bg-theme-bg border border-theme-border rounded-sm hover:bg-theme-bg/60 transition-colors text-theme-text flex items-center gap-1.5"
                                >
                                    <Layers className="w-3 h-3" />
                                    批量設定庫存
                                </button>
                                <button
                                    onClick={openBatchAlertModal}
                                    className="px-3 py-1.5 text-xs font-bold bg-theme-bg border border-theme-border rounded-sm hover:bg-theme-bg/60 transition-colors text-theme-text flex items-center gap-1.5"
                                >
                                    <ShieldAlert className="w-3 h-3" />
                                    批量設定警示線
                                </button>
                                <button
                                    onClick={() => startRename(selectedLibrary)}
                                    className="px-3 py-1.5 text-xs font-bold bg-theme-bg border border-theme-border rounded-sm hover:bg-theme-bg/60 transition-colors text-theme-text flex items-center gap-1"
                                >
                                    <Edit2 className="w-3 h-3" /> 修改名稱
                                </button>
                            </>
                        )}

                        {selectedLibrary && renamingLibraryId === selectedLibrary.id && (
                            <div className="flex items-center gap-1.5">
                                <input
                                    type="text"
                                    value={renameValue}
                                    onChange={e => setRenameValue(e.target.value)}
                                    onKeyDown={e => { if (e.key === 'Enter') confirmRename(); if (e.key === 'Escape') setRenamingLibraryId(null); }}
                                    className="bg-theme-bg border border-theme-border rounded-sm px-2 py-1.5 text-sm font-bold focus:border-theme-primary outline-none min-w-[160px]"
                                    autoFocus
                                />
                                <button onClick={confirmRename} className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-sm transition-colors"><Check className="w-4 h-4" /></button>
                                <button onClick={() => setRenamingLibraryId(null)} className="p-1.5 text-red-500 hover:bg-red-50 rounded-sm transition-colors"><X className="w-4 h-4" /></button>
                            </div>
                        )}

                        {selectedLibrary && (
                            <button
                                onClick={() => handleDeleteLibrary(selectedLibrary.id)}
                                className="px-3 py-1.5 text-xs font-bold text-red-600 bg-red-50 border border-red-200 rounded-sm hover:bg-red-100 transition-colors flex items-center gap-1"
                            >
                                <Trash2 className="w-3 h-3" /> 刪除藥庫
                            </button>
                        )}
                    </div>
                </div>
            )}

            {/* Action Bar */}
            <div className="bg-theme-surface border border-theme-border rounded-sm p-4 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4 mb-4">
                <div className="flex items-center gap-3">
                    {importMsg && (
                        <span className={`text-xs font-bold flex items-center gap-1 ${importMsg.type === 'success' ? 'text-emerald-600' : 'text-red-600'}`}>
                            {importMsg.type === 'success' ? <Check className="w-3 h-3" /> : <AlertCircle className="w-3 h-3" />}
                            {importMsg.text}
                        </span>
                    )}
                </div>
                <div className="flex items-center gap-3">
                    <button
                        onClick={openOrderModal}
                        disabled={lowStockItems.length === 0}
                        className="flex items-center gap-2 px-4 py-2 text-sm font-bold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-sm transition-all disabled:opacity-40"
                        title="生成庫存不足項目的訂貨單"
                    >
                        <ShoppingCart className="w-4 h-4" />
                        生成訂貨單
                        {lowStockItems.length > 0 && (
                            <span className="bg-amber-600 text-white text-[10px] px-1.5 py-0.5 rounded-full font-black">{lowStockItems.length}</span>
                        )}
                    </button>
                    <button
                        onClick={openAddModal}
                        className="flex items-center gap-2 px-4 py-2 text-sm font-bold text-theme-primary bg-theme-primary/10 hover:bg-theme-primary/20 border border-theme-primary/20 rounded-sm transition-all"
                    >
                        <Plus className="w-4 h-4" />
                        新增項目
                    </button>
                    <input ref={fileInputRef} type="file" accept=".csv" onChange={handleFileSelect} className="hidden" />
                    <button
                        onClick={() => fileInputRef.current?.click()}
                        disabled={importing}
                        className="flex items-center gap-2 px-4 py-2 text-sm font-bold text-white bg-theme-primary hover:bg-theme-primary/95 rounded-sm shadow-sm transition-all disabled:opacity-50"
                    >
                        {importing ? <LoadingSpinner /> : <Upload className="w-4 h-4" />}
                        匯入 CSV
                    </button>
                </div>
            </div>

            {/* Table */}
            {loading ? (
                <div className="flex justify-center items-center h-48"><LoadingSpinner /></div>
            ) : items.length === 0 ? (
                <div className="bg-theme-surface border border-theme-border rounded-sm p-16 text-center shadow-sm">
                    <Package className="w-12 h-12 mx-auto text-theme-text-muted opacity-30 mb-3" />
                    <p className="font-bold text-sm text-theme-text-muted">尚無{isHerbs ? '藥物' : '消耗品'}庫存資料</p>
                    <p className="text-xs text-theme-text-muted/70 mt-1">點擊右上角「匯入 CSV」或「新增項目」開始管理。</p>
                </div>
            ) : (
                <div className="bg-theme-surface border border-theme-border rounded-sm shadow-sm overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm whitespace-nowrap">
                            <thead className="bg-theme-bg border-b border-theme-border text-theme-text-muted text-xs font-black uppercase tracking-wider">
                                <tr>
                                    <th className="px-4 py-3.5">編號</th>
                                    <th className="px-4 py-3.5">名稱</th>
                                    {isHerbs && <th className="px-4 py-3.5">濃度</th>}
                                    <th className="px-4 py-3.5 text-right">售價</th>
                                    <th className="px-4 py-3.5 text-center">單位</th>
                                    <th className="px-4 py-3.5 text-right">當前庫存</th>
                                    <th className="px-4 py-3.5 text-right">安全警示線</th>
                                    <th className="px-4 py-3.5 text-center">狀態</th>
                                    <th className="px-4 py-3.5 w-32 text-center">操作</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-theme-border">
                                {items.map(item => {
                                    const isLow = item.currentStock <= item.minStockAlert;
                                    return (
                                        <tr key={item.id} className={`hover:bg-theme-bg/30 transition-colors ${isLow ? 'bg-red-50/40' : ''}`}>
                                            <td className="px-4 py-3 font-mono font-bold text-theme-text-muted text-xs">{item.itemCode}</td>
                                            <td className="px-4 py-3 font-bold text-theme-text">
                                                <span className="inline-flex items-center gap-1.5">
                                                    {item.name}
                                                    {isLow && (
                                                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-red-100 text-red-700 text-[9px] font-black">
                                                            <AlertCircle className="w-2.5 h-2.5" /> 庫存不足
                                                        </span>
                                                    )}
                                                </span>
                                            </td>
                                            {isHerbs && <td className="px-4 py-3 text-theme-text-muted text-xs">{item.concentration || '—'}</td>}
                                            <td className="px-4 py-3 text-right font-mono font-black text-theme-primary">${item.price.toFixed(2)}</td>
                                            <td className="px-4 py-3 text-center text-xs text-theme-text-muted">{item.unit}</td>
                                            <td className={`px-4 py-3 text-right font-mono font-black ${isLow ? 'text-red-600' : 'text-theme-text'}`}>{item.currentStock}</td>
                                            <td className="px-4 py-3 text-right font-mono font-bold text-theme-text-muted">{item.minStockAlert}</td>
                                            <td className="px-4 py-3 text-center">
                                                {isLow ? (
                                                    <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-red-100 text-red-700 text-[10px] font-black">
                                                        <AlertCircle className="w-3 h-3" /> 庫存不足
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-black">
                                                        <Check className="w-3 h-3" /> 正常
                                                    </span>
                                                )}
                                            </td>
                                            <td className="px-4 py-3 text-center">
                                                <div className="flex items-center justify-center gap-1">
                                                    <button
                                                        onClick={() => openStockModal(item, 'in')}
                                                        className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-sm transition-colors"
                                                        title="進貨 (+)"
                                                    >
                                                        <Plus className="w-4 h-4" />
                                                    </button>
                                                    <button
                                                        onClick={() => openStockModal(item, 'out')}
                                                        className="p-1.5 text-orange-600 hover:bg-orange-50 rounded-sm transition-colors"
                                                        title="扣減 (-)"
                                                    >
                                                        <Minus className="w-4 h-4" />
                                                    </button>
                                                    <button
                                                        onClick={() => openHistoryModal(item)}
                                                        className="p-1.5 text-theme-text-muted hover:text-blue-600 hover:bg-blue-50 rounded-sm transition-colors"
                                                        title="進出貨紀錄"
                                                    >
                                                        <History className="w-4 h-4" />
                                                    </button>
                                                    <button
                                                        onClick={() => openEditModal(item)}
                                                        className="p-1.5 text-theme-text-muted hover:text-theme-primary hover:bg-theme-bg rounded-sm transition-colors"
                                                        title="編輯"
                                                    >
                                                        <Edit2 className="w-4 h-4" />
                                                    </button>
                                                    <button
                                                        onClick={() => handleDelete(item.id)}
                                                        className="p-1.5 text-theme-text-muted hover:text-red-600 hover:bg-red-50 rounded-sm transition-colors"
                                                        title="刪除"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* ── Modals ───────────────────────────────────────────────────────── */}
            {modal && (
                <div
                    className="fixed inset-0 z-[200] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"
                    onClick={() => setModal(null)}
                >
                    <div
                        className="bg-theme-surface border border-theme-border rounded-xl shadow-2xl w-full max-w-md flex flex-col overflow-hidden"
                        onClick={e => e.stopPropagation()}
                    >
                        {/* Add / Edit Modal */}
                        {(modal.mode === 'add' || modal.mode === 'edit') && (
                            <>
                                <div className="px-6 py-4 border-b border-theme-border flex items-center justify-between">
                                    <h2 className="text-lg font-black text-theme-text">
                                        {modal.mode === 'add' ? '新增項目' : '編輯項目'}
                                    </h2>
                                    <button onClick={() => setModal(null)} className="p-1 text-theme-text-muted hover:bg-theme-bg rounded-lg"><X className="w-5 h-5" /></button>
                                </div>
                                <div className="p-6 space-y-4 max-h-[60vh] overflow-y-auto custom-scrollbar">
                                    <div className="grid grid-cols-2 gap-4">
                                        <div>
                                            <label className="text-xs font-bold text-theme-text-muted mb-1 block">編號</label>
                                            <input
                                                type="text"
                                                value={editForm.itemCode}
                                                onChange={e => setEditForm(f => ({ ...f, itemCode: e.target.value }))}
                                                className="w-full bg-theme-bg border border-theme-border rounded-lg px-3 py-2 text-sm font-bold focus:border-theme-primary outline-none"
                                                placeholder="輸入編號..."
                                            />
                                        </div>
                                        <div>
                                            <label className="text-xs font-bold text-theme-text-muted mb-1 block">名稱</label>
                                            <input
                                                type="text"
                                                value={editForm.name}
                                                onChange={e => setEditForm(f => ({ ...f, name: e.target.value }))}
                                                className="w-full bg-theme-bg border border-theme-border rounded-lg px-3 py-2 text-sm font-bold focus:border-theme-primary outline-none"
                                                placeholder="輸入名稱..."
                                            />
                                        </div>
                                    </div>
                                    {isHerbs && (
                                        <div>
                                            <label className="text-xs font-bold text-theme-text-muted mb-1 block">濃度</label>
                                            <input
                                                type="text"
                                                value={editForm.concentration}
                                                onChange={e => setEditForm(f => ({ ...f, concentration: e.target.value }))}
                                                className="w-full bg-theme-bg border border-theme-border rounded-lg px-3 py-2 text-sm font-bold focus:border-theme-primary outline-none"
                                                placeholder="例如 5:1..."
                                            />
                                        </div>
                                    )}
                                    <div className="grid grid-cols-3 gap-4">
                                        <div>
                                            <label className="text-xs font-bold text-theme-text-muted mb-1 block">售價</label>
                                            <input
                                                type="number"
                                                value={editForm.price}
                                                onChange={e => setEditForm(f => ({ ...f, price: parseFloat(e.target.value) || 0 }))}
                                                className="w-full bg-theme-bg border border-theme-border rounded-lg px-3 py-2 text-sm font-mono font-bold text-right focus:border-theme-primary outline-none"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-xs font-bold text-theme-text-muted mb-1 block">成本</label>
                                            <input
                                                type="number"
                                                value={editForm.cost}
                                                onChange={e => setEditForm(f => ({ ...f, cost: parseFloat(e.target.value) || 0 }))}
                                                className="w-full bg-theme-bg border border-theme-border rounded-lg px-3 py-2 text-sm font-mono font-bold text-right focus:border-theme-primary outline-none"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-xs font-bold text-theme-text-muted mb-1 block">單位</label>
                                            <input
                                                type="text"
                                                value={editForm.unit}
                                                onChange={e => setEditForm(f => ({ ...f, unit: e.target.value }))}
                                                className="w-full bg-theme-bg border border-theme-border rounded-lg px-3 py-2 text-sm font-bold focus:border-theme-primary outline-none"
                                            />
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-2 gap-4">
                                        <div>
                                            <label className="text-xs font-bold text-theme-text-muted mb-1 block">當前庫存</label>
                                            <input
                                                type="number"
                                                value={editForm.currentStock}
                                                onChange={e => setEditForm(f => ({ ...f, currentStock: parseFloat(e.target.value) || 0 }))}
                                                className="w-full bg-theme-bg border border-theme-border rounded-lg px-3 py-2 text-sm font-mono font-bold text-right focus:border-theme-primary outline-none"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-xs font-bold text-theme-text-muted mb-1 block">安全警示線</label>
                                            <input
                                                type="number"
                                                value={editForm.minStockAlert}
                                                onChange={e => setEditForm(f => ({ ...f, minStockAlert: parseFloat(e.target.value) || 0 }))}
                                                className="w-full bg-theme-bg border border-theme-border rounded-lg px-3 py-2 text-sm font-mono font-bold text-right focus:border-theme-primary outline-none"
                                            />
                                        </div>
                                    </div>
                                </div>
                                <div className="px-6 py-4 border-t border-theme-border flex justify-end gap-3">
                                    <button onClick={() => setModal(null)} className="px-4 py-2 text-sm font-bold text-theme-text-muted bg-theme-bg border border-theme-border rounded-lg hover:bg-theme-surface-alt transition-colors">取消</button>
                                    <button
                                        onClick={handleSaveItem}
                                        disabled={saving}
                                        className="px-6 py-2 text-sm font-bold text-white bg-theme-primary hover:bg-theme-primary/90 rounded-lg transition-all disabled:opacity-50"
                                    >
                                        {saving ? <LoadingSpinner /> : '儲存'}
                                    </button>
                                </div>
                            </>
                        )}

                        {/* Stock Adjust Modal */}
                        {modal.mode === 'stock' && stockItem && (
                            <>
                                <div className="px-6 py-4 border-b border-theme-border flex items-center justify-between">
                                    <h2 className="text-lg font-black text-theme-text">
                                        {stockMode === 'in' ? '進貨入庫' : '扣減庫存'} — {stockItem.name}
                                    </h2>
                                    <button onClick={() => setModal(null)} className="p-1 text-theme-text-muted hover:bg-theme-bg rounded-lg"><X className="w-5 h-5" /></button>
                                </div>
                                <div className="p-6 space-y-4">
                                    <div className="bg-theme-bg rounded-lg p-3 flex items-center justify-between">
                                        <span className="text-xs font-bold text-theme-text-muted">當前庫存</span>
                                        <span className="text-lg font-black font-mono text-theme-text">{stockItem.currentStock} {stockItem.unit}</span>
                                    </div>
                                    <div>
                                        <label className="text-xs font-bold text-theme-text-muted mb-1 block">
                                            {stockMode === 'in' ? '進貨數量' : '扣減數量'}
                                        </label>
                                        <input
                                            type="number"
                                            value={stockAmount}
                                            onChange={e => setStockAmount(e.target.value)}
                                            onKeyDown={e => { if (e.key === 'Enter') handleStockAdjust(); }}
                                            className="w-full bg-theme-bg border border-theme-border rounded-lg px-3 py-2 text-lg font-mono font-black text-right focus:border-theme-primary outline-none"
                                            placeholder="輸入數量..."
                                            autoFocus
                                        />
                                    </div>
                                    {stockMode === 'out' && stockItem.currentStock > 0 && (
                                        <p className="text-xs text-theme-text-muted">
                                            扣減後庫存：{Math.max(0, stockItem.currentStock - (parseFloat(stockAmount) || 0))} {stockItem.unit}
                                        </p>
                                    )}
                                </div>
                                <div className="px-6 py-4 border-t border-theme-border flex justify-end gap-3">
                                    <button onClick={() => setModal(null)} className="px-4 py-2 text-sm font-bold text-theme-text-muted bg-theme-bg border border-theme-border rounded-lg hover:bg-theme-surface-alt transition-colors">取消</button>
                                    <button
                                        onClick={handleStockAdjust}
                                        disabled={saving}
                                        className={`px-6 py-2 text-sm font-bold text-white rounded-lg transition-all disabled:opacity-50 ${stockMode === 'in' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-orange-600 hover:bg-orange-700'}`}
                                    >
                                        {saving ? <LoadingSpinner /> : '確認'}
                                    </button>
                                </div>
                            </>
                        )}

                        {/* Order List Modal */}
                        {modal.mode === 'order' && (
                            <>
                                <div className="px-6 py-4 border-b border-theme-border flex items-center justify-between print:hidden">
                                    <h2 className="text-lg font-black text-theme-text flex items-center gap-2">
                                        <ShoppingCart className="w-5 h-5 text-amber-600" />
                                        {isHerbs ? '訂藥單' : '訂貨單'}
                                    </h2>
                                    <button onClick={() => setModal(null)} className="p-1 text-theme-text-muted hover:bg-theme-bg rounded-lg print:hidden"><X className="w-5 h-5" /></button>
                                </div>
                                <div className="p-6 max-h-[50vh] overflow-y-auto custom-scrollbar">
                                    <div className="text-xs text-theme-text-muted mb-4">
                                        以下為目前庫存不足（低於安全警示線）的項目，建議補貨量為安全警示線的 2 倍。
                                    </div>
                                    <table className="w-full text-left text-sm border border-theme-border rounded-sm overflow-hidden">
                                        <thead className="bg-theme-bg text-theme-text-muted text-xs font-black uppercase tracking-wider">
                                            <tr>
                                                <th className="px-3 py-2">編號</th>
                                                <th className="px-3 py-2">名稱</th>
                                                <th className="px-3 py-2 text-right">當前庫存</th>
                                                <th className="px-3 py-2 text-right">警示線</th>
                                                <th className="px-3 py-2 text-right">建議補貨</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-theme-border">
                                            {lowStockItems.map(item => (
                                                <tr key={item.id}>
                                                    <td className="px-3 py-2 font-mono font-bold text-xs text-theme-text-muted">{item.itemCode}</td>
                                                    <td className="px-3 py-2 font-bold text-theme-text">{item.name}</td>
                                                    <td className="px-3 py-2 text-right font-mono font-black text-red-600">{item.currentStock} {item.unit}</td>
                                                    <td className="px-3 py-2 text-right font-mono font-bold text-theme-text-muted">{item.minStockAlert} {item.unit}</td>
                                                    <td className="px-3 py-2 text-right font-mono font-black text-emerald-600">
                                                        {Math.max(0, item.minStockAlert * 2 - item.currentStock)} {item.unit}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                                <div className="px-6 py-4 border-t border-theme-border flex justify-end gap-3 print:hidden">
                                    {poCreated && (
                                        <span className="text-xs font-bold text-emerald-600 flex items-center gap-1 mr-auto">
                                            <Check className="w-3 h-3" /> 已存入資料庫：{poCreated}
                                        </span>
                                    )}
                                    <button onClick={() => setModal(null)} className="px-4 py-2 text-sm font-bold text-theme-text-muted bg-theme-bg border border-theme-border rounded-lg hover:bg-theme-surface-alt transition-colors">關閉</button>
                                    {!poCreated && (
                                        <button
                                            onClick={handleCreatePurchaseOrder}
                                            disabled={saving}
                                            className="flex items-center gap-2 px-6 py-2 text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-all disabled:opacity-50"
                                        >
                                            {saving ? <LoadingSpinner /> : <Check className="w-4 h-4" />} 存入資料庫
                                        </button>
                                    )}
                                    <button
                                        onClick={() => window.print()}
                                        className="flex items-center gap-2 px-6 py-2 text-sm font-bold text-white bg-theme-primary hover:bg-theme-primary/90 rounded-lg transition-all"
                                    >
                                        <Printer className="w-4 h-4" /> 列印
                                    </button>
                                </div>
                            </>
                        )}

                        {/* History Modal */}
                        {modal.mode === 'history' && historyItem && (
                            <>
                                <div className="px-6 py-4 border-b border-theme-border flex items-center justify-between">
                                    <h2 className="text-lg font-black text-theme-text flex items-center gap-2">
                                        <History className="w-5 h-5 text-blue-600" />
                                        進出貨紀錄 — {historyItem.name}
                                    </h2>
                                    <button onClick={() => setModal(null)} className="p-1 text-theme-text-muted hover:bg-theme-bg rounded-lg"><X className="w-5 h-5" /></button>
                                </div>
                                <div className="p-6 max-h-[50vh] overflow-y-auto custom-scrollbar">
                                    {historyLoading ? (
                                        <div className="flex justify-center py-8"><LoadingSpinner /></div>
                                    ) : historyData.length === 0 ? (
                                        <div className="text-center py-8 text-sm font-bold text-theme-text-muted">尚無進出貨紀錄</div>
                                    ) : (
                                        <table className="w-full text-left text-sm border border-theme-border rounded-sm overflow-hidden">
                                            <thead className="bg-theme-bg text-theme-text-muted text-xs font-black uppercase tracking-wider">
                                                <tr>
                                                    <th className="px-3 py-2">時間</th>
                                                    <th className="px-3 py-2">類型</th>
                                                    <th className="px-3 py-2 text-right">數量</th>
                                                    <th className="px-3 py-2 text-right">餘額</th>
                                                    <th className="px-3 py-2">備註</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-theme-border">
                                                {historyData.map(tx => (
                                                    <tr key={tx.id}>
                                                        <td className="px-3 py-2 text-xs text-theme-text-muted">{new Date(tx.createdAt).toLocaleString('zh-TW')}</td>
                                                        <td className="px-3 py-2">
                                                            {tx.type === 'stock_in' && <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-black">進貨</span>}
                                                            {tx.type === 'stock_out' && <span className="px-2 py-0.5 rounded-full bg-orange-100 text-orange-700 text-[10px] font-black">扣減</span>}
                                                            {tx.type === 'adjustment' && <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 text-[10px] font-black">調整</span>}
                                                        </td>
                                                        <td className="px-3 py-2 text-right font-mono font-black">{tx.quantity}</td>
                                                        <td className="px-3 py-2 text-right font-mono font-bold text-theme-text-muted">{tx.balanceAfter ?? '—'}</td>
                                                        <td className="px-3 py-2 text-xs text-theme-text-muted">{tx.note || '—'}</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    )}
                                </div>
                                <div className="px-6 py-4 border-t border-theme-border flex justify-end gap-3">
                                    <button onClick={() => setModal(null)} className="px-4 py-2 text-sm font-bold text-theme-text-muted bg-theme-bg border border-theme-border rounded-lg hover:bg-theme-surface-alt transition-colors">關閉</button>
                                </div>
                            </>
                        )}

                        {/* Batch Stock / Alert Modal */}
                        {(modal.mode === 'batchStock' || modal.mode === 'batchAlert') && (
                            <>
                                <div className="px-6 py-4 border-b border-theme-border flex items-center justify-between">
                                    <h2 className="text-lg font-black text-theme-text">
                                        {modal.mode === 'batchStock' ? '批量設定當前庫存' : '批量設定安全警示線'}
                                    </h2>
                                    <button onClick={() => setModal(null)} className="p-1 text-theme-text-muted hover:bg-theme-bg rounded-lg"><X className="w-5 h-5" /></button>
                                </div>
                                <div className="p-6 space-y-4">
                                    <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs font-bold text-amber-700">
                                        將把「{selectedLibrary?.name}」藥庫中所有藥品的{modal.mode === 'batchStock' ? '當前庫存' : '安全警示線'}統一設定為以下數值。
                                    </div>
                                    <div>
                                        <label className="text-xs font-bold text-theme-text-muted mb-1 block">
                                            {modal.mode === 'batchStock' ? '庫存數值' : '警示線數值'}
                                        </label>
                                        <input
                                            type="number"
                                            value={batchValue}
                                            onChange={e => setBatchValue(e.target.value)}
                                            onKeyDown={e => { if (e.key === 'Enter') handleBatchSet(); }}
                                            className="w-full bg-theme-bg border border-theme-border rounded-lg px-3 py-2 text-lg font-mono font-black text-right focus:border-theme-primary outline-none"
                                            placeholder="輸入數值..."
                                            autoFocus
                                        />
                                    </div>
                                </div>
                                <div className="px-6 py-4 border-t border-theme-border flex justify-end gap-3">
                                    <button onClick={() => setModal(null)} className="px-4 py-2 text-sm font-bold text-theme-text-muted bg-theme-bg border border-theme-border rounded-lg hover:bg-theme-surface-alt transition-colors">取消</button>
                                    <button
                                        onClick={handleBatchSet}
                                        disabled={saving}
                                        className="px-6 py-2 text-sm font-bold text-white bg-theme-primary hover:bg-theme-primary/90 rounded-lg transition-all disabled:opacity-50"
                                    >
                                        {saving ? <LoadingSpinner /> : '確認套用'}
                                    </button>
                                </div>
                            </>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
