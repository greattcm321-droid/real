import fs from 'fs'
const NL = String.fromCharCode(10)
const read = p => fs.readFileSync(p, 'utf8')
const write = (p, s) => { fs.writeFileSync(p, s); console.log('saved', p) }
function mustReplace(s, re, rep, label) { if (!re.test(s)) throw new Error('missing ' + label); console.log('patched', label); return s.replace(re, rep) }

const util = [
  '// Safe date-input helpers: never call toISOString() on an invalid/empty date.',
  'function isRealDate(y: number, m: number, d: number) {',
  '  const dt = new Date(Date.UTC(y, m - 1, d))',
  '  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d',
  '}',
  'function pad(n: number) { return String(n).padStart(2, \'0\') }',
  'export function validateDobInput(value?: string | null) {',
  '  const v = (value ?? \'\').trim()',
  '  if (!v) return { ok: true, value: null }',
  '  const m = v.match(/^(\\d{4})-(\\d{2})-(\\d{2})/)',
  '  if (!m) return { ok: false, message: \'出生日期格式無效，請重新選擇有效日期。\' }',
  '  const y = Number(m[1]); const mo = Number(m[2]); const d = Number(m[3])',
  '  if (!isRealDate(y, mo, d)) return { ok: false, message: \'出生日期無效，請重新選擇有效日期。\' }',
  '  const out = y + \'-\' + pad(mo) + \'-\' + pad(d)',
  '  const now = new Date()',
  '  const today = now.getFullYear() + \'-\' + pad(now.getMonth() + 1) + \'-\' + pad(now.getDate())',
  '  if (out > today) return { ok: false, message: \'出生日期不能是未來日期，請重新選擇。\' }',
  '  return { ok: true, value: out }',
  '}',
  'export function normalizeDateInput(value?: string | null) {',
  '  const v = (value ?? \'\').trim()',
  '  if (!v) return \'\'',
  '  const checked = validateDobInput(v)',
  '  if (checked.ok) return checked.value ?? \'\'',
  '  const dt = new Date(v)',
  '  if (Number.isNaN(dt.getTime())) return \'\'',
  '  return dt.getFullYear() + \'-\' + pad(dt.getMonth() + 1) + \'-\' + pad(dt.getDate())',
  '}',
  '',
].join(NL)
write('src/utils/dateInput.ts', util)

// PatientFormModal
{
  const p = 'src/pages/nurse/components/PatientFormModal.tsx'; let s = read(p)
  if (!s.includes('dateInput')) {
    s = mustReplace(s, /^(import [^\n]*\n)/, "$1import { normalizeDateInput, validateDobInput } from '../../../utils/dateInput';\n", 'form import')
    s = mustReplace(s, /dob: initialData\?\.dob[^,\n]*,/, 'dob: normalizeDateInput(initialData?.dob),', 'form initial dob')
    s = mustReplace(s, /(const handleSubmit[^\n]*\n\s*e\.preventDefault\(\);?\n)/, '$1    const dobCheck = validateDobInput(form.dob);\n    if (!dobCheck.ok) { setError(dobCheck.message); return; }\n', 'form validate')
    s = mustReplace(s, /dob: new Date\(form\.dob\)\.toISOString\(\),/, 'dob: dobCheck.value,', 'form payload dob')
    s = s.replace(/<label([^>]*)>出生日期 \*<\/label>/, '<label$1>出生日期</label>')
    s = s.replace(/(<input[^>]*type="date"[^>]*?) required/, '$1')
    s = s.replace(/setError\(err instanceof Error \? err\.message : '儲存失敗，請稍後再試。'\);/, "setError(err instanceof Error && err.message.includes('Invalid time value') ? '出生日期格式無效，請重新選擇有效日期。' : err instanceof Error ? err.message : '儲存失敗，請稍後再試。');")
    write(p, s)
  } else console.log('form already')
}

// patientService: normalize dob at the DB boundary (empty/invalid -> null, valid -> YYYY-MM-DD)
{
  const p = 'src/services/patientService.ts'; let s = read(p)
  if (!s.includes('dateInput')) {
    s = mustReplace(s, /^(import [^\n]*\n)/, "$1import { validateDobInput } from '../utils/dateInput';\n", 'service import')
    s = mustReplace(s, /dob: data\.dob \|\| '',/, "dob: (validateDobInput(data.dob).ok ? validateDobInput(data.dob).value : null) as unknown as string,", 'service toRow dob')
    write(p, s)
  } else console.log('service already')
}

// QuickBookingModal: same dob handling when creating a patient
{
  const p = 'src/pages/reception/components/QuickBookingModal.tsx'; let s = read(p)
  if (!s.includes('dateInput')) {
    s = mustReplace(s, /^(import [^\n]*\n)/, "$1import { validateDobInput } from '../../../utils/dateInput';\n", 'quick import')
    const before = s
    s = s.replace(/dob: new Date\(dob\)\.toISOString\(\),/, 'dob: validateDobInput(dob).ok ? validateDobInput(dob).value : null,')
    if (s === before) throw new Error('missing quick dob')
    console.log('patched quick dob')
    write(p, s)
  } else console.log('quick already')
}
console.log('DONE')
