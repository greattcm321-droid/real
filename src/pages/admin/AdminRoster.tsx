import { useCallback, useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, CalendarDays, Clock, Loader2, X } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import {
    rosterService,
    type RosterRow,
    type RosterSession,
    type DoctorOption,
} from '../../services/rosterService'

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六']

type Choice = '劉醫師' | '黃醫師' | '休診' | '敬請預約'
const CHOICES: Choice[] = ['劉醫師', '黃醫師', '休診', '敬請預約']

interface SessionEdit {
    choice: Choice
    note: string
}

interface DayDisplay {
    label: string
    className: string
}

function sessionDisplay(row: RosterRow | undefined): DayDisplay | null {
    if (!row) return null
    if (row.status === 'closed') return { label: '休診', className: 'text-gray-400 bg-gray-50' }
    if (row.status === 'by_appointment') return { label: '敬請預約', className: 'text-orange-600 bg-orange-50 border border-orange-200' }
    if (row.doctorLabel === '劉醫師') return { label: '劉醫師', className: 'text-green-800 bg-green-100' }
    if (row.doctorLabel === '黃醫師') return { label: '黃醫師', className: 'text-yellow-800 bg-yellow-100' }
    if (row.doctorLabel) return { label: row.doctorLabel, className: 'text-theme-text bg-theme-surface-alt' }
    return null
}

function toChoice(row: RosterRow | undefined): Choice {
    if (!row) return '休診'
    if (row.status === 'by_appointment') return '敬請預約'
    if (row.status === 'open' && row.doctorLabel === '黃醫師') return '黃醫師'
    if (row.status === 'open' && row.doctorLabel === '劉醫師') return '劉醫師'
    return '休診'
}

function pad2(n: number): string {
    return String(n).padStart(2, '0')
}

