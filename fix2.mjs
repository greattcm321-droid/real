import fs from 'fs'
const NL = String.fromCharCode(10)
function patch(path, fn) {
  const lines = fs.readFileSync(path, 'utf8').split(NL)
  const out = fn(lines)
  fs.writeFileSync(path, out.join(NL))
  console.log('saved', path)
}
function replaceLine(lines, test, make, label) {
  const i = lines.findIndex(test)
  if (i < 0) throw new Error('missing ' + label)
  console.log(label, i + 1, lines[i].trim().slice(0, 120))
  lines[i] = make(lines[i])
  return lines
}
function addImport(lines, imp, label) {
  if (lines.join(NL).includes('dateInput')) { console.log(label, 'already'); return lines }
  const i = lines.findIndex(l => l.startsWith('import '))
  if (i < 0) throw new Error('no import ' + label)
  lines.splice(i, 0, imp)
  console.log(label, 'import added')
  return lines
}

patch('src/pages/nurse/components/PatientFormModal.tsx', lines => {
  lines = addImport(lines, "import { normalizeDateInput, validateDobInput } from '../../../utils/dateInput';", 'form')
  lines = replaceLine(lines, l => l.includes('dob:') && l.includes('initialData') && l.includes('toISOString'), () => '      dob: normalizeDateInput(initialData.dob),', 'form initial dob')
  const h = lines.findIndex(l => l.includes('const handleSubmit'))
  if (h < 0) throw new Error('handleSubmit')
  let p = -1
  for (let j = h; j < h + 6; j++) if (lines[j].includes('preventDefault')) { p = j; break }
  if (p < 0) throw new Error('preventDefault')
  if (!lines.join(NL).includes('dobCheck')) lines.splice(p + 1, 0, '    const dobCheck = validateDobInput(form.dob);', '    if (!dobCheck.ok) { setError(dobCheck.message); return; }')
  lines = replaceLine(lines, l => l.includes('dob: new Date(form.dob).toISOString()'), () => '        dob: dobCheck.value,', 'form payload dob')
  lines = lines.map(l => l.replace('出生日期 *', '出生日期'))
  lines = lines.map(l => l.includes('type="date"') ? l.replace(' required', '') : l)
  lines = lines.map(l => l.includes("setError(err instanceof Error ? err.message") ? "      setError(err instanceof Error && err.message.includes('Invalid time value') ? '出生日期格式無效，請重新選擇有效日期。' : err instanceof Error ? err.message : '儲存失敗，請稍後再試。');" : l)
  return lines
})

patch('src/services/patientService.ts', lines => {
  lines = addImport(lines, "import { validateDobInput } from '../utils/dateInput';", 'service')
  lines = replaceLine(lines, l => l.trim().startsWith('dob: data.dob'), () => "    dob: (validateDobInput(data.dob).ok ? validateDobInput(data.dob).value : null) as unknown as string,", 'service toRow dob')
  return lines
})

patch('src/pages/reception/components/QuickBookingModal.tsx', lines => {
  lines = addImport(lines, "import { validateDobInput } from '../../../utils/dateInput';", 'quick')
  lines = replaceLine(lines, l => l.includes('dob: new Date(dob).toISOString()'), () => '        dob: validateDobInput(dob).ok ? validateDobInput(dob).value : null,', 'quick dob')
  return lines
})
console.log('DONE')
