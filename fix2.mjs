import fs from 'fs'
const NL = String.fromCharCode(10)
const p = 'src/pages/reception/components/QuickBookingModal.tsx'
const lines = fs.readFileSync(p, 'utf8').split(NL)
if (!lines.join(NL).includes('dateInput')) {
  const i = lines.findIndex(l => l.startsWith('import '))
  lines.splice(i, 0, "import { validateDobInput } from '../../../utils/dateInput';")
}
const j = lines.findIndex(l => l.includes('const dobToSave'))
if (j < 0) throw new Error('dobToSave missing')
console.log(j + 1, lines[j].trim())
lines[j] = '      const dobToSave = validateDobInput(tempPatientForm.dob).ok ? validateDobInput(tempPatientForm.dob).value : null;'
fs.writeFileSync(p, lines.join(NL))
console.log('DONE')
