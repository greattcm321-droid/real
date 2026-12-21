import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Calendar, Users, Receipt, TrendingUp, AlertTriangle } from 'lucide-react'
import { supabase } from '../../config/supabase'
import { useAuth } from '../../hooks/useAuth'
import Badge from '../../components/ui/Badge'
import type { PaymentDetails, Appointment } from '../../types'

interface DashboardStats {
    monthAppointments: number
    totalPatients: number
    monthRevenue: number
    pendingBills: number
}

interface TodayAppointment {
    id: string
    scheduledAt: string
    patientName?: string
    status: Appointment['status']
    dispenseStatus?: 'pending' | 'ready'
    paymentStatus?: 'pending' | 'paid'
}

const STATUS_LABELS: Record<Appointment['status'], string> = {
    pending: '待確認',
    confirmed: '已確認',
    arrived: '已報到',
    'in-progress': '診症中',
    completed: '已完成',
    cancelled: '已取消',
}

const STATUS_VARIANTS: Record<Appointment['status'], 'success' | 'warning' | 'info' | 'danger' | 'neutral'> = {
    pending: 'warning',
    confirmed: 'info',
    arrived: 'info',
    'in-progress': 'warning',
    completed: 'success',
    cancelled: 'danger',
}

/** payment_details 可能是 JSON 字串，需安全 parse */
function parsePaymentDetails(raw: any): PaymentDetails | null {
    if (!raw) return null
    if (typeof raw === 'string') {
        try {
            return JSON.parse(raw) as PaymentDetails
        } catch {
            return null
        }
    }
    return raw as PaymentDetails
}

function pad(n: number): string {
    return n < 10 ? `0${n}` : `${n}`
}

