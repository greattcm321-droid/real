import fs from 'fs'
const NL = String.fromCharCode(10)
const load = p => fs.readFileSync(p, 'utf8').split(NL)
const save = (p, a) => { fs.writeFileSync(p, a.join(NL)); console.log('saved', p) }
function find(a, re, label) { const i = a.findIndex(l => re.test(l)); console.log(label, i + 1, i >= 0 ? a[i].trim().slice(0, 130) : 'MISSING'); if (i < 0) throw new Error('missing ' + label); return i }
function insertUI(a, shownVar) {
  const i = find(a, /placeholder=.*(搜尋|search)/i, 'search placeholder')
  for (let j = i; j < Math.min(i + 14, a.length); j++) {
    if (a[j].includes('</div>')) { a.splice(j + 1, 0, '      <div className="mb-4"><PatientFilterBar filters={filters} onChange={setFilters} total={patients.length} shown={' + shownVar + '.length} /></div>'); console.log('ui after', j + 1); return }
  }
  throw new Error('search div close')
}
const filterImport = "import PatientFilterBar, { DEFAULT_PATIENT_FILTERS, filterAndSortPatients } from '../../components/patients/PatientFilterBar';"
const filtersState = '  const [filters, setFilters] = useState(DEFAULT_PATIENT_FILTERS);'
{
  const p = 'src/pages/nurse/NursePatients.tsx'; const a = load(p)
  if (!a.join(NL).includes('PatientFilterBar')) {
    const r = find(a, /import React/, 'nurse react import'); a[r] = a[r].replace('useState', 'useState, useEffect')
    const imp = find(a, /PatientFormModal/, 'nurse import anchor')
    a.splice(imp + 1, 0, filterImport, "import { supabase } from '../../config/supabase';")
    const s = find(a, /searchTerm/, 'nurse search state')
    a.splice(s + 1, 0, filtersState, '  const [lastVisits, setLastVisits] = useState<Record<string, string>>({});')
    const f = find(a, /const filteredPatients/, 'nurse filtered')
    const effect = [
      '  useEffect(() => {',
      '    let cancelled = false;',
      '    (async () => {',
      "      let q = supabase.from('appointments').select('patient_id, scheduled_at').eq('status', 'completed').order('scheduled_at', { ascending: false });",
      "      if (clinicId) q = q.eq('clinic_id', clinicId);",
      '      const { data } = await q;',
      '      if (cancelled || !data) return;',
      '      const map: Record<string, string> = {};',
      '      for (const row of data as { patient_id: string; scheduled_at: string }[]) { if (row.patient_id && row.scheduled_at && !map[row.patient_id]) map[row.patient_id] = row.scheduled_at; }',
      '      setLastVisits(map);',
      '    })();',
      '    return () => { cancelled = true; };',
      '  }, [clinicId]);',
      '',
    ]
    a.splice(f, 0, ...effect)
    const f2 = find(a, /const filteredPatients/, 'nurse filtered2')
    a[f2] = a[f2].replace('patients.filter', 'filterAndSortPatients(patients.filter')
    let closed = false
    for (let j = f2 + 1; j < f2 + 12; j++) { if (/^\s*\);\s*$/.test(a[j])) { a[j] = a[j].replace(');', '), lastVisits, filters);'); closed = true; console.log('nurse close', j + 1, a[j]); break } }
    if (!closed) throw new Error('nurse filtered close')
    insertUI(a, 'filteredPatients')
    save(p, a)
  } else console.log('nurse already')
}
{
  const p = 'src/pages/doctor/DoctorPatients.tsx'; const a = load(p)
  if (!a.join(NL).includes('PatientFilterBar')) {
    const imp = find(a, /^import /, 'doctor import'); a.splice(imp, 0, filterImport)
    const s = find(a, /const \[search, setSearch\]/, 'doctor search state'); a.splice(s + 1, 0, filtersState)
    const f = find(a, /const filtered = useMemo/, 'doctor filtered'); a[f] = a[f].replace('const filtered', 'const searched')
    let done = false
    for (let j = f + 1; j < f + 12; j++) { if (a[j].includes('}, [patients, search]);')) { a.splice(j + 1, 0, '  const filtered = useMemo(() => filterAndSortPatients(searched, lastVisits, filters), [searched, lastVisits, filters]);'); done = true; console.log('doctor filtered inserted', j + 2); break } }
    if (!done) throw new Error('doctor memo close')
    insertUI(a, 'filtered')
    save(p, a)
  } else console.log('doctor already')
}
console.log('DONE')
