import React, { useState, useEffect, useMemo } from 'react';
import { Search, ChevronDown, ChevronRight, BookOpen, AlertCircle, Loader2 } from 'lucide-react';

// 🔥 修改這裡：加上一個 "../" 讓它往上跳三層回到 src
import { useAuth } from '../../../contexts/AuthContext';
import { supabase } from '../../../config/supabase';
import { herbLibraryService } from '../../../services/herbLibraryService';

interface MateriaMedicaSidebarProps {
    onAddHerb: (herb: any) => void; // 升級為傳遞整個藥品物件
}

const MateriaMedicaSidebar: React.FC<MateriaMedicaSidebarProps> = ({ onAddHerb }) => {
    const { activeClinicId } = useAuth();
    const clinicId = activeClinicId;

    const [activeTab, setActiveTab] = useState('中藥庫');
    const [expandedSections, setExpandedSections] = useState<string[]>(['氣', '味']);
    const [searchQuery, setSearchQuery] = useState('');
    const [inventoryItems, setInventoryItems] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);

    // 1. 從 Supabase 抓取庫存資料
    useEffect(() => {
        if (!clinicId) return;
        
        const fetchInventory = async () => {
            setLoading(true);
            try {
                const libraries = await herbLibraryService.getLibraries(clinicId);
                const categoryByLibrary = new Map(libraries.map(lib => [lib.id, lib.category]));
                const libraryIds = libraries.map(lib => lib.id);
                if (libraryIds.length === 0) { setInventoryItems([]); return; }

                const pageSize = 1000;
                const rows: any[] = [];
                for (let from = 0; ; from += pageSize) {
                    const { data, error } = await supabase.from('herb_library_items').select('*').in('library_id', libraryIds).order('name', { ascending: true }).range(from, from + pageSize - 1);
                    if (error) throw error;
                    rows.push(...(data || []));
                    if (!data || data.length < pageSize) break;
                }

                setInventoryItems(rows.map(row => ({ ...row, item_code: row.item_id, category: categoryByLibrary.get(row.library_id) || 'herb' })));
            } catch (err) {
                console.error('Failed to fetch herb library items:', err);
            } finally {
                setLoading(false);
            }
        };

        fetchInventory();
    }, [clinicId]);

    // 2. 搜尋過濾邏輯
    const filteredItems = useMemo(() => {
        if (!searchQuery.trim()) return inventoryItems;
        const q = searchQuery.toLowerCase();
        return inventoryItems.filter(item => 
            (item.name && item.name.toLowerCase().includes(q)) || 
            (item.item_code && item.item_code.toLowerCase().includes(q))
        );
    }, [inventoryItems, searchQuery]);

    const toggleSection = (section: string) => {
        setExpandedSections(prev =>
            prev.includes(section) ? prev.filter(s => s !== section) : [...prev, section]
        );
    };

    const categories = [
        { name: '氣', tags: ['寒', '熱', '温', '涼', '平'] },
        { name: '味', tags: ['澀', '淡', '酸', '苦', '甘', '辛', '咸', '毒', '無毒'] },
        { name: '歸經', tags: ['肝', '心', '脾', '肺', '腎', '心包', '膽', '小腸', '胃', '大腸', '膀胱', '三焦'] }
    ];

    return (
        <div className="flex flex-col h-full w-full" style={{ background: 'var(--surface)' }}>
            {/* 頂部搜尋與 Tab */}
            <div className="p-4 border-b shrink-0" style={{ borderColor: 'var(--border)' }}>
                <div className="relative mb-4">
                    <Search className="absolute left-3 top-2.5" size={16} style={{ color: 'var(--text-muted)' }} />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="搜尋藥品名稱或編號..."
                        className="w-full bg-theme-bg border border-theme-border rounded-lg py-2 pl-10 pr-3 text-sm focus:border-theme-primary outline-none transition-colors"
                        style={{ color: 'var(--text)' }}
                    />
                </div>
                <div className="flex gap-2 overflow-x-auto pb-2 custom-scrollbar">
                    {['中藥庫', '黃帝內經', '傷寒論', '本草從新'].map(tab => (
                        <button
                            key={tab}
                            onClick={() => setActiveTab(tab)}
                            className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-colors border`}
                            style={activeTab === tab ? {
                                background: 'var(--primary-muted)',
                                color: 'var(--primary)',
                                borderColor: 'var(--primary)',
                            } : {
                                background: 'var(--surface-alt)',
                                color: 'var(--text-muted)',
                                borderColor: 'var(--border)',
                            }}
                        >
                            {tab}
                        </button>
                    ))}
                </div>
            </div>

            {/* 內容區 */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4 custom-scrollbar">
                {activeTab === '中藥庫' ? (
                    <>
                        {/* 如果沒有搜尋關鍵字，顯示分類過濾器 (保留原UI風格) */}
                        {!searchQuery.trim() && (
                            <div className="space-y-2">
                                {categories.map(cat => (
                                    <div key={cat.name} className="rounded-lg overflow-hidden border" style={{ borderColor: 'var(--border)' }}>
                                        <button
                                            onClick={() => toggleSection(cat.name)}
                                            className="w-full flex items-center justify-between p-2 transition-colors"
                                            style={{ background: 'var(--surface-alt)' }}
                                        >
                                            <span className="text-xs font-bold" style={{ color: 'var(--text)' }}>{cat.name}</span>
                                            {expandedSections.includes(cat.name)
                                                ? <ChevronDown size={14} style={{ color: 'var(--text-muted)' }} />
                                                : <ChevronRight size={14} style={{ color: 'var(--text-muted)' }} />}
                                        </button>
                                        {expandedSections.includes(cat.name) && (
                                            <div className="p-2 flex flex-wrap gap-1.5" style={{ background: 'var(--surface)' }}>
                                                {cat.tags.map(tag => (
                                                    <span
                                                        key={tag}
                                                        className="px-2 py-0.5 text-[10px] rounded cursor-pointer transition-colors"
                                                        style={{ background: 'var(--surface-alt)', color: 'var(--text-muted)', border: '1px solid var(--border)' }}
                                                        onMouseEnter={e => {
                                                            (e.target as HTMLElement).style.background = 'var(--primary-muted)';
                                                            (e.target as HTMLElement).style.color = 'var(--primary)';
                                                        }}
                                                        onMouseLeave={e => {
                                                            (e.target as HTMLElement).style.background = 'var(--surface-alt)';
                                                            (e.target as HTMLElement).style.color = 'var(--text-muted)';
                                                        }}
                                                    >
                                                        {tag}
                                                    </span>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}

                        {/* 藥材清單 (動態資料) */}
                        <div className="pt-2">
                            <div className="flex items-center justify-between mb-2">
                                <h4 className="text-[10px] uppercase tracking-wider font-bold" style={{ color: 'var(--text-muted)' }}>
                                    {searchQuery ? '搜尋結果' : '全部藥品'}
                                </h4>
                                <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                    共 {filteredItems.length} 項
                                </span>
                            </div>

                            {loading ? (
                                <div className="flex flex-col items-center justify-center py-10" style={{ color: 'var(--text-muted)' }}>
                                    <Loader2 size={24} className="animate-spin mb-2 text-theme-primary" />
                                    <p className="text-xs">載入庫存中...</p>
                                </div>
                            ) : filteredItems.length === 0 ? (
                                <div className="text-center py-8 text-xs" style={{ color: 'var(--text-muted)' }}>
                                    找不到符合的藥品
                                </div>
                            ) : (
                                <div className="grid grid-cols-2 gap-2">
                                    {filteredItems.map(item => {
                                        const isLowStock = item.current_stock <= item.min_stock_alert;
                                        
                                        return (
                                            <button
                                                key={item.id}
                                                onClick={() => onAddHerb(item)}
                                                className="flex flex-col p-2 rounded transition-all text-left group"
                                                style={{ background: 'var(--surface-alt)', border: '1px solid var(--border)' }}
                                                onMouseEnter={e => {
                                                    (e.currentTarget as HTMLElement).style.borderColor = 'var(--primary)';
                                                }}
                                                onMouseLeave={e => {
                                                    (e.currentTarget as HTMLElement).style.borderColor = 'var(--border)';
                                                }}
                                            >
                                                <div className="flex justify-between items-start w-full mb-1">
                                                    <span className="text-sm font-bold truncate pr-1" style={{ color: 'var(--text)' }}>
                                                        {item.name}
                                                    </span>
                                                    {isLowStock && (
                                                        <AlertCircle size={14} className="text-red-500 shrink-0" />
                                                    )}
                                                </div>
                                                
                                                <div className="flex justify-between items-end w-full mt-auto">
                                                    <span className="text-[10px] font-mono truncate" style={{ color: 'var(--text-muted)' }}>
                                                        {item.item_code} {item.concentration ? `(${item.concentration})` : ''}
                                                    </span>
                                                    <span className={`text-[10px] whitespace-nowrap ml-1 ${isLowStock ? 'text-red-500 font-bold' : 'text-theme-text-muted'}`}>
                                                        存量: {item.current_stock}
                                                    </span>
                                                </div>
                                            </button>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    </>
                ) : (
                    <div className="flex flex-col items-center justify-center py-10" style={{ color: 'var(--text-muted)' }}>
                        <BookOpen size={32} className="mb-2 opacity-20" />
                        <p className="text-xs italic">{activeTab} 內容載入中...</p>
                    </div>
                )}
            </div>
        </div>
    );
};

export default MateriaMedicaSidebar;