export default function AdminDashboard() {
    const { activeClinicId } = useAuth()
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [dashboardStats, setDashboardStats] = useState<DashboardStats | null>(null)
    const [todayAppointments, setTodayAppointments] = useState<TodayAppointment[]>([])

    useEffect(() => {
        if (!activeClinicId) return
        let active = true

        const load = async () => {
            setLoading(true)
            setError(null)

            const now = new Date()
            const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
            const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1)
            const dateStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`

            try {
                const [monthApptRes, patientsRes, paidRes, pendingRes, todayRes] = await Promise.all([
                    // 本月預約數（不含已取消）
                    supabase
                        .from('appointments')
                        .select('id', { count: 'exact', head: true })
                        .eq('clinic_id', activeClinicId)
                        .neq('status', 'cancelled')
                        .gte('scheduled_at', monthStart.toISOString())
                        .lt('scheduled_at', monthEnd.toISOString()),
                    // 在冊病人總數
                    supabase
                        .from('patients')
                        .select('id', { count: 'exact', head: true })
                        .eq('clinic_id', activeClinicId),
                    // 本月已收費帳單（合計收入）
                    supabase
                        .from('appointments')
                        .select('payment_details')
                        .eq('clinic_id', activeClinicId)
                        .eq('payment_status', 'paid')
                        .gte('scheduled_at', monthStart.toISOString())
                        .lt('scheduled_at', monthEnd.toISOString()),
                    // 待入賬帳單數
                    supabase
                        .from('appointments')
                        .select('id', { count: 'exact', head: true })
                        .eq('clinic_id', activeClinicId)
                        .eq('payment_status', 'pending'),
                    // 今日預約
                    supabase
                        .from('appointments')
                        .select('id, scheduled_at, patient_name, status, dispense_status, payment_status')
                        .eq('clinic_id', activeClinicId)
                        .eq('date_str', dateStr)
                        .order('scheduled_at', { ascending: true }),
                ])

                if (!active) return

                for (const res of [monthApptRes, patientsRes, paidRes, pendingRes, todayRes]) {
                    if (res.error) throw new Error(res.error.message)
                }

                const revenue = (paidRes.data ?? []).reduce((sum: number, row: any) => {
                    const details = parsePaymentDetails(row.payment_details)
                    return sum + (details?.totalAmount ?? 0)
                }, 0)

                setDashboardStats({
                    monthAppointments: monthApptRes.count ?? 0,
                    totalPatients: patientsRes.count ?? 0,
                    monthRevenue: revenue,
                    pendingBills: pendingRes.count ?? 0,
                })

                setTodayAppointments(
                    ((todayRes.data ?? []) as any[]).map((row) => ({
                        id: row.id,
                        scheduledAt: row.scheduled_at,
                        patientName: row.patient_name,
                        status: row.status,
                        dispenseStatus: row.dispense_status,
                        paymentStatus: row.payment_status,
                    })),
                )
            } catch (err: any) {
                if (active) setError(err?.message ?? '載入資料時發生錯誤')
            } finally {
                if (active) setLoading(false)
            }
        }

        load()
        return () => { active = false }
    }, [activeClinicId])

    const dateStr = new Date().toLocaleDateString('zh-HK', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' })

    const todayPending = todayAppointments.filter((a) => a.status !== 'cancelled')
    const pendingDispense = todayPending.filter((a) => a.dispenseStatus === 'pending').length
    const pendingPayment = todayPending.filter((a) => a.paymentStatus === 'pending').length

    const statCards = [
        { label: '本月預約', value: `${dashboardStats?.monthAppointments ?? 0}`, sub: '不含已取消', icon: Calendar, color: 'text-theme-primary', bg: 'bg-theme-primary/10' },
        { label: '在冊病人', value: `${dashboardStats?.totalPatients ?? 0}`, sub: '全部病人', icon: Users, color: 'text-stone-500', bg: 'bg-stone-100' },
        { label: '本月收入', value: `HK${(dashboardStats?.monthRevenue ?? 0).toLocaleString()}`, sub: '已收費款項', icon: TrendingUp, color: 'text-stone-500', bg: 'bg-stone-100' },
        { label: '待入賬帳單', value: `${dashboardStats?.pendingBills ?? 0}`, sub: '待收款', icon: Receipt, color: 'text-stone-500', bg: 'bg-stone-100' },
    ]

    return (
        <div className="space-y-6 animate-fade-in">
            <div>
                <h2 className="text-xl font-bold text-theme-text">控制台總覽</h2>
                <p className="text-theme-text-muted text-sm mt-0.5">{dateStr}</p>
            </div>

            {error && (
                <div className="card p-4 rounded-sm border-red-500/40 bg-red-500/10">
                    <p className="text-sm text-red-400">載入控制台資料失敗：{error}</p>
                </div>
            )}

            {loading ? (
                <div className="card p-8 rounded-sm flex items-center justify-center">
                    <p className="text-theme-text-muted text-sm">載入中…</p>
                </div>
            ) : (
                <>
                    {/* Stat cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                        {statCards.map(({ label, value, sub, icon: Icon, color, bg }) => (
                            <div key={label} className="card p-4 flex items-start gap-4 rounded-sm">
                                <div className={`${bg} p-2.5 rounded-sm shrink-0`}>
                                    <Icon size={20} className={color} />
                                </div>
                                <div>
                                    <p className="text-theme-text-muted text-xs font-medium">{label}</p>
                                    <p className="text-theme-text text-xl font-bold mt-0.5">{value}</p>
                                    <p className="text-stone-500 text-xs mt-0.5">{sub}</p>
                                </div>
                            </div>
                        ))}
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                        {/* Today's appointments */}
                        <div className="card p-4 lg:col-span-2 rounded-sm">
                            <h3 className="text-theme-text font-semibold text-sm mb-4">今日預約</h3>
                            {todayAppointments.length === 0 ? (
                                <p className="text-theme-text-muted text-sm">今日暫無預約</p>
                            ) : (
                                <div className="space-y-3">
                                    {todayAppointments.map(({ id, scheduledAt, patientName, status }) => (
                                        <div key={id} className="flex items-start gap-3">
                                            <span className="text-stone-500 text-xs font-mono mt-0.5 w-10 shrink-0">
                                                {new Date(scheduledAt).toLocaleTimeString('zh-HK', { hour: '2-digit', minute: '2-digit', hour12: false })}
                                            </span>
                                            <p className="text-theme-text text-sm flex-1">{patientName || '未命名病人'}</p>
                                            <Badge variant={STATUS_VARIANTS[status]}>{STATUS_LABELS[status]}</Badge>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* Today's pending tasks */}
                        <div className="card p-4 rounded-sm">
                            <div className="flex items-center gap-2 mb-4">
                                <AlertTriangle size={16} className="text-theme-primary" />
                                <h3 className="text-theme-text font-semibold text-sm">今日待處理</h3>
                            </div>
                            <div className="space-y-3">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <p className="text-theme-text text-sm font-medium">待配藥</p>
                                        <p className="text-stone-500 text-xs">{pendingDispense > 0 ? '今日尚未配藥' : '今日待配藥 0'}</p>
                                    </div>
                                    <Badge variant={pendingDispense > 0 ? 'warning' : 'neutral'}>{pendingDispense}</Badge>
                                </div>
                                <div className="flex items-center justify-between">
                                    <div>
                                        <p className="text-theme-text text-sm font-medium">待收款</p>
                                        <p className="text-stone-500 text-xs">{pendingPayment > 0 ? '今日尚未收款' : '今日待收款 0'}</p>
                                    </div>
                                    <Badge variant={pendingPayment > 0 ? 'warning' : 'neutral'}>{pendingPayment}</Badge>
                                </div>
                            </div>
                            <Link
                                to="/admin/inventory"
                                className="mt-4 block w-full text-center text-xs text-theme-primary hover:text-white border border-theme-primary/50 hover:bg-theme-primary rounded-sm py-2 transition-colors"
                            >
                                查看全部庫存 →
                            </Link>
                        </div>
                    </div>
                </>
            )}
        </div>
    )
}
