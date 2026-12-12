import { useEffect, useMemo, useState } from 'react'
import { Search, Loader2, Package, AlertTriangle } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { herbLibraryService } from '../../services/herbLibraryService'
import type { HerbLibrary, HerbLibraryItem } from '../../types'
import { getLibraryColorClasses } from '../admin/AdminInventory'

export default function NurseInventory() {
    const { activeClinicId } = useAuth()
    const clinicId = activeClinicId

    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [libraries, setLibraries] = useState<HerbLibrary[]>([])
    const [items, setItems] = useState<HerbLibraryItem[]>([])
    const [libraryFilter, setLibraryFilter] = useState<string>('')
    const [search, setSearch] = useState('')

    useEffect(() => {
        if (!clinicId) return
        let active = true

        const load = async () => {
            setLoading(true)
            setError(null)
            try {
                const libs = await herbLibraryService.getLibraries(clinicId)
                const libIds = libs.map((l) => l.id)
                const allItems = libIds.length > 0 ? await herbLibraryService.getAllItems(libIds) : []
                if (active) {
                    setLibraries(libs)
                    setItems(allItems)
                }
            } catch (e: any) {
                if (active) setError(e?.message ?? '載入庫存資料時發生錯誤')
            } finally {
                if (active) setLoading(false)
            }
        }

        load()
        return () => { active = false }
    }, [clinicId])

    const libraryNameMap = useMemo(() => {
        const map: Record<string, string> = {}
        for (const lib of libraries) map[lib.id] = lib.name
        return map
    }, [libraries])

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase()
        return items.filter((it) => {
            if (libraryFilter && it.libraryId !== libraryFilter) return false
            if (!q) return true
            return it.name?.toLowerCase().includes(q) || it.itemId?.toLowerCase().includes(q)
        })
    }, [items, libraryFilter, search])

    const lowStockCount = filtered.filter((it) => it.currentStock <= it.minStockAlert).length

    return (
        <div className="space-y-6">
            <div>
                <h1 className="text-2xl font-bold text-theme-primary">藥材庫存</h1>
                <p className="text-theme-text-muted text-sm mt-1">查看藥材現有庫存量（唯讀，調整庫存請聯絡管理員）</p>
            </div>

            {error && (
                <div className="card p-4 rounded-sm border-red-500/40 bg-red-500/10">
                    <p className="text-sm text-red-400">載入庫存失敗：{error}</p>
                </div>
            )}

            {/* Search & filter */}
            <div className="bg-theme-surface p-4 rounded-sm border border-theme-border flex flex-wrap gap-3 shadow-sm items-center">
                <div className="relative flex-1 min-w-[260px]">
                    <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-theme-text-muted" />
                    <input
                        type="text"
                        placeholder="搜尋藥材名稱或編號..."
                        className="input-field pl-10"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />
                </div>
                <select
                    className="input-field w-auto min-w-[160px]"
                    value={libraryFilter}
                    onChange={(e) => setLibraryFilter(e.target.value)}
                >
                    <option value="">全部藥庫</option>
                    {libraries.map((lib) => (
                        <option key={lib.id} value={lib.id}>{lib.name}</option>
                    ))}
                </select>
                <span className="text-xs font-bold text-theme-text-muted">
                    {filtered.length} 項{lowStockCount > 0 && (
                        <span className="text-amber-500 ml-2 inline-flex items-center gap-1">
                            <AlertTriangle size={12} /> {lowStockCount} 項低於警報線
                        </span>
                    )}
                </span>
            </div>

            {/* Stock table */}
            <div className="bg-theme-surface rounded-sm border border-theme-border overflow-hidden shadow-sm min-h-[400px]">
                {loading ? (
                    <div className="flex flex-col items-center justify-center py-32 text-theme-text-muted gap-3">
                        <Loader2 className="animate-spin" size={32} />
                        <span>載入中…</span>
                    </div>
                ) : filtered.length === 0 ? (
                    <div className="text-center py-32 text-theme-text-muted">
                        <Package className="mx-auto mb-4 opacity-20" size={64} />
                        <p>{search || libraryFilter ? '沒有符合條件的藥材' : '尚無藥材資料'}</p>
                    </div>
                ) : (
                    <table className="w-full text-left">
                        <thead>
                            <tr className="bg-theme-bg/50 border-b border-theme-border">
                                <th className="px-6 py-4 text-sm font-bold text-theme-text">藥材名稱</th>
                                <th className="px-6 py-4 text-sm font-bold text-theme-text">編號</th>
                                <th className="px-6 py-4 text-sm font-bold text-theme-text">藥庫</th>
                                <th className="px-6 py-4 text-sm font-bold text-theme-text">濃度</th>
                                <th className="px-6 py-4 text-sm font-bold text-theme-text text-right">現有庫存</th>
                                <th className="px-6 py-4 text-sm font-bold text-theme-text text-right">警報線</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-theme-border/50">
                            {filtered.map((it) => {
                                const isLow = it.currentStock <= it.minStockAlert
                                const lib = libraries.find((l) => l.id === it.libraryId)
                                const color = lib ? getLibraryColorClasses(lib.color) : null
                                return (
                                    <tr key={it.id} className="hover:bg-theme-primary/5 transition-colors">
                                        <td className="px-6 py-4">
                                            <span className="font-bold text-theme-text">{it.name}</span>
                                            {isLow && (
                                                <span className="inline-flex items-center gap-1 ml-2 px-1.5 py-0.5 rounded bg-amber-50 text-amber-600 text-[10px] font-bold border border-amber-200 align-middle">
                                                    <AlertTriangle size={9} /> 低庫存
                                                </span>
                                            )}
                                        </td>
                                        <td className="px-6 py-4 text-theme-text-muted text-sm font-mono">{it.itemId || '—'}</td>
                                        <td className="px-6 py-4">
                                            <span className={`inline-flex px-2 py-0.5 rounded text-[10px] font-bold border ${color ? `${color.bg} ${color.text} ${color.border}` : 'bg-theme-bg text-theme-text-muted border-theme-border'}`}>
                                                {libraryNameMap[it.libraryId] || '—'}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4 text-theme-text-muted text-sm">{it.concentration || '—'}</td>
                                        <td className={`px-6 py-4 text-right font-mono font-bold text-sm ${isLow ? 'text-amber-500' : 'text-theme-text'}`}>
                                            {it.currentStock} {it.unit}
                                        </td>
                                        <td className="px-6 py-4 text-right text-theme-text-muted text-sm font-mono">
                                            {it.minStockAlert} {it.unit}
                                        </td>
                                    </tr>
                                )
                            })}
                        </tbody>
                    </table>
                )}
            </div>
        </div>
    )
}
