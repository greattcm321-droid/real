import { supabase } from '../config/supabase'

export type RosterSession = 'morning' | 'afternoon'
export type RosterStatus = 'open' | 'closed' | 'by_appointment'

export interface RosterRow {
    id: string
    clinicId: string
    rosterDate: string
    session: RosterSession
    status: RosterStatus
    doctorId: string | null
    doctorLabel: string | null
    note: string
    source: string
    updatedAt: string
    updatedBy: string | null
}

export interface DoctorOption {
    id: string
    label: string
}

interface RosterRowDB {
    id: string
    clinic_id: string
    roster_date: string
    session: RosterSession
    status: RosterStatus
    doctor_id: string | null
    doctor_label: string | null
    note: string | null
    source: string | null
    updated_at: string
    updated_by: string | null
}

function toRosterRow(row: RosterRowDB): RosterRow {
    return {
        id: row.id,
        clinicId: row.clinic_id,
        rosterDate: row.roster_date,
        session: row.session,
        status: row.status,
        doctorId: row.doctor_id,
        doctorLabel: row.doctor_label,
        note: row.note || '',
        source: row.source || '',
        updatedAt: row.updated_at,
        updatedBy: row.updated_by,
    }
}

// name 為空時按 email 對應顯示名（不得在前端寫死醫師 id）
const EMAIL_LABEL_MAP: Record<string, string> = {
    'tcmlau@gmail.com': '劉醫師',
    'tcmwong@gmail.com': '黃醫師',
}

export const rosterService = {
    async getByMonth(year: number, month: number): Promise<RosterRow[]> {
        const mm = String(month).padStart(2, '0')
        const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate()
        const from = `${year}-${mm}-01`
        const to = `${year}-${mm}-${String(lastDay).padStart(2, '0')}`
        const { data, error } = await supabase
            .from('clinic_roster')
            .select('*')
            .eq('clinic_id', 'great-001')
            .gte('roster_date', from)
            .lte('roster_date', to)
            .order('roster_date', { ascending: true })
        if (error) throw error
        return (data || []).map((r: any) => toRosterRow(r as RosterRowDB))
    },

    async upsertSession(params: {
        rosterDate: string
        session: RosterSession
        status: RosterStatus
        doctorId: string | null
        doctorLabel: string | null
        note: string
        updatedBy: string | null
    }): Promise<void> {
        const { error } = await supabase
            .from('clinic_roster')
            .upsert({
                clinic_id: 'great-001',
                roster_date: params.rosterDate,
                session: params.session,
                status: params.status,
                doctor_id: params.doctorId,
                doctor_label: params.doctorLabel,
                note: params.note,
                source: 'system',
                updated_at: new Date().toISOString(),
                updated_by: params.updatedBy,
            }, { onConflict: 'clinic_id,roster_date,session' })
        if (error) throw error
    },

    async getDoctorOptions(): Promise<DoctorOption[]> {
        const { data, error } = await supabase
            .from('users')
            .select('id, email, name')
            .eq('role', 'doctor')
        if (error) throw error
        return (data || []).map((r: any): DoctorOption => {
            const email = String(r.email || '').toLowerCase()
            const name = String(r.name || '').trim()
            return {
                id: r.id,
                label: name !== '' ? name : (EMAIL_LABEL_MAP[email] || r.email || r.id),
            }
        })
    },
}
