import fs from 'fs'
const NL = String.fromCharCode(10)
function load(p){ return fs.readFileSync(p,'utf8').split(NL) }
function save(p,a){ fs.writeFileSync(p,a.join(NL)); console.log('saved',p) }
function find(a,re,label){ const i=a.findIndex(l=>re.test(l)); console.log(label,i+1, i>=0?a[i].trim().slice(0,120):'MISSING'); if(i<0) throw new Error('missing '+label); return i }
function wrapFiltered(a){
  const i=find(a,/const filtered\s*=\s*patients\.filter/, 'filtered')
  a[i]=a[i].replace('patients.filter','filterAndSortPatients(patients.filter')
  for(let j=i+1;j<a.length;j++){
    if(/^\s*\}\)\s*$/.test(a[j])){ a[j]=a[j].replace('})','}), lastVisits, filters)'); console.log('filtered close',j+1,a[j]); return }
  }
  throw new Error('filtered close not found')
}
function insertFilterUI(a){
  const i=find(a,/placeholder=.*搜尋/, 'search placeholder')
  for(let j=i;j<Math.min(i+12,a.length);j++){
    if(a[j].includes('</div>')){
      a.splice(j+1,0,'      <PatientFilterBar filters={filters} onChange={setFilters} total={patients.length} shown={filtered.length} />')
      console.log('ui inserted after',j+1); return
    }
  }
  throw new Error('search div close not found')
}
const filterImport = "import PatientFilterBar, { DEFAULT_PATIENT_FILTERS, filterAndSortPatients } from '../../components/patients/PatientFilterBar'"
const filtersState = "  const [filters, setFilters] = useState(DEFAULT_PATIENT_FILTERS)"

// NursePatients (病患庫)
{
  const p='src/pages/nurse/NursePatients.tsx'; const a=load(p)
  if(!a.join(NL).includes('PatientFilterBar')){
    const imp=find(a,/PatientFormModal/, 'nurse import anchor')
    a.splice(imp+1,0, filterImport, "import { supabase } from '../../config/supabase'")
    const s=find(a,/const \[search, setSearch\]/, 'nurse search state')
    a.splice(s+1,0, filtersState, '  const [lastVisits, setLastVisits] = useState<Record<string, string>>({})')
    const f=find(a,/const filtered\s*=/, 'nurse filtered anchor')
    const effect=[
      '  useEffect(() => {',
      '    let cancelled = false',
      '    ;(async () => {',
      "      const { data } = await supabase.from('appointments').select('patient_id, scheduled_at').eq('status', 'completed').order('scheduled_at', { ascending: false })",
      '      if (cancelled || !data) return',
      '      const map: Record<string, string> = {}',
      '      for (const row of data as { patient_id: string; scheduled_at: string }[]) {',
      '        if (row.patient_id && row.scheduled_at && !map[row.patient_id]) map[row.patient_id] = row.scheduled_at',
      '      }',
      '      setLastVisits(map)',
      '    })()',
      '    return () => { cancelled = true }',
      '  }, [])',
      '',
    ]
    a.splice(f,0,...effect)
    wrapFiltered(a)
    insertFilterUI(a)
    save(p,a)
  } else console.log('nurse already done')
}

// DoctorPatients (病人列表, already has lastVisits)
{
  const p='src/pages/doctor/DoctorPatients.tsx'; const a=load(p)
  if(!a.join(NL).includes('PatientFilterBar')){
    const imp=find(a,/^import .*from/, 'doctor import anchor')
    a.splice(imp,0, filterImport)
    const s=find(a,/const \[search, setSearch\]/, 'doctor search state')
    a.splice(s+1,0, filtersState)
    wrapFiltered(a)
    insertFilterUI(a)
    save(p,a)
  } else console.log('doctor already done')
}
console.log('DONE')
