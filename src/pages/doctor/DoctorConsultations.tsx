import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, Loader2, ClipboardList, ChevronRight } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { supabase } from '../../config/supabase'
import Badge from '../../components/ui/Badge'

interface ConsultationListRow {
    id: string
    appointmentId: string
    patientId: string
    patientName: string
    doctorId: string
    doctorName: string
    diagnosis: string
    status: 'completed' | 'draft'
    createdAt: string
}

export default function DoctorConsultations() {
    const { activeClinicId } = useAuth()
    const clinicId = activeClinicId
    const navigate = useNavigate()

    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [rows, setRows] = useState<ConsultationListRow[]>([])
    const [search, setSearch] = useState('')

    useEffect(() => {
        if (!clinicId) return
        let active = true

        const load = async () => {
            setLoading(true)
            setError(null)
            try {
                // 查詢已完成及草稿病歷， joined appointments 取病人姓名
                const { data, error: err } = await supabase
                    .from('consultations')
                    .select(`
                        id, appointment_id, patient_id, doctor_id, clinical_notes, status, created_at,
                        appointments ( patient_name )
                    `)
                    .eq('clinic_id', clinicId)
                    .order('created_at', { ascending: false })
                    .limit(200)

                if (active) {
                    if (err) throw new Error(err.message)

                    const list = ((data ?? []) as any[]).map((row) => {
                        const appt = Array.isArray(row.appointments) ? row.appointments[0] : row.appointments
                        const notes = row.clinical_notes ?? {}
                        return {
                            id: row.id,
                            appointmentId: row.appointment_id,
                            patientId: row.patient_id,
                            patientName: appt?.patient_name || '未知病人',
                            doctorId: row.doctor_id,
                            doctorName: '',
                            diagnosis: notes.diagnosis || notes.treatmentPrinciple || notes.treatmentPlan || '',
                            status: row.status,
                            createdAt: row.created_at,
                        }
                    })

                    // 醫師姓名
                    const doctorIds = [...new Set(list.map((r) => r.doctorId).filter(Boolean))] as string[]
                    const nameMap: Record<string, string> = {}
                    if (doctorIds.length > 0) {
                        const { data: users, error: usersErr } = await supabase
                            .from('users')
                            .select('id, name')
                            .in('id', doctorIds)
                        if (usersErr) throw new Error(usersErr.message)
                        for (const u of (users ?? []) as any[]) nameMap[u.id] = u.name
                    }

                    setRows(list.map((r) => ({ ...r, doctorName: nameMap[r.doctorId] || '醫師' })))
                }
            } catch (e: any) {
                if (active) setError(e?.message ?? '載入問診記錄時發生錯誤')
            } finally {
                if (active) setLoading(false)
            }
        }

        load()
        return () => { active = false }
    }, [clinicId])

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase()
        if (!q) return rows
        return rows.filter(
            (r) => r.patientName?.toLowerCase().includes(q) || r.diagnosis?.toLowerCase().includes(q),
        )
    }, [rows, search])

    const formatDate = (iso: string) =>
        iso
            ? new Date(iso).toLocaleString('zh-HK', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
            : '未指定日期'

    return (
        <div className="space-y-6">
            <div>
                <h1 className="text-2xl font-bold text-theme-primary">問診記錄</h1>
                <p className="text-theme-text-muted text-sm mt-1">歷史問診列表，點入可查看或修訂病歷</p>
            </div>

            {error && (
                <div className="card p-4 rounded-sm border-red-500/40 bg-red-500/10">
                    <p className="text-sm text-red-400">載入問診記錄失敗：{error}</p>
                </div>
            )}

            {/* Search */}
            <div className="bg-theme-surface p-4 rounded-sm border border-theme-border flex flex-wrap gap-3 shadow-sm">
                <div className="relative flex-1 min-w-[300px]">
                    <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-theme-text-muted" />
                    <input
                        type="text"
                        placeholder="搜尋病人姓名或診斷..."
                        className="input-field pl-10"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />
                </div>
            </div>

            {/* Consultation list */}
            <div className="bg-theme-surface rounded-sm border border-theme-border overflow-hidden shadow-sm min-h-[400px]">
                {loading ? (
                    <div className="flex flex-col items-center justify-center py-32 text-theme-text-muted gap-3">
                        <Loader2 className="animate-spin" size={32} />
                        <span>載入中…</span>
                    </div>
                ) : filtered.length === 0 ? (
                    <div className="text-center py-32 text-theme-text-muted">
                        <ClipboardList className="mx-auto mb-4 opacity-20" size={64} />
                        <p>{search ? '沒有符合搜尋條件的記錄' : '尚無問診記錄'}</p>
                    </div>
                ) : (
                    <table className="w-full text-left">
                        <thead>
                            <tr className="bg-theme-bg/50 border-b border-theme-border">
                                <th className="px-6 py-4 text-sm font-bold text-theme-text">日期時間</th>
                                <th className="px-6 py-4 text-sm font-bold text-theme-text">病人</th>
                                <th className="px-6 py-4 text-sm font-bold text-theme-text">醫師</th>
                                <th className="px-6 py-4 text-sm font-bold text-theme-text">診斷摘要</th>
                                <th className="px-6 py-4 text-sm font-bold text-theme-text">狀態</th>
                                <th className="px-6 py-4"></th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-theme-border/50">
                            {filtered.map((r) => (
                                <tr
                                    key={r.id}
                                    onClick={() => navigate(`/doctor/consultation/${r.appointmentId}`)}
                                    className="hover:bg-theme-primary/5 transition-colors cursor-pointer"
                                >
                                    <td className="px-6 py-4 text-theme-text-muted text-sm font-mono">{formatDate(r.createdAt)}</td>
                                    <td className="px-6 py-4 font-bold text-theme-text">{r.patientName}</td>
                                    <td className="px-6 py-4 text-theme-text-muted text-sm">{r.doctorName}</td>
                                    <td className="px-6 py-4 text-theme-text-muted text-sm max-w-[300px] truncate">
                                        {r.diagnosis || '—'}
                                    </td>
                                    <td className="px-6 py-4">
                                        <Badge variant={r.status === 'completed' ? 'success' : 'warning'}>
                                            {r.status === 'completed' ? '已完成' : '草稿'}
                                        </Badge>
                                    </td>
                                    <td className="px-6 py-4 text-theme-text-muted">
                                        <ChevronRight size={16} />
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>
        </div>
    )
}
