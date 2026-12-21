import { useState, useEffect, useCallback } from 'react'
import {
    Pill, Clock, Search, Loader2, AlertTriangle, CheckCircle2, Printer,
    Send, FlaskConical, User, Phone, FileText, Flame, ClipboardList, X
} from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { useClinicStore } from '../../contexts/ClinicContext'
import { useRealtime } from '../../hooks/useRealtime'
import {
    fetchDispenseQueue, fetchDispenseWorkspace, completeDispense,
    type DispenseQueueItem, type DispenseWorkspace, type DispenseHerb,
} from '../../services/dispensingService'
import { PrescriptionPrintDocument, type PrescriptionPrintData } from '../../components/print/MedicalDocuments'
import type { Appointment } from '../../types'

export default function NurseDispensing() {
    const { activeClinicId, session } = useAuth()
    const { clinic } = useClinicStore()
    const clinicId = activeClinicId
    const { data: allAppointments } = useRealtime<Appointment>('appointments', clinicId)

    const [queue, setQueue] = useState<DispenseQueueItem[]>([])
    const [selectedId, setSelectedId] = useState<string | null>(null)
    const [workspace, setWorkspace] = useState<DispenseWorkspace | null>(null)
    const [loadingQueue, setLoadingQueue] = useState(true)
    const [loadingWorkspace, setLoadingWorkspace] = useState(false)
    const [searchQuery, setSearchQuery] = useState('')
    const [dispenserNote, setDispenserNote] = useState('')
    const [completing, setCompleting] = useState(false)
    const [lowStockAcknowledged, setLowStockAcknowledged] = useState(false)
    const [prescriptionData, setPrescriptionData] = useState<PrescriptionPrintData | null>(null)
    const [prescriptionStyle, setPrescriptionStyle] = useState<'table' | 'text' | 'style3'>('table')

    useEffect(() => {
        if (!prescriptionData) return
        const handler = () => setPrescriptionData(null)
        window.addEventListener('afterprint', handler)
        return () => window.removeEventListener('afterprint', handler)
    }, [prescriptionData])

    // ─── 載入配藥佇列 ───────────────────────────────────────────────
    const loadQueue = useCallback(async () => {
        if (!clinicId) return
        setLoadingQueue(true)
        try {
            const items = await fetchDispenseQueue(clinicId)
            setQueue(items)
        } catch (err) {
            console.error('載入配藥佇列失敗:', err)
            setQueue([])
        } finally {
            setLoadingQueue(false)
        }
    }, [clinicId])

    useEffect(() => { loadQueue() }, [loadQueue])

    // 當預約資料變動時重新載入佇列
    useEffect(() => {
        if (allAppointments.length > 0) loadQueue()
    }, [allAppointments, loadQueue])

    // ─── 載入配藥工作區 ─────────────────────────────────────────────
    useEffect(() => {
        if (!selectedId) {
            setWorkspace(null)
            setDispenserNote('')
            setLowStockAcknowledged(false)
            return
        }
        const item = queue.find(q => q.appointmentId === selectedId)
        if (!item) return

        setLoadingWorkspace(true)
        fetchDispenseWorkspace(item.appointmentId, item.patientId, clinicId)
            .then(ws => {
                if (!ws) {
                    setWorkspace(null)
                    return
                }
                setWorkspace({ ...ws, herbs: ws.herbs.filter(h => h.name?.trim()) })
                setDispenserNote(ws.dispenserNotes || '')
                setLowStockAcknowledged(false)
            })
            .catch(err => {
                console.error('載入配藥工作區失敗:', err)
                setWorkspace(null)
            })
            .finally(() => setLoadingWorkspace(false))
    }, [selectedId, queue, clinicId])

    // ─── 勾選/取消勾選配藥項目 ─────────────────────────────────────
    const toggleHerb = (herbId: string) => {
        if (!workspace) return
        setWorkspace({
            ...workspace,
            herbs: workspace.herbs.map(h => h.id === herbId ? { ...h, picked: !h.picked } : h),
        })
    }

    const pickedCount = workspace?.herbs.filter(h => h.picked).length ?? 0
    const totalCount = workspace?.herbs.length ?? 0
    const progressPct = totalCount > 0 ? (pickedCount / totalCount) * 100 : 0
    const hasLowStock = workspace?.herbs.some(h => h.lowStock) ?? false
    const allPicked = totalCount > 0 && pickedCount === totalCount

    // ─── 一鍵勾選全部 ───────────────────────────────────────
    const toggleAllHerbs = () => {
        if (!workspace) return
        const targetPicked = !allPicked
        setWorkspace({
            ...workspace,
            herbs: workspace.herbs.map(h => ({ ...h, picked: targetPicked })),
        })
    }

    // ─── 完成配藥 ─────────────────────────────────────────────────
    const handleComplete = async () => {
        if (!selectedId || !allPicked) return
        if (hasLowStock && !lowStockAcknowledged) return

        setCompleting(true)
        try {
            await completeDispense(
                selectedId,
                clinicId,
                session?.user?.id,
                (workspace?.herbs || []).map(h => ({ name: h.name, quantity: h.totalGrams })),
            )
            await loadQueue()
            setSelectedId(null)
        } catch (err) {
            console.error('完成配藥失敗:', err)
            alert('完成配藥時發生錯誤，請稍後再試。')
        } finally {
            setCompleting(false)
        }
    }

    // ─── 列印處方 ─────────────────────────────────────────────────
    const handlePrintPrescription = () => {
        if (!workspace) return
        const w = workspace
        setPrescriptionData({
            clinicName: clinic?.name || '',
            clinicAddress: clinic?.address || '',
            clinicPhone: clinic?.phone || '',
            clinicLogoUrl: clinic?.logoUrl || undefined,
            prescriptionNo: selectedId?.slice(0, 8) || '',
            date: new Date().toLocaleDateString('zh-HK'),
            doctorName: w.doctorName,
            doctorRegNo: w.doctorRegNo || '',
            patientName: w.patient.name,
            patientGender: w.patient.gender === 'male' ? '男' : w.patient.gender === 'female' ? '女' : '其他',
            diagnosis: w.diagnosis || '',
            formulas: (w.formulas || []).map(pf => ({
                formulaName: pf.formulaName,
                totalDays: pf.totalDays,
                dosesPerDay: pf.dosesPerDay,
                herbs: pf.herbs.map(h => ({
                    name: h.name,
                    herbType: h.herbType,
                    singleDose: h.singleDose,
                    totalDose: h.totalDose,
                    instruction: h.instruction,
                })),
            })),
            doctorNotes: w.doctorNotes || '',
        })
    }

    // ─── 列印藥袋標籤 ───────────────────────────────────────────────
    const handlePrintLabel = () => {
        if (!workspace) return
        const printWin = window.open('', '_blank', 'width=400,height=600')
        if (!printWin) return
        const w = workspace
        printWin.document.write(`
            <html><head><title>藥袋標籤</title>
            <style>
                body { font-family: 'Noto Sans TC', sans-serif; padding: 20px; font-size: 12px; }
                .label-box { border: 2px solid #333; padding: 16px; border-radius: 8px; max-width: 350px; }
                h2 { text-align: center; margin: 0 0 8px; font-size: 16px; }
                .row { display: flex; justify-content: space-between; margin: 4px 0; }
                .herbs { margin-top: 8px; border-top: 1px dashed #999; padding-top: 8px; }
                .herb-item { margin: 2px 0; }
                .instruction { color: #c00; font-weight: bold; }
            </style></head><body>
            <div class="label-box">
                <h2>${clinic?.name || '中醫診所'}</h2>
                <div class="row"><span>病患：</span><span>${w.patient.name}</span></div>
                <div class="row"><span>處方：</span><span>${w.formulaName}（${w.totalDays}天，每日${w.dosesPerDay}劑）</span></div>
                <div class="row"><span>類型：</span><span>${w.herbs[0]?.herbType || '飲片'}</span></div>
                <div class="herbs">
                    ${w.herbs.map(h => `<div class="herb-item">${h.name} ${h.singleDose} ${h.instruction ? `<span class="instruction">(${h.instruction})</span>` : ''}</div>`).join('')}
                </div>
                ${w.doctorNotes ? `<div class="herbs"><b>醫囑：</b>${w.doctorNotes}</div>` : ''}
            </div>
            </body></html>
        `)
        printWin.document.close()
        printWin.print()
    }

    // ─── 列印煎藥說明 ───────────────────────────────────────────────
    const handlePrintBrewing = () => {
        if (!workspace) return
        const w = workspace
        const printWin = window.open('', '_blank', 'width=400,height=600')
        if (!printWin) return
        printWin.document.write(`
            <html><head><title>煎藥說明</title>
            <style>
                body { font-family: 'Noto Sans TC', sans-serif; padding: 20px; font-size: 12px; }
                .box { border: 2px solid #333; padding: 16px; border-radius: 8px; max-width: 350px; }
                h2 { text-align: center; margin: 0 0 12px; font-size: 16px; }
                ol { margin: 0; padding-left: 20px; }
                li { margin: 6px 0; line-height: 1.6; }
                .note { margin-top: 12px; color: #c00; font-weight: bold; }
            </style></head><body>
            <div class="box">
                <h2>煎藥說明</h2>
                <ol>
                    <li>先以清水浸泡藥材 30 分鐘。</li>
                    <li>頭煎：加水至蓋過藥材，武火煮沸後轉文火煎 20 分鐘，濾出藥液。</li>
                    <li>二煎：再加適量清水，武火煮沸後轉文火煎 15 分鐘，濾出藥液。</li>
                    <li>將頭煎、二煎藥液混合，分兩次溫服（早晚饭後各一次）。</li>
                    <li>註有「先煎」之藥材須先單獨煎煮 15 分鐘，再加入其餘藥材。</li>
                    <li>註有「後下」之藥材須在出鍋前 5 分鐘加入。</li>
                    <li>註有「包煎」之藥材請以紗布袋包裹後煎煮。</li>
                </ol>
                <div class="note">處方：${w.formulaName}（${w.totalDays}天份）</div>
                <div class="note">病患：${w.patient.name}</div>
            </div>
            </body></html>
        `)
        printWin.document.close()
        printWin.print()
    }

    // ─── 計算年齡 ─────────────────────────────────────────────────
    const calcAge = (dob: string) => {
        if (!dob) return '-'
        const d = new Date(dob)
        const diff = Date.now() - d.getTime()
        return Math.floor(diff / (365.25 * 24 * 3600 * 1000)) + '歲'
    }

    const maskId = (id: string) => {
        if (!id) return '-'
        if (id.length <= 4) return id
        return id.slice(0, 1) + '****' + id.slice(-3)
    }

    const filteredQueue = queue.filter(q =>
        searchQuery ? q.patientName.includes(searchQuery) : true
    )

    return (
        <div className="flex h-[calc(100vh-3.5rem)] gap-4 animate-fade-in pb-2 relative">
            {/* ─── 左側：配藥佇列 ─────────────────────────────────────── */}
            <div className="w-[30%] flex flex-col gap-4 overflow-hidden">
                <div className="bg-theme-surface border border-theme-border rounded-xl p-4 flex-1 flex flex-col shadow-sm">
                    <h3 className="text-theme-primary font-bold flex items-center gap-2 mb-4 border-b border-theme-border pb-3">
                        <Pill size={16} /> 配藥佇列
                    </h3>
                    <div className="relative mb-3">
                        <Search size={14} className="absolute left-3 top-2.5 text-theme-text-muted" />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={e => setSearchQuery(e.target.value)}
                            className="w-full pl-9 pr-3 py-2 text-sm bg-theme-bg border border-theme-border rounded-sm focus:border-theme-primary outline-none text-theme-text font-medium"
                            placeholder="搜尋病患姓名..."
                        />
                    </div>
                    <div className="flex-1 overflow-y-auto space-y-2 custom-scrollbar pr-1">
                        {loadingQueue ? (
                            <div className="text-center py-10 flex flex-col items-center opacity-50">
                                <Loader2 className="animate-spin mb-2" />載入中...
                            </div>
                        ) : filteredQueue.length === 0 ? (
                            <div className="text-center py-10 text-theme-text-muted text-sm font-bold">
                                目前無待配藥項目
                            </div>
                        ) : (
                            filteredQueue.map(item => {
                                const isSelected = selectedId === item.appointmentId
                                return (
                                    <div
                                        key={item.appointmentId}
                                        onClick={() => setSelectedId(item.appointmentId)}
                                        className={`p-3 rounded-sm border-2 cursor-pointer transition-all ${isSelected ? 'bg-theme-primary/10 border-theme-primary shadow-sm' : 'bg-theme-bg border-transparent hover:border-theme-border'}`}
                                    >
                                        <div className="flex justify-between items-start mb-1.5">
                                            <span className={`text-sm font-bold ${isSelected ? 'text-theme-text' : 'text-theme-text-muted'}`}>
                                                {item.patientName}
                                            </span>
                                            <div className="flex gap-1">
                                                {item.paymentStatus === 'paid' ? (
                                                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-sm bg-emerald-100 text-emerald-700 border border-emerald-300">已完成收費</span>
                                                ) : item.dispenseStatus === 'ready' ? (
                                                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-sm bg-stone-200 text-stone-600 border border-stone-300">已完成配藥</span>
                                                ) : (
                                                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-sm bg-theme-primary/20 text-theme-primary border border-theme-primary/30">待配藥</span>
                                                )}
                                                {item.urgent && (
                                                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-sm bg-red-100 text-red-700 border border-red-300">急件</span>
                                                )}
                                                {item.needsBrewing && (
                                                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-sm bg-amber-100 text-amber-700 border border-amber-300 flex items-center gap-0.5">
                                                        <Flame size={8} /> 需代煎
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-2 text-[10px] text-theme-text-muted">
                                            <Clock size={10} />
                                            {new Date(item.scheduledAt).toLocaleTimeString('zh-HK', { hour: '2-digit', minute: '2-digit' })}
                                            <span className="ml-auto text-[9px] font-bold px-1.5 py-0.5 rounded-sm bg-theme-primary/20 text-theme-primary border border-theme-primary/30">
                                                {item.type}
                                            </span>
                                        </div>
                                    </div>
                                )
                            })
                        )}
                    </div>
                </div>
            </div>

            {/* ─── 右側：配藥工作區 ───────────────────────────────────── */}
            <div className="flex-1 overflow-hidden">
                {!selectedId ? (
                    <div className="h-full bg-theme-surface border border-theme-border rounded-xl shadow-sm flex flex-col items-center justify-center p-10 text-center">
                        <Pill size={48} className="text-theme-text-muted opacity-20 mb-4" />
                        <h2 className="text-xl font-bold text-theme-text">請選擇佇列中的病患</h2>
                        <p className="text-sm text-theme-text-muted mt-2">點選左側病患開始配藥流程</p>
                    </div>
                ) : loadingWorkspace ? (
                    <div className="h-full bg-theme-surface border border-theme-border rounded-xl shadow-sm flex flex-col items-center justify-center p-10 text-center">
                        <Loader2 size={48} className="text-theme-primary animate-spin" />
                    </div>
                ) : !workspace ? (
                    <div className="h-full bg-theme-surface border border-theme-border rounded-xl shadow-sm flex flex-col items-center justify-center p-10 text-center">
                        <AlertTriangle size={48} className="text-amber-500 mb-4" />
                        <h2 className="text-lg font-bold text-theme-text">無法載入配藥資料</h2>
                    </div>
                ) : (
                    <div className="h-full bg-theme-surface border border-theme-border rounded-xl shadow-sm flex flex-col overflow-hidden animate-fade-in">
                        {/* ─── 病患資訊橫幅 ──────────────────────────────── */}
                        <div className="px-6 py-4 border-b border-theme-border bg-theme-bg/30 shrink-0">
                            <div className="flex items-start justify-between mb-3">
                                <div className="flex items-center gap-4">
                                    <div className="w-12 h-12 rounded-full bg-theme-primary/15 text-theme-primary flex items-center justify-center font-black text-lg shrink-0">
                                        {workspace.patient.name[0] || '?'}
                                    </div>
                                    <div>
                                        <h2 className="text-lg font-black text-theme-text">{workspace.patient.name}</h2>
                                        <div className="flex items-center gap-3 text-xs text-theme-text-muted font-bold mt-0.5">
                                            <span className="flex items-center gap-1"><User size={11} /> {maskId(workspace.patient.hkid || workspace.patient.idCardNumber || workspace.patient.id || '')}</span>
                                            <span>{calcAge(workspace.patient.dob)}</span>
                                            <span>{workspace.patient.gender === 'male' ? '男' : workspace.patient.gender === 'female' ? '女' : '其他'}</span>
                                            <span className="flex items-center gap-1"><Phone size={11} /> {workspace.patient.phone || '-'}</span>
                                        </div>
                                    </div>
                                </div>
                                <div className="text-right">
                                    <div className="text-[10px] font-bold text-theme-text-muted uppercase tracking-widest">處方進度</div>
                                    <div className="text-2xl font-black text-theme-primary font-mono">{pickedCount}/{totalCount}</div>
                                </div>
                            </div>

                            {/* 過敏與特殊狀況警示 */}
                            {(workspace.patient.allergies.length > 0 || workspace.patient.g6pd || workspace.patient.pregnant) && (
                                <div className="bg-red-50 border-2 border-red-300 rounded-lg p-3 flex items-start gap-3 animate-fade-in">
                                    <AlertTriangle size={20} className="text-red-600 shrink-0 mt-0.5" />
                                    <div className="flex-1">
                                        <div className="text-xs font-black text-red-800 mb-1">⚠ 過敏與特殊狀況警示</div>
                                        <div className="flex flex-wrap gap-2">
                                            {workspace.patient.allergies.map((a, i) => (
                                                <span key={i} className="text-[10px] font-bold px-2 py-1 bg-white border border-red-300 rounded text-red-700">{a}</span>
                                            ))}
                                            {workspace.patient.g6pd && (
                                                <span className="text-[10px] font-bold px-2 py-1 bg-red-600 text-white rounded">G6PD缺乏症（蠶豆症）— 禁用金銀花/黃連</span>
                                            )}
                                            {workspace.patient.pregnant && (
                                                <span className="text-[10px] font-bold px-2 py-1 bg-red-600 text-white rounded">孕婦 — 慎用藥物</span>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* 進度條 */}
                            <div className="mt-3">
                                <div className="flex items-center justify-between mb-1">
                                    <span className="text-[10px] font-bold text-theme-text-muted">配藥進度</span>
                                    <span className="text-[10px] font-bold text-theme-primary">{Math.round(progressPct)}%</span>
                                </div>
                                <div className="w-full h-2 bg-theme-bg rounded-full overflow-hidden">
                                    <div className="h-full bg-theme-primary transition-all duration-300 rounded-full" style={{ width: `${progressPct}%` }} />
                                </div>
                            </div>
                        </div>

                        {/* ─── 醫師與診斷資訊 ─────────────────────────────── */}
                        <div className="px-6 py-3 border-b border-theme-border bg-theme-surface shrink-0 flex items-center gap-6 text-xs">
                            <div className="flex items-center gap-2">
                                <span className="text-theme-text-muted font-bold">應診醫師：</span>
                                <span className="font-black text-theme-text">{workspace.doctorName}</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <span className="text-theme-text-muted font-bold">診斷：</span>
                                <span className="font-bold text-theme-text">{workspace.diagnosis || '未記錄'}</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <span className="text-theme-text-muted font-bold">處方：</span>
                                <span className="font-bold text-theme-text">{workspace.formulaName}（{workspace.totalDays}天，每日{workspace.dosesPerDay}劑）</span>
                            </div>
                        </div>

                        {/* ─── 處方配藥表 ─────────────────────────────────── */}
                        <div className="flex-1 overflow-y-auto custom-scrollbar p-6 bg-theme-bg/20 space-y-4">
                            <div className="bg-theme-surface border border-theme-border rounded-lg overflow-hidden shadow-sm">
                                <table className="w-full text-left text-sm">
                                    <thead className="bg-theme-bg/80 border-b border-theme-border text-theme-text-muted text-[10px] uppercase font-black tracking-widest">
                                        <tr>
                                            <th className="px-4 py-3 w-10 text-center">
                                                <button
                                                    onClick={toggleAllHerbs}
                                                    className={`w-6 h-6 rounded-md border-2 flex items-center justify-center transition-all mx-auto ${allPicked ? 'bg-emerald-500 border-emerald-500 text-white' : 'border-theme-border text-transparent hover:border-theme-primary'}`}
                                                    title={allPicked ? '取消全選' : '全選配好'}
                                                >
                                                    <CheckCircle2 size={14} />
                                                </button>
                                            </th>
                                            <th className="px-4 py-3">藥材名稱</th>
                                            <th className="px-4 py-3 w-24">類型</th>
                                            <th className="px-4 py-3 w-32 text-right">每日劑量</th>
                                            <th className="px-4 py-3 w-32 text-right">總劑量</th>
                                            <th className="px-4 py-3 w-24">特殊指示</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-theme-border">
                                        {workspace.herbs.map(herb => (
                                            <HerbRow key={herb.id} herb={herb} onToggle={() => toggleHerb(herb.id)} />
                                        ))}
                                    </tbody>
                                </table>
                            </div>

                            {/* 低庫存警示 */}
                            {hasLowStock && (
                                <div className={`border-2 rounded-lg p-3 flex items-center gap-3 transition-all ${lowStockAcknowledged ? 'bg-amber-50 border-amber-300' : 'bg-red-50 border-red-400 animate-pulse'}`}>
                                    <AlertTriangle size={20} className={lowStockAcknowledged ? 'text-amber-600' : 'text-red-600'} />
                                    <div className="flex-1 text-xs font-bold">
                                        {lowStockAcknowledged
                                            ? '已確認低庫存狀態，可繼續完成配藥。'
                                            : '部分藥材庫存不足！請確認後再完成配藥。'}
                                    </div>
                                    {!lowStockAcknowledged && (
                                        <button
                                            onClick={() => setLowStockAcknowledged(true)}
                                            className="px-3 py-1.5 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-sm transition-colors"
                                        >
                                            確認並繼續
                                        </button>
                                    )}
                                </div>
                            )}

                            {/* 備註區 */}
                            <div className="grid grid-cols-2 gap-4">
                                <div className="bg-theme-surface border border-theme-border rounded-lg p-4">
                                    <div className="flex items-center gap-2 mb-2">
                                        <FileText size={14} className="text-theme-primary" />
                                        <span className="text-xs font-bold text-theme-text">醫師給配藥員備註</span>
                                    </div>
                                    <p className="text-xs text-theme-text-muted leading-relaxed min-h-[60px]">
                                        {workspace.doctorNotes || '無特別備註'}
                                    </p>
                                </div>
                                <div className="bg-theme-surface border border-theme-border rounded-lg p-4">
                                    <div className="flex items-center gap-2 mb-2">
                                        <FileText size={14} className="text-theme-text-muted" />
                                        <span className="text-xs font-bold text-theme-text">配藥員回覆醫師</span>
                                    </div>
                                    <textarea
                                        value={dispenserNote}
                                        onChange={e => setDispenserNote(e.target.value)}
                                        className="w-full text-xs text-theme-text bg-theme-bg border border-theme-border rounded p-2 resize-none focus:border-theme-primary outline-none min-h-[60px]"
                                        placeholder="輸入回覆給醫師的備註..."
                                    />
                                </div>
                            </div>
                        </div>

                        {/* ─── 底部操作列 ─────────────────────────────────── */}
                        <div className="px-6 py-4 border-t border-theme-border bg-theme-surface shrink-0 flex items-center gap-3">
                            <button
                                onClick={handlePrintLabel}
                                className="flex items-center gap-2 px-4 py-2.5 text-sm font-bold bg-theme-bg border border-theme-border text-theme-text rounded-sm hover:bg-theme-surface-alt transition-all"
                            >
                                <Printer size={16} /> 列印藥袋標籤
                            </button>
                            <button
                                onClick={handlePrintPrescription}
                                className="flex items-center gap-2 px-4 py-2.5 text-sm font-bold bg-theme-bg border border-theme-border text-theme-text rounded-sm hover:bg-theme-surface-alt transition-all"
                            >
                                <ClipboardList size={16} /> 列印處方
                            </button>
                            {workspace.needsBrewing && (
                                <button
                                    onClick={handlePrintBrewing}
                                    className="flex items-center gap-2 px-4 py-2.5 text-sm font-bold bg-theme-bg border border-theme-border text-theme-text rounded-sm hover:bg-theme-surface-alt transition-all"
                                >
                                    <FlaskConical size={16} /> 列印煎藥說明
                                </button>
                            )}
                            <div className="flex-1" />
                            {!allPicked && (
                                <span className="text-xs font-bold text-theme-text-muted flex items-center gap-1.5">
                                    <CheckCircle2 size={14} /> 尚需勾選全部藥材才能完成
                                </span>
                            )}
                            <button
                                onClick={handleComplete}
                                disabled={!allPicked || completing || (hasLowStock && !lowStockAcknowledged)}
                                className="flex items-center gap-2 px-6 py-2.5 text-sm font-bold text-white bg-theme-primary hover:bg-theme-primary/90 rounded-sm shadow-sm transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                                {completing ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                                完成配藥並傳送至結帳
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {/* ─── 處方箋列印 Modal ─────────────────────────────── */}
            {prescriptionData && (
                <div className="fixed inset-0 z-[100] bg-black/80 print:bg-transparent print:static backdrop-blur-md print:backdrop-blur-none flex flex-col items-center justify-center p-4 animate-fade-in">
                    <div className="w-full max-w-[210mm] flex justify-between items-center mb-4 print:hidden">
                        <select
                            value={prescriptionStyle}
                            onChange={(e) => setPrescriptionStyle(e.target.value as 'table' | 'text' | 'style3')}
                            className="px-3 py-1.5 rounded-sm bg-white/10 text-white text-xs font-bold border border-white/20 hover:bg-white/20 transition-all outline-none"
                        >
                            <option value="table" className="text-black">風格 1 - 表格</option>
                            <option value="text" className="text-black">風格 2 - 文字</option>
                            <option value="style3" className="text-black">風格 3 - 條列</option>
                        </select>
                        <button onClick={() => setPrescriptionData(null)} className="text-white hover:text-stone-300"><X /></button>
                    </div>
                    <div className="bg-white text-black w-full max-w-[210mm] shadow-2xl print-prescription-document print:shadow-none overflow-y-auto max-h-[70vh] print:max-h-none">
                        <PrescriptionPrintDocument data={prescriptionData} styleType={prescriptionStyle} />
                    </div>
                    <button
                        type="button"
                        onClick={() => window.print()}
                        className="w-full max-w-[210mm] mt-6 py-4 bg-white text-black font-bold text-lg rounded-sm flex justify-center items-center gap-2 hover:bg-stone-100 transition-all print:hidden"
                    >
                        <Printer size={20} /> 立即列印處方箋
                    </button>
                </div>
            )}
        </div>
    )
}

// ─── 單味藥行 ────────────────────────────────────────────────────────────────
function HerbRow({ herb, onToggle }: { herb: DispenseHerb; onToggle: () => void }) {
    return (
        <tr
            onClick={onToggle}
            className={`cursor-pointer transition-all ${herb.picked ? 'bg-emerald-50' : ''} ${herb.lowStock ? 'bg-amber-50' : ''} hover:bg-theme-bg/50`}
        >
            <td className="px-4 py-3 text-center">
                <div className={`w-6 h-6 rounded-md border-2 flex items-center justify-center transition-all mx-auto ${herb.picked ? 'bg-emerald-500 border-emerald-500 text-white' : 'border-theme-border text-transparent'}`}>
                    <CheckCircle2 size={14} />
                </div>
            </td>
            <td className="px-4 py-3">
                <span className={`font-bold ${herb.picked ? 'text-emerald-700 line-through' : 'text-theme-text'}`}>{herb.name}</span>
                {herb.lowStock && (
                    <span className="ml-2 text-[9px] font-bold px-1.5 py-0.5 rounded-sm bg-red-100 text-red-700 border border-red-300">庫存不足</span>
                )}
            </td>
            <td className="px-4 py-3">
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-sm bg-theme-bg border border-theme-border text-theme-text-muted">
                    {herb.herbType}
                </span>
            </td>
            <td className="px-4 py-3 text-right font-mono text-xs text-theme-text">{herb.singleDose}</td>
            <td className="px-4 py-3 text-right font-mono text-xs font-bold text-theme-text">{herb.totalDose}</td>
            <td className="px-4 py-3">
                {herb.instruction ? (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-sm bg-amber-100 text-amber-700 border border-amber-300">
                        {herb.instruction}
                    </span>
                ) : (
                    <span className="text-theme-text-muted text-xs">—</span>
                )}
            </td>
        </tr>
    )
}
