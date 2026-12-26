import fs from 'fs'
const NL = String.fromCharCode(10)
function patch(path, fn) { const lines = fs.readFileSync(path, 'utf8').split(NL); fs.writeFileSync(path, fn(lines).join(NL)); console.log('saved', path) }
function replaceLine(lines, test, make, label) { const i = lines.findIndex(test); if (i < 0) throw new Error('missing ' + label); console.log(label, i + 1, lines[i].trim()); lines[i] = make(lines[i]); return lines }
function addImport(lines, imp, label) { if (lines.join(NL).includes('dateInput')) { console.log(label, 'already'); return lines } const i = lines.findIndex(l => l.startsWith('import ')); lines.splice(i, 0, imp); console.log(label, 'import added'); return lines }
patch('src/services/patientService.ts', lines => {
  lines = addImport(lines, "import { validateDobInput } from '../utils/dateInput';", 'service')
  lines = replaceLine(lines, l => l.includes('if (data.dob !== undefined) row.dob = data.dob'), () => '  if (data.dob !== undefined) row.dob = (validateDobInput(data.dob).ok ? validateDobInput(data.dob).value : null) as unknown as string', 'service dob')
  return lines
})
patch('src/pages/reception/components/QuickBookingModal.tsx', lines => {
  lines = addImport(lines, "import { validateDobInput } from '../../../utils/dateInput';", 'quick')
  lines = replaceLine(lines, l => l.includes('dob: new Date(dob).toISOString()'), () => '        dob: validateDobInput(dob).ok ? validateDobInput(dob).value : null,', 'quick dob')
  return lines
})
console.log('DONE')
