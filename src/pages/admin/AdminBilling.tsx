import { useEffect, useMemo, useState } from 'react'
import { Search, ChevronDown, ChevronUp, Receipt, TrendingUp, Clock } from 'lucide-react'
import { supabase } from '../../config/supabase'
import { useAuth } from '../..//hooks/useAuth'
import Badge from '../../components/ui/Badge'
import type { PaymentDetails } from '../../types'

interface BillingRow {
    id: string
    scheduledAt: string
    patientName?: string
    doctorName?: string
    paymentStatus?: 'pending' | 'paid'
    paymentDetails?: PaymentDetails | null
}

type PaymentFilter = 'all' | 'paid' | 'pending'
type PeriodFilter = 'month' | 'all'

const PAYMENT_METHOD_LABELS: Record<string, string> = {
    cash: '現金',
    octopus: '八達通',
    credit: '信用卡',
    voucher: '醫療券',
    mixed: '混合',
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


export default function AdminBilling() {
    const { activeClinicId } = useAuth()
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [bills, setBills] = useState<BillingRow[]>([])

    const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>('all')
    const [periodFilter, setPeriodFilter] = useState<PeriodFilter>('all')
    const [search, setSearch] = useState('')
    const [expandedId, setExpandedId] = useState<string | null>(null)

    useEffect(() => {
        if (!activeClinicId) return
        let active = true

        const load = async () => {
            setLoading(true)
            setError(null)
            try {
                // 醫師姓名另查，用 doctor_id 對應 users.name
                const { data, error: err } = await supabase
                    .from('appointments')
                    .select('id, scheduled_at, patient_name, doctor_id, payment_status, payment_details')
                    .eq('clinic_id', activeClinicId)
                    .in('payment_status', ['paid', 'pending'])
                    .order('scheduled_at', { ascending: false })

                if (active) {
                    if (err) throw new Error(err.message)

                    const rows = (data ?? []) as any[]
                    const doctorIds = [...new Set(rows.map((r) => r.doctor_id).filter(Boolean))] as string[]
                    const nameMap: Record<string, string> = {}
                    if (doctorIds.length > 0) {
                        const { data: users, error: usersErr } = await supabase
                            .from('users')
                            .select('id, name')
                            .in('id', doctorIds)
                        if (usersErr) throw new Error(usersErr.message)
                        for (const u of (users ?? []) as any[]) nameMap[u.id] = u.name
                    }

                    setBills(
                        rows.map((row) => ({
                            id: row.id,
                            scheduledAt: row.scheduled_at,
                            patientName: row.patient_name,
                            doctorName: nameMap[row.doctor_id] || '—',
                            paymentStatus: row.payment_status,
                            paymentDetails: parsePaymentDetails(row.payment_details),
                        })),
                    )
                }
            } catch (e: any) {
                if (active) setError(e?.message ?? '載入帳單資料時發生錯誤')
            } finally {
                if (active) setLoading(false)
            }
        }

        load()
        return () => { active = false }
    }, [activeClinicId])

    const filtered = useMemo(() => {
        const now = new Date()
        const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)

        return bills.filter((b) => {
            if (paymentFilter === 'paid' && b.paymentStatus !== 'paid') return false
            if (paymentFilter === 'pending' && b.paymentStatus !== 'pending') return false
            if (periodFilter === 'month' && new Date(b.scheduledAt) < monthStart) return false
            if (search.trim() && !(b.patientName ?? '').toLowerCase().includes(search.trim().toLowerCase())) return false
            return true
        })
    }, [bills, paymentFilter, periodFilter, search])

    const now = new Date()
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
    const monthPaid = bills
        .filter((b) => b.paymentStatus === 'paid' && new Date(b.scheduledAt) >= monthStart)
        .reduce((sum, b) => sum + (b.paymentDetails?.totalAmount ?? 0), 0)
    const monthPending = bills
        .filter((b) => b.paymentStatus === 'pending' && new Date(b.scheduledAt) >= monthStart)
        .reduce((sum, b) => sum + (b.paymentDetails?.totalAmount ?? 0), 0)

    const summaryCards = [
        { label: '本月已收款', value: `HK$${monthPaid.toLocaleString()}`, icon: TrendingUp, color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
        { label: '本月待收款', value: `HK$${monthPending.toLocaleString()}`, icon: Clock, color: 'text-amber-500', bg: 'bg-amber-500/10' },
        { label: '帳單數', value: `${filtered.length}`, sub: paymentFilter === 'all' && periodFilter === 'all' && !search.trim() ? '全部' : '篩選後', icon: Receipt, color: 'text-stone-500', bg: 'bg-stone-100' },
    ]

    const filterBtn = (isActive: boolean) =>
        `px-3 py-1.5 text-xs font-bold rounded-sm border transition-colors ${
            isActive
                ? 'bg-theme-primary text-white border-theme-primary'
                : 'bg-theme-surface text-theme-text-muted border-theme-border hover:text-theme-text'
        }`

    return (
        <div className="p-6 bg-theme-bg min-h-screen space-y-5">
            <div>
                <h1 className="text-2xl font-bold text-theme-text">帳單管理</h1>
                <p className="text-theme-text-muted text-sm mt-0.5">查看診所收費記錄（收款操作請使用護士介面）</p>
            </div>

            {error && (
                <div className="card p-4 rounded-sm border-red-500/40 bg-red-500/10">
                    <p className="text-sm text-red-400">載入帳單失敗：{error}</p>
                </div>
            )}

            {loading ? (
                <div className="card p-8 rounded-sm flex items-center justify-center">
                    <p className="text-theme-text-muted text-sm">載入中…</p>
                </div>
            ) : (
                <>
                    {/* Summary cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        {summaryCards.map(({ label, value, icon: Icon, color, bg, sub }) => (
                            <div key={label} className="card p-4 flex items-start gap-4 rounded-sm">
                                <div className={`${bg} p-2.5 rounded-sm shrink-0`}>
                                    <Icon size={20} className={color} />
                                </div>
                                <div>
                                    <p className="text-theme-text-muted text-xs font-medium">{label}</p>
                                    <p className="text-theme-text text-xl font-bold mt-0.5">{value}</p>
                                    {sub && <p className="text-stone-500 text-xs mt-0.5">{sub}</p>}
                                </div>
                            </div>
                        ))}
                    </div>

                    {/* Filters */}
                    <div className="card p-4 rounded-sm flex flex-wrap items-center gap-3">
                        <div className="flex items-center gap-1.5">
                            <button className={filterBtn(paymentFilter === 'all')} onClick={() => setPaymentFilter('all')}>全部</button>
                            <button className={filterBtn(paymentFilter === 'paid')} onClick={() => setPaymentFilter('paid')}>已收款</button>
                            <button className={filterBtn(paymentFilter === 'pending')} onClick={() => setPaymentFilter('pending')}>待收款</button>
                        </div>
                        <span className="text-theme-border">|</span>
                        <div className="flex items-center gap-1.5">
                            <button className={filterBtn(periodFilter === 'month')} onClick={() => setPeriodFilter('month')}>本月</button>
                            <button className={filterBtn(periodFilter === 'all')} onClick={() => setPeriodFilter('all')}>全部時期</button>
                        </div>
                        <div className="relative ml-auto">
                            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-theme-text-muted" />
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="搜尋病人姓名…"
                                className="w-56 pl-8 pr-3 py-2 text-sm bg-theme-bg border border-theme-border rounded-sm text-theme-text outline-none focus:border-theme-primary"
                            />
                        </div>
                    </div>

                    {/* Bill list */}
                    <div className="card rounded-sm overflow-hidden">
                        <div className="grid grid-cols-[110px_1fr_120px_140px_90px_90px_40px] gap-2 px-4 py-2.5 bg-theme-bg/60 border-b border-theme-border text-xs font-bold text-theme-text-muted">
                            <span>日期時間</span>
                            <span>病人</span>
                            <span>醫師</span>
                            <span className="text-right">應收總額</span>
                            <span>付款狀態</span>
                            <span>付款方式</span>
                            <span></span>
                        </div>
                        {filtered.length === 0 ? (
                            <div className="p-8 text-center text-theme-text-muted text-sm">沒有符合條件的帳單</div>
                        ) : (
                            filtered.map((bill) => {
                                const total = bill.paymentDetails?.totalAmount ?? 0
                                const method = bill.paymentDetails?.method
                                const isExpanded = expandedId === bill.id
                                return (
                                    <div key={bill.id} className="border-b border-theme-border/60 last:border-0">
                                        <button
                                            onClick={() => setExpandedId(isExpanded ? null : bill.id)}
                                            className="w-full grid grid-cols-[110px_1fr_120px_140px_90px_90px_40px] gap-2 px-4 py-3 items-center text-left hover:bg-theme-bg/40 transition-colors"
                                        >
                                            <span className="text-xs text-theme-text-muted font-mono">
                                                {new Date(bill.scheduledAt).toLocaleString('zh-HK', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })}
                                            </span>
                                            <span className="text-sm font-bold text-theme-text truncate">{bill.patientName || '未命名病人'}</span>
                                            <span className="text-xs text-theme-text-muted truncate">{bill.doctorName}</span>
                                            <span className="text-sm font-bold text-theme-text text-right font-mono">HK${total.toLocaleString()}</span>
                                            <span>
                                                <Badge variant={bill.paymentStatus === 'paid' ? 'success' : 'warning'}>
                                                    {bill.paymentStatus === 'paid' ? '已收款' : '待收款'}
                                                </Badge>
                                            </span>
                                            <span className="text-xs text-theme-text-muted">{method ? PAYMENT_METHOD_LABELS[method] ?? method : '—'}</span>
                                            <span className="text-theme-text-muted flex justify-center">
                                                {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                                            </span>
                                        </button>
                                        {isExpanded && (
                                            <div className="px-4 pb-4 pt-1 bg-theme-bg/30">
                                                <h4 className="text-xs font-bold text-theme-text-muted uppercase tracking-wider mb-2">收費明細</h4>
                                                {bill.paymentDetails?.items && bill.paymentDetails.items.length > 0 ? (
                                                    <table className="w-full text-sm">
                                                        <thead>
                                                            <tr className="text-xs text-theme-text-muted border-b border-theme-border">
                                                                <th className="text-left py-1.5 font-bold">項目</th>
                                                                <th className="text-right py-1.5 font-bold">單價</th>
                                                                <th className="text-right py-1.5 font-bold">數量</th>
                                                                <th className="text-right py-1.5 font-bold">小計</th>
                                                            </tr>
                                                        </thead>
                                                        <tbody>
                                                            {bill.paymentDetails.items.map((item, idx) => (
                                                                <tr key={idx} className="border-b border-theme-border/40 last:border-0">
                                                                    <td className="py-1.5 text-theme-text">
                                                                        {item.name}
                                                                        {item.unit && <span className="text-theme-text-muted text-xs ml-1.5">（{item.unit}）</span>}
                                                                    </td>
                                                                    <td className="py-1.5 text-right text-theme-text-muted font-mono">${item.price}</td>
                                                                    <td className="py-1.5 text-right text-theme-text-muted font-mono">x{item.qty}</td>
                                                                    <td className="py-1.5 text-right text-theme-text font-mono font-bold">${item.subtotal ?? item.price * item.qty}</td>
                                                                </tr>
                                                            ))}
                                                        </tbody>
                                                    </table>
                                                ) : (
                                                    <p className="text-sm text-theme-text-muted">此帳單沒有收費明細記錄</p>
                                                )}
                                                {bill.paymentDetails?.paidAt && (
                                                    <p className="text-xs text-theme-text-muted mt-2">收款時間：{new Date(bill.paymentDetails.paidAt).toLocaleString('zh-HK')}</p>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                )
                            })
                        )}
                    </div>
                </>
            )}
        </div>
    )
}
