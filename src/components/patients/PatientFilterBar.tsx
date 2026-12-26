import type { Patient } from '../../types'

export interface PatientFilters {
  gender: string
  ageGroup: string
  lastVisitRange: string
  phone: string
  sort: string
}

export const DEFAULT_PATIENT_FILTERS: PatientFilters = {
  gender: 'all',
  ageGroup: 'all',
  lastVisitRange: 'all',
  phone: 'all',
  sort: 'lastVisitDesc',
}

function ageOf(dob?: string): number | null {
  if (!dob) return null
  const d = new Date(dob)
  if (Number.isNaN(d.getTime())) return null
  const now = new Date()
  let age = now.getFullYear() - d.getFullYear()
  const m = now.getMonth() - d.getMonth()
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age--
  return age
}

export function filterAndSortPatients(patients: Patient[], lastVisits: Record<string, string>, f: PatientFilters): Patient[] {
  const now = Date.now()
  const day = 24 * 60 * 60 * 1000
  const result = patients.filter((p) => {
    if (f.gender !== 'all' && p.gender !== f.gender) return false
    if (f.ageGroup !== 'all') {
      const age = ageOf(p.dob)
      if (age === null) return false
      if (f.ageGroup === 'under18' && age >= 18) return false
      if (f.ageGroup === '18-39' && (age < 18 || age > 39)) return false
      if (f.ageGroup === '40-59' && (age < 40 || age > 59)) return false
      if (f.ageGroup === '60plus' && age < 60) return false
    }
    const last = (p.id ? lastVisits[p.id] : undefined)
    if (f.lastVisitRange === '30' || f.lastVisitRange === '90') {
      if (!last) return false
      const days = f.lastVisitRange === '30' ? 30 : 90
      if (now - new Date(last).getTime() > days * day) return false
    }
    if (f.lastVisitRange === 'never' && last) return false
    const hasPhone = !!(p.phone && p.phone.trim())
    if (f.phone === 'has' && !hasPhone) return false
    if (f.phone === 'none' && hasPhone) return false
    return true
  })
  const lastTime = (p: Patient) => {
    const v = (p.id ? lastVisits[p.id] : undefined)
    const t = v ? new Date(v).getTime() : NaN
    return Number.isNaN(t) ? null : t
  }
  result.sort((a, b) => {
    if (f.sort === 'nameAsc') return (a.name || '').localeCompare(b.name || '', 'zh-Hant')
    if (f.sort === 'createdDesc') return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    if (f.sort === 'createdAsc') return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    const ta = lastTime(a)
    const tb = lastTime(b)
    if (ta === null && tb === null) return (a.name || '').localeCompare(b.name || '', 'zh-Hant')
    if (ta === null) return 1
    if (tb === null) return -1
    return f.sort === 'lastVisitAsc' ? ta - tb : tb - ta
  })
  return result
}

const selectClass = 'rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)] outline-none focus:ring-2 focus:ring-[var(--accent)]/30'

export default function PatientFilterBar({ filters, onChange, total, shown }: { filters: PatientFilters; onChange: (f: PatientFilters) => void; total: number; shown: number }) {
  const set = (patch: Partial<PatientFilters>) => onChange({ ...filters, ...patch })
  const isDefault = JSON.stringify(filters) === JSON.stringify(DEFAULT_PATIENT_FILTERS)
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select aria-label="性別篩選" className={selectClass} value={filters.gender} onChange={(e) => set({ gender: e.target.value })}>
        <option value="all">性別：全部</option><option value="male">男</option><option value="female">女</option><option value="other">其他</option>
      </select>
      <select aria-label="年齡層篩選" className={selectClass} value={filters.ageGroup} onChange={(e) => set({ ageGroup: e.target.value })}>
        <option value="all">年齡：全部</option><option value="under18">18歲以下</option><option value="18-39">18-39歲</option><option value="40-59">40-59歲</option><option value="60plus">60歲或以上</option>
      </select>
      <select aria-label="最近診症篩選" className={selectClass} value={filters.lastVisitRange} onChange={(e) => set({ lastVisitRange: e.target.value })}>
        <option value="all">最近診症：全部</option><option value="30">近30日診症</option><option value="90">近90日診症</option><option value="never">從未診症</option>
      </select>
      <select aria-label="電話篩選" className={selectClass} value={filters.phone} onChange={(e) => set({ phone: e.target.value })}>
        <option value="all">電話：全部</option><option value="has">有電話</option><option value="none">無電話</option>
      </select>
      <select aria-label="排序" className={selectClass} value={filters.sort} onChange={(e) => set({ sort: e.target.value })}>
        <option value="lastVisitDesc">排序：最近診症（新至舊）</option><option value="lastVisitAsc">排序：最近診症（舊至新）</option><option value="nameAsc">排序：姓名</option><option value="createdDesc">排序：建立日期（新至舊）</option><option value="createdAsc">排序：建立日期（舊至新）</option>
      </select>
      {!isDefault && <button type="button" onClick={() => onChange(DEFAULT_PATIENT_FILTERS)} className="rounded-lg border border-[var(--border)] px-3 py-2 text-sm text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]">清除篩選</button>}
      <span className="text-sm text-[var(--text-muted)]">顯示 {shown} / {total} 位</span>
    </div>
  )
}
