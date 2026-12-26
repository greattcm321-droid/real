import PatientFilterBar, { DEFAULT_PATIENT_FILTERS, filterAndSortPatients } from '../../components/patients/PatientFilterBar';
import { useEffect, useMemo, useState } from 'react'
import { Search, Loader2, Users, X, History, ShieldAlert } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { patientService } from '../../services/patientService'
import { consultationService } from '../../services/consultationService'
import type { Consultation, Patient } from '../../types'

function buildHistorySummary(notes: any): string {
    if (!notes) return '無病歷紀錄'
    const parts = [notes.chiefComplaint, notes.present_illness, notes.diagnosis, notes.treatmentPrinciple || notes.treatmentPlan]
    const valid = parts.filter((p) => p && typeof p === 'string' && p.trim())
    return valid.length > 0 ? valid.join('。') : '無病歷紀錄'
}

export default function DoctorPatients() {
    const { activeClinicId } = useAuth()
    const clinicId = activeClinicId

    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [patients, setPatients] = useState<Patient[]>([])
    const [lastVisits, setLastVisits] = useState<Record<string, string>>({})

    const [search, setSearch] = useState('')
  const [filters, setFilters] = useState(DEFAULT_PATIENT_FILTERS);
    const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null)
    const [history, setHistory] = useState<Consultation[] | null>(null)
    const [historyLoading, setHistoryLoading] = useState(false)
    const [historyError, setHistoryError] = useState<string | null>(null)

    useEffect(() => {
        if (!clinicId) return
        let active = true

        const load = async () => {
            setLoading(true)
            setError(null)
            try {
                const [patientList, completedAppts] = await Promise.all([
                    patientService.getByClinic(clinicId),
                    // 已完成預約用於計算每位病人最近就診日期
                    (async () => {
                        const { supabase } = await import('../../config/supabase')
                        const { data, error: err } = await supabase
                            .from('appointments')
                            .select('patient_id, scheduled_at')
                            .eq('clinic_id', clinicId)
                            .eq('status', 'completed')
                            .order('scheduled_at', { ascending: false })
                        if (err) throw new Error(err.message)
                        return (data ?? []) as { patient_id: string; scheduled_at: string }[]
                    })(),
                ])

                if (!active) return

                const visitMap: Record<string, string> = {}
                for (const appt of completedAppts) {
                    if (!visitMap[appt.patient_id]) visitMap[appt.patient_id] = appt.scheduled_at
                }
                setLastVisits(visitMap)
                setPatients(patientList)
            } catch (e: any) {
                if (active) setError(e?.message ?? '載入病人資料時發生錯誤')
            } finally {
                if (active) setLoading(false)
            }
        }

        load()
        return () => { active = false }
    }, [clinicId])

    const searched = useMemo(() => {
        const q = search.trim().toLowerCase()
        if (!q) return patients
        return patients.filter(
            (p) => p.name?.toLowerCase().includes(q) || p.phone?.includes(search.trim()),
        )
    }, [patients, search])
  const filtered = useMemo(() => filterAndSortPatients(searched, lastVisits, filters), [searched, lastVisits, filters]);

    const openDetail = async (patient: Patient) => {
        setSelectedPatient(patient)
        setHistory(null)
        setHistoryError(null)
        if (!patient.id || !clinicId) return
        setHistoryLoading(true)
        try {
            const hist = await consultationService.getPatientHistory(clinicId, patient.id)
            setHistory(hist)
        } catch (e: any) {
            setHistoryError(e?.message ?? '載入就診記錄失敗')
        } finally {
            setHistoryLoading(false)
        }
    }

    const closeDetail = () => {
        setSelectedPatient(null)
        setHistory(null)
        setHistoryError(null)
    }

    return (
        <div className="space-y-6 animate-fade-in">
            <div>
                <h1 className="text-2xl font-bold text-theme-primary">病人列表</h1>
                <p className="text-theme-text-muted text-sm mt-1">查看病患基本資料與就診記錄（唯讀）</p>
            </div>

            {error && (
                <div className="card p-4 rounded-sm border-red-500/40 bg-red-500/10">
                    <p className="text-sm text-red-400">載入病人資料失敗：{error}</p>
                </div>
            )}

            {/* Search */}
            <div className="bg-theme-surface p-4 rounded-sm border border-theme-border flex flex-wrap gap-3 shadow-sm">
                <div className="relative flex-1 min-w-[300px]">
                    <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-theme-text-muted" />
                    <input
                        type="text"
                        placeholder="搜尋姓名或電話..."
                        className="input-field pl-10"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />
                </div>
      <div className="mb-4"><PatientFilterBar filters={filters} onChange={setFilters} total={patients.length} shown={filtered.length} /></div>
            </div>

            {/* Patient Table */}
            <div className="bg-theme-surface rounded-sm border border-theme-border overflow-hidden shadow-sm min-h-[400px]">
                {loading ? (
                    <div className="flex flex-col items-center justify-center py-32 text-theme-text-muted gap-3">
                        <Loader2 className="animate-spin" size={32} />
                        <span>載入中…</span>
                    </div>
                ) : filtered.length === 0 ? (
                    <div className="text-center py-32 text-theme-text-muted">
                        <Users className="mx-auto mb-4 opacity-20" size={64} />
                        <p>{search ? '沒有符合搜尋條件的病人' : '尚無病人資料'}</p>
                    </div>
                ) : (
                    <table className="w-full text-left">
                        <thead>
                            <tr className="bg-theme-bg/50 border-b border-theme-border">
                                <th className="px-6 py-4 text-sm font-bold text-theme-text">病人姓名</th>
                                <th className="px-6 py-4 text-sm font-bold text-theme-text">電話</th>
                                <th className="px-6 py-4 text-sm font-bold text-theme-text">最近就診日期</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-theme-border/50">
                            {filtered.map((p) => (
                                <tr
                                    key={p.id}
                                    onClick={() => openDetail(p)}
                                    className="hover:bg-theme-primary/5 transition-colors cursor-pointer"
                                >
                                    <td className="px-6 py-4">
                                        <div className="flex items-center gap-3">
                                            <div className="w-9 h-9 rounded-sm bg-theme-primary/10 flex items-center justify-center text-theme-primary font-bold shrink-0">
                                                {p.name?.[0] ?? '?'}
                                            </div>
                                            <span className="font-bold text-theme-text">{p.name}</span>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 text-theme-text text-sm">{p.phone || '—'}</td>
                                    <td className="px-6 py-4 text-theme-text-muted text-sm">
                                        {lastVisits[p.id!]
                                            ? new Date(lastVisits[p.id!]).toLocaleDateString('zh-HK', { year: 'numeric', month: '2-digit', day: '2-digit' })
                                            : '未有就診記錄'}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>

            {/* Patient detail modal (read-only) */}
            {selectedPatient && (
                <div className="fixed inset-0 z-[130] bg-black/60 backdrop-blur-sm flex items-center justify-center p-6 animate-fade-in" onClick={closeDetail}>
                    <div
                        className="bg-theme-surface w-full max-w-4xl h-[85vh] rounded-2xl shadow-2xl flex flex-col overflow-hidden border border-theme-border"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="px-6 py-4 border-b border-theme-border flex items-center justify-between bg-theme-bg/50">
                            <h2 className="text-lg font-bold text-theme-text flex items-center gap-2">
                                <Users size={20} className="text-theme-primary" /> 病人資料：{selectedPatient.name}
                            </h2>
                            <button onClick={closeDetail} className="p-1.5 hover:bg-theme-border rounded-lg text-theme-text-muted transition-colors">
                                <X size={20} />
                            </button>
                        </div>

                        <div className="flex-1 overflow-y-auto p-6 custom-scrollbar space-y-6">
                            {/* Basic info */}
                            <div className="rounded-xl border border-theme-border bg-theme-bg shadow-sm p-4">
                                <h3 className="text-sm font-bold text-theme-primary mb-3">基本資料</h3>
                                <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
                                    <div>
                                        <p className="text-xs font-bold text-theme-text-muted">姓名</p>
                                        <p className="text-theme-text font-bold mt-0.5">{selectedPatient.name}</p>
                                    </div>
                                    <div>
                                        <p className="text-xs font-bold text-theme-text-muted">性別</p>
                                        <p className="text-theme-text mt-0.5">
                                            {selectedPatient.gender === 'male' ? '男' : selectedPatient.gender === 'female' ? '女' : '其他'}
                                        </p>
                                    </div>
                                    <div>
                                        <p className="text-xs font-bold text-theme-text-muted">出生日期</p>
                                        <p className="text-theme-text mt-0.5">{selectedPatient.dob || '—'}</p>
                                    </div>
                                    <div>
                                        <p className="text-xs font-bold text-theme-text-muted">電話</p>
                                        <p className="text-theme-text mt-0.5">{selectedPatient.phone || '—'}</p>
                                    </div>
                                    <div>
                                        <p className="text-xs font-bold text-theme-text-muted">電郵</p>
                                        <p className="text-theme-text mt-0.5">{selectedPatient.email || '—'}</p>
                                    </div>
                                    <div>
                                        <p className="text-xs font-bold text-theme-text-muted">身份證</p>
                                        <p className="text-theme-text mt-0.5 font-mono">{selectedPatient.hkid || selectedPatient.idCardNumber || '—'}</p>
                                    </div>
                                    <div className="col-span-2 md:col-span-3">
                                        <p className="text-xs font-bold text-theme-text-muted flex items-center gap-1">
                                            <ShieldAlert size={12} className="text-red-500" /> 過敏史
                                        </p>
                                        <p className="text-theme-text mt-0.5">
                                            {selectedPatient.allergies && selectedPatient.allergies.length > 0
                                                ? selectedPatient.allergies.join('、')
                                                : '無'}
                                        </p>
                                    </div>
                                    <div className="col-span-2 md:col-span-3">
                                        <p className="text-xs font-bold text-theme-text-muted">既往病史</p>
                                        <p className="text-theme-text mt-0.5 whitespace-pre-wrap">
                                            {selectedPatient.medicalHistory || selectedPatient.medical_history || '無'}
                                        </p>
                                    </div>
                                </div>
                            </div>

                            {/* Visit history */}
                            <div className="rounded-xl border border-theme-border bg-theme-bg shadow-sm p-4">
                                <h3 className="text-sm font-bold text-theme-primary flex items-center gap-1.5 mb-3">
                                    <History size={14} /> 就診記錄
                                </h3>
                                {historyLoading ? (
                                    <div className="flex items-center justify-center py-8 text-theme-text-muted gap-2">
                                        <Loader2 className="animate-spin" size={20} /> 載入中…
                                    </div>
                                ) : historyError ? (
                                    <p className="text-sm text-red-400">載入就診記錄失敗：{historyError}</p>
                                ) : history && history.length > 0 ? (
                                    <div className="space-y-3">
                                        {history.map((hist, idx) => (
                                            <div key={hist.id || idx} className="rounded-lg border border-theme-border bg-theme-surface p-3">
                                                <div className="flex items-center justify-between mb-1.5">
                                                    <span className="font-bold text-theme-text text-xs">
                                                        {hist.createdAt
                                                            ? new Date(hist.createdAt).toLocaleDateString('zh-HK', { year: 'numeric', month: '2-digit', day: '2-digit' })
                                                            : '未指定日期'}
                                                    </span>
                                                    {hist.status && (
                                                        <span className="text-[10px] font-bold text-theme-text-muted border border-theme-border rounded px-1.5 py-0.5">
                                                            {hist.status === 'completed' ? '已完成' : '草稿'}
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="text-sm text-theme-text-muted leading-relaxed">{buildHistorySummary(hist.clinicalNotes)}</p>
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <p className="text-sm text-theme-text-muted py-4 text-center">暫無就診記錄</p>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}
