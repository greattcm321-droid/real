// Safe date-input helpers: never call toISOString() on an invalid/empty date.
function isRealDate(y: number, m: number, d: number) {
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
}
function pad(n: number) { return String(n).padStart(2, '0') }
export function validateDobInput(value?: string | null): { ok: true; value: string | null } | { ok: false; message: string } {
  const v = (value ?? '').trim()
  if (!v) return { ok: true, value: null }
  const m = v.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!m) return { ok: false, message: '出生日期格式無效，請重新選擇有效日期。' }
  const y = Number(m[1]); const mo = Number(m[2]); const d = Number(m[3])
  if (!isRealDate(y, mo, d)) return { ok: false, message: '出生日期無效，請重新選擇有效日期。' }
  const out = y + '-' + pad(mo) + '-' + pad(d)
  const now = new Date()
  const today = now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate())
  if (out > today) return { ok: false, message: '出生日期不能是未來日期，請重新選擇。' }
  return { ok: true, value: out }
}
export function normalizeDateInput(value?: string | null) {
  const v = (value ?? '').trim()
  if (!v) return ''
  const checked = validateDobInput(v)
  if (checked.ok) return checked.value ?? ''
  const dt = new Date(v)
  if (Number.isNaN(dt.getTime())) return ''
  return dt.getFullYear() + '-' + pad(dt.getMonth() + 1) + '-' + pad(dt.getDate())
}
export function dobValueOrNull(value?: string | null): string | null { const c = validateDobInput(value); return c.ok ? c.value : null }