export default function AdminRoster() {
    const { userProfile } = useAuth()
    const today = new Date()
    const [year, setYear] = useState(today.getFullYear())
    const [month, setMonth] = useState(today.getMonth() + 1)
    const [rows, setRows] = useState<RosterRow[]>([])
    const [doctors, setDoctors] = useState<DoctorOption[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')
    const [saving, setSaving] = useState(false)
    const [saveError, setSaveError] = useState('')
    const [editingDate, setEditingDate] = useState<string | null>(null)
    const [morningEdit, setMorningEdit] = useState<SessionEdit>({ choice: '休診', note: '' })
    const [afternoonEdit, setAfternoonEdit] = useState<SessionEdit>({ choice: '休診', note: '' })

    const load = useCallback(async () => {
        setLoading(true)
        setError('')
        try {
            const [data, docs] = await Promise.all([
                rosterService.getByMonth(year, month),
                rosterService.getDoctorOptions(),
            ])
            setRows(data)
            setDoctors(docs)
        } catch (err) {
            console.error('Failed to fetch roster:', err)
            setError('載入排班資料失敗，請稍後再試。')
        } finally {
            setLoading(false)
        }
    }, [year, month])

    useEffect(() => {
        load()
    }, [load])

    const rowMap = useMemo(() => {
        const m = new Map<string, RosterRow>()
        rows.forEach(r => m.set(`${r.rosterDate}|${r.session}`, r))
        return m
    }, [rows])

    const lastUpdated = useMemo(() => {
        if (rows.length === 0) return null
        return rows.reduce((max, r) => (r.updatedAt > max ? r.updatedAt : max), rows[0].updatedAt)
    }, [rows])

    const cells = useMemo(() => {
        const firstDow = new Date(Date.UTC(year, month - 1, 1)).getUTCDay()
        const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate()
        const list: ({ date: number; dateStr: string; dow: number } | null)[] = []
        for (let i = 0; i < firstDow; i++) list.push(null)
        for (let d = 1; d <= daysInMonth; d++) {
            const dow = (firstDow + d - 1) % 7
            list.push({ date: d, dateStr: `${year}-${pad2(month)}-${pad2(d)}`, dow })
        }
        return list
    }, [year, month])

    const shiftMonth = (delta: number) => {
        let y = year
        let m = month + delta
        if (m < 1) { m = 12; y -= 1 }
        if (m > 12) { m = 1; y += 1 }
        setYear(y)
        setMonth(m)
    }

    const openEdit = (dateStr: string) => {
        const morning = rowMap.get(`${dateStr}|morning`)
        const afternoon = rowMap.get(`${dateStr}|afternoon`)
        setMorningEdit({ choice: toChoice(morning), note: morning?.note || '' })
        setAfternoonEdit({ choice: toChoice(afternoon), note: afternoon?.note || '' })
        setSaveError('')
        setEditingDate(dateStr)
    }

    const saveEdit = async () => {
        if (!editingDate) return
        setSaving(true)
        setSaveError('')
        try {
            const sessions: { session: RosterSession; edit: SessionEdit }[] = [
                { session: 'morning', edit: morningEdit },
                { session: 'afternoon', edit: afternoonEdit },
            ]
            for (const { session, edit } of sessions) {
                if (edit.choice === '休診') {
                    await rosterService.upsertSession({
                        rosterDate: editingDate, session, status: 'closed',
                        doctorId: null, doctorLabel: null, note: edit.note,
                        updatedBy: userProfile?.id || null,
                    })
                } else if (edit.choice === '敬請預約') {
                    await rosterService.upsertSession({
                        rosterDate: editingDate, session, status: 'by_appointment',
                        doctorId: null, doctorLabel: null, note: edit.note,
                        updatedBy: userProfile?.id || null,
                    })
                } else {
                    const match = doctors.find(d => d.label === edit.choice)
                    await rosterService.upsertSession({
                        rosterDate: editingDate, session, status: 'open',
                        doctorId: match?.id || null, doctorLabel: edit.choice, note: edit.note,
                        updatedBy: userProfile?.id || null,
                    })
                }
            }
            setEditingDate(null)
            await load()
        } catch (err) {
            console.error('Failed to save roster:', err)
            setSaveError('儲存失敗，請稍後再試。')
        } finally {
            setSaving(false)
        }
    }

    const renderDayCell = (cell: { date: number; dateStr: string; dow: number }) => {
        const morning = sessionDisplay(rowMap.get(`${cell.dateStr}|morning`))
        const afternoon = sessionDisplay(rowMap.get(`${cell.dateStr}|afternoon`))
        const collapsed = morning && afternoon
            && morning.label === afternoon.label
            && morning.className === afternoon.className
        const isToday = cell.dateStr === `${today.getFullYear()}-${pad2(today.getMonth() + 1)}-${pad2(today.getDate())}`
        return (
            <button
                key={cell.dateStr}
                onClick={() => openEdit(cell.dateStr)}
                className={`min-h-[84px] p-2 text-left rounded-lg border transition-colors hover:border-theme-primary/40 bg-theme-surface flex flex-col gap-1 ${cell.dow === 0 ? 'border-red-100' : cell.dow === 6 ? 'border-blue-100' : 'border-theme-border'} ${isToday ? 'ring-1 ring-theme-primary/50' : ''}`}
            >
                <span className={`text-xs font-bold ${cell.dow === 0 ? 'text-red-500' : cell.dow === 6 ? 'text-blue-500' : 'text-theme-text-muted'}`}>
                    {cell.date}
                </span>
                {collapsed ? (
                    <span className={`text-[11px] font-bold rounded px-1.5 py-0.5 text-center ${morning.className}`}>全日 {morning.label}</span>
                ) : (
                    <>
                        <span className={`text-[11px] font-bold rounded px-1.5 py-0.5 text-center ${morning ? morning.className : 'text-transparent'}`}>
                            {morning ? `早診 ${morning.label}` : '早診'}
                        </span>
                        <span className={`text-[11px] font-bold rounded px-1.5 py-0.5 text-center ${afternoon ? afternoon.className : 'text-transparent'}`}>
                            {afternoon ? `午晚診 ${afternoon.label}` : '午晚診'}
                        </span>
                    </>
                )}
            </button>
        )
    }

    const renderChoiceButtons = (value: Choice, onChange: (c: Choice) => void) => (
        <div className="grid grid-cols-2 gap-2">
            {CHOICES.map(c => (
                <button
                    key={c}
                    type="button"
                    onClick={() => onChange(c)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                        value === c
                            ? 'bg-theme-primary text-white border-theme-primary'
                            : 'bg-theme-surface text-theme-text-muted border-theme-border hover:bg-theme-surface-alt'
                    }`}
                >
                    {c}
                </button>
            ))}
        </div>
    )

    return (
        <div className="p-6 max-w-6xl mx-auto">
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div>
                    <h1 className="text-xl font-bold text-theme-text flex items-center gap-2">
                        <CalendarDays size={20} className="text-theme-primary" />
                        排班管理
                    </h1>
                    <p className="text-xs text-theme-text-muted mt-1 flex items-center gap-1">
                        <Clock size={12} />
                        {lastUpdated
                            ? `最後更新：${lastUpdated.slice(0, 10)} ${lastUpdated.slice(11, 16)}`
                            : '最後更新：—'}
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <button onClick={() => shiftMonth(-1)} className="p-2 rounded-lg border border-theme-border text-theme-text-muted hover:bg-theme-surface-alt" title="上月">
                        <ChevronLeft size={16} />
                    </button>
                    <span className="text-sm font-bold text-theme-text px-2">{year} 年 {pad2(month)} 月</span>
                    <button onClick={() => shiftMonth(1)} className="p-2 rounded-lg border border-theme-border text-theme-text-muted hover:bg-theme-surface-alt" title="下月">
                        <ChevronRight size={16} />
                    </button>
                    <button
                        onClick={() => { setYear(today.getFullYear()); setMonth(today.getMonth() + 1) }}
                        className="px-3 py-1.5 rounded-lg text-xs font-bold border border-theme-border text-theme-text-muted hover:bg-theme-surface-alt"
                    >
                        今月
                    </button>
                </div>
            </div>

            {loading && (
                <div className="flex items-center justify-center gap-2 py-16 text-theme-text-muted">
                    <Loader2 size={18} className="animate-spin" /> 載入中…
                </div>
            )}

            {!loading && error && (
                <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-red-600 text-sm">{error}</div>
            )}

            {!loading && !error && rows.length === 0 && (
                <div className="py-16 text-center">
                    <CalendarDays size={36} className="mx-auto text-theme-text-muted/50 mb-3" />
                    <p className="text-sm font-bold text-theme-text-muted">未匯入排班</p>
                    <p className="text-xs text-theme-text-muted mt-1">{year} 年 {pad2(month)} 月沒有排班資料。</p>
                </div>
            )}

            {!loading && !error && rows.length > 0 && (
                <>
                    <div className="grid grid-cols-7 gap-1.5 mb-1.5">
                        {WEEKDAYS.map((d, i) => (
                            <div key={d} className={`text-center text-xs font-bold py-1 ${i === 0 ? 'text-red-500' : i === 6 ? 'text-blue-500' : 'text-theme-text-muted'}`}>
                                {d}
                            </div>
                        ))}
                    </div>
                    <div className="grid grid-cols-7 gap-1.5">
                        {cells.map((cell, idx) => (cell ? renderDayCell(cell) : <div key={`empty-${idx}`} />))}
                    </div>
                </>
            )}

            {/* Edit panel */}
            {editingDate && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => !saving && setEditingDate(null)}>
                    <div
                        className="bg-theme-surface rounded-xl shadow-xl w-full max-w-md p-5"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between mb-4">
                            <h2 className="text-base font-bold text-theme-text">
                                {Number(editingDate.slice(5, 7))} 月 {Number(editingDate.slice(8, 10))} 日排班
                            </h2>
                            <button onClick={() => setEditingDate(null)} className="p-1 rounded text-theme-text-muted hover:bg-theme-surface-alt" disabled={saving}>
                                <X size={18} />
                            </button>
                        </div>

                        <div className="space-y-4">
                            <div>
                                <p className="text-xs font-bold text-theme-text mb-2">早診</p>
                                {renderChoiceButtons(morningEdit.choice, c => setMorningEdit({ ...morningEdit, choice: c }))}
                                <input
                                    type="text"
                                    value={morningEdit.note}
                                    onChange={(e) => setMorningEdit({ ...morningEdit, note: e.target.value })}
                                    placeholder="備註（可留空）"
                                    className="input-field mt-2 text-xs"
                                    disabled={saving}
                                />
                            </div>
                            <div>
                                <p className="text-xs font-bold text-theme-text mb-2">午晚診</p>
                                {renderChoiceButtons(afternoonEdit.choice, c => setAfternoonEdit({ ...afternoonEdit, choice: c }))}
                                <input
                                    type="text"
                                    value={afternoonEdit.note}
                                    onChange={(e) => setAfternoonEdit({ ...afternoonEdit, note: e.target.value })}
                                    placeholder="備註（可留空）"
                                    className="input-field mt-2 text-xs"
                                    disabled={saving}
                                />
                            </div>
                        </div>

                        {saveError && (
                            <div className="mt-3 p-2 rounded bg-red-50 border border-red-200 text-red-600 text-xs">{saveError}</div>
                        )}

                        <div className="flex justify-end gap-2 mt-5">
                            <button
                                onClick={() => setEditingDate(null)}
                                className="px-4 py-2 rounded-lg text-xs font-bold border border-theme-border text-theme-text-muted hover:bg-theme-surface-alt"
                                disabled={saving}
                            >
                                取消
                            </button>
                            <button
                                onClick={saveEdit}
                                className="btn-primary px-4 py-2 text-xs font-bold flex items-center gap-1.5"
                                disabled={saving}
                            >
                                {saving && <Loader2 size={14} className="animate-spin" />}
                                儲存
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}
