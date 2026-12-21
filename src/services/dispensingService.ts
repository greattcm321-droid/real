import { supabase } from '../config/supabase'
import type { Patient, Consultation } from '../types'

// ─── 配藥佇列項目 ────────────────────────────────────────────────────────────
export interface DispenseQueueItem {
    appointmentId: string
    patientId: string
    patientName: string
    scheduledAt: string
    type: '飲片' | '濃縮顆粒'
    urgent: boolean
    needsBrewing: boolean
    dispenseStatus: 'pending' | 'ready'
    paymentStatus: 'pending' | 'paid'
}

// ─── 配藥處方明細（單味藥）────────────────────────────────────────────────────
export interface DispenseHerb {
    id: string
    name: string
    herbType: string           // 藥庫名稱（e.g. "農本方", "飲片"）
    singleDose: string        // e.g. "10g" or "3錢"
    totalDose: string         // e.g. "30g" or "9錢"
    totalGrams: number        // 總克數（用於庫存扣減）
    instruction: string       // 先煎 / 後下 / 包煎 / 空
    picked: boolean
    lowStock: boolean
    stockGrams: number
}

// ─── 完整配藥工作區資料 ────────────────────────────────────────────────────────
export interface DispenseWorkspace {
    patient: Patient
    doctorName: string
    doctorRegNo: string
    diagnosis: string
    herbs: DispenseHerb[]
    formulas: Array<{
        formulaName: string
        totalDays: number
        dosesPerDay: number
        herbs: Array<{ name: string; herbType: string; singleDose: string; totalDose: string; instruction: string }>
    }>
    doctorNotes: string
    dispenserNotes: string
    needsBrewing: boolean
    formulaName: string
    totalDays: number
    dosesPerDay: number
}

// ─── 將劑量克數轉為「錢」─────────────────────────────────────────────────────
function gramsToMace(grams: number): string {
    // 1 錢 ≈ 3.75g
    const mace = grams / 3.75
    return `${mace.toFixed(1)}錢`
}

// ─── 分類處方類型 ────────────────────────────────────────────────────────────
function detectPrescriptionType(formulas: any[]): '飲片' | '濃縮顆粒' {
    for (const f of formulas) {
        for (const h of (f.herbItems || [])) {
      if (!h.name?.trim()) continue
            if (h.form && String(h.form).includes('農本方')) return '濃縮顆粒'
            if (h.form && String(h.form).includes('濃縮')) return '濃縮顆粒'
        }
    }
    return '飲片'
}

// ─── 安全 JSON 解析 ──────────────────────────────────────────────────────────
function safeParse(data: any): any {
    if (!data) return null
    if (typeof data === 'object') return data
    if (typeof data === 'string') {
        try { return JSON.parse(data) } catch { return null }
    }
    return null
}

// ─── 取得配藥佇列 ────────────────────────────────────────────────────────────
export async function fetchDispenseQueue(clinicId: string): Promise<DispenseQueueItem[]> {
    const today = new Date()
    const startOfDay = new Date(today.getFullYear(), today.getMonth(), today.getDate()).toISOString()
    const endOfDay = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1).toISOString()

    const { data, error } = await supabase
        .from('appointments')
        .select('*')
        .eq('clinic_id', clinicId)
        .eq('status', 'completed')
        .gte('scheduled_at', startOfDay)
        .lt('scheduled_at', endOfDay)
        .order('scheduled_at', { ascending: true })

    if (error) throw error

    const items: DispenseQueueItem[] = []
    for (const appt of (data || [])) {
        const con = await fetchConsultationForDispense(appt.id)
        if (!con || !con.prescription?.formulas?.length) continue

        const type = detectPrescriptionType(con.prescription.formulas)
        const needsBrewing = type === '飲片' && !con.prescription.advice?.includes('自煎')

        items.push({
            appointmentId: appt.id,
            patientId: appt.patient_id,
            patientName: appt.patient_name || '未知病患',
            scheduledAt: appt.scheduled_at,
            type,
            urgent: appt.type === 'urgent',
            needsBrewing,
            dispenseStatus: appt.dispense_status || 'pending',
            paymentStatus: appt.payment_status || 'pending',
        })
    }

    return items
}

// ─── 取得某次預約的看診資料 ────────────────────────────────────────────────────
export async function fetchConsultationForDispense(appointmentId: string): Promise<Consultation | null> {
    const { data, error } = await supabase
        .from('consultations')
        .select('*')
        .eq('appointment_id', appointmentId)
        .maybeSingle()

    if (error) throw error
    if (!data) return null

    const con: any = {
        ...data,
        prescription: safeParse(data.prescription),
        acupuncture: safeParse(data.acupuncture),
        billing: safeParse(data.billing),
        clinicalNotes: safeParse(data.clinical_notes),
    }
    return con as Consultation
}

// ─── 取得完整配藥工作區 ──────────────────────────────────────────────────────
export async function fetchDispenseWorkspace(
    appointmentId: string,
    patientId: string,
    clinicId: string,
): Promise<DispenseWorkspace | null> {
    const [conResult, patResult, inventoryResult] = await Promise.all([
        fetchConsultationForDispense(appointmentId),
        supabase.from('patients').select('*').eq('id', patientId).maybeSingle(),
        supabase.from('inventory').select('name, stock_grams').eq('clinic_id', clinicId),
    ])

    const con = conResult
    if (!con) return null

    const patRow = patResult.data
    const patient: Patient = {
        id: patRow?.id,
        clinicId: patRow?.clinic_id || clinicId,
        name: patRow?.name || '未知',
        gender: patRow?.gender || 'other',
        dob: patRow?.dob || '',
        phone: patRow?.phone || '',
        hkid: patRow?.hkid,
        idCardNumber: patRow?.id_card_number,
        allergies: patRow?.allergies || [],
        medical_history: patRow?.medical_history || '',
        g6pd: patRow?.g6pd || false,
        pregnant: patRow?.pregnant || false,
        voucherEligible: patRow?.voucher_eligible || false,
        voucherBalance: patRow?.voucher_balance || 0,
        createdAt: patRow?.created_at || '',
    }

    // 取得醫師姓名及註冊編號
    let doctorName = '醫師'
    let doctorRegNo = ''
    const doctorId = (con as any).doctorId || (con as any).doctor_id
    if (doctorId) {
        const { data: docData } = await supabase
            .from('users')
            .select('*')
            .eq('id', doctorId)
            .maybeSingle()
        if (docData?.name) doctorName = docData.name
        if ((docData as any)?.reg_no) doctorRegNo = (docData as any).reg_no
    }

    // 庫存 Map
    const stockMap = new Map<string, number>()
    for (const inv of (inventoryResult.data || [])) {
        stockMap.set(inv.name, inv.stock_grams)
    }

    // 構建配藥明細
    const herbs: DispenseHerb[] = []
    const formulaPrints: NonNullable<DispenseWorkspace['formulas']> = []
    const formulas = con.prescription?.formulas || []
    const totalDays = con.prescription?.totalDays || formulas.reduce((s: number, f: any) => s + (Number(f.days) || 0), 0)

    for (const f of formulas) {
        const fDays = Number(f.days) || 0
        const printHerbs: NonNullable<DispenseWorkspace['formulas']>[number]['herbs'] = []
        for (const h of (f.herbItems || [])) {
      if (!h.name?.trim()) continue
            const doseNum = Number(h.dosage) || 0
            const totalGrams = doseNum * totalDays
            const stock = stockMap.get(h.name) ?? -1

            herbs.push({
                id: `herb_${herbs.length}_${h.name}`,
                name: h.name,
                herbType: (h as any).category === 'herb' ? '中藥材' : (h as any).category === 'granule' ? '顆粒' : ((h as any).form || '中藥材'),
                singleDose: doseNum > 0 ? `${doseNum}g (${gramsToMace(doseNum)})` : '-',
                totalDose: totalGrams > 0 ? `${totalGrams}g (${gramsToMace(totalGrams)})` : '-',
                totalGrams,
                instruction: h.instruction || '',
                picked: false,
                lowStock: stock >= 0 && stock < totalGrams,
                stockGrams: stock,
            })
            printHerbs.push({
                name: h.name,
                herbType: (h as any).category === 'herb' ? '中藥材' : (h as any).category === 'granule' ? '顆粒' : ((h as any).form || '中藥材'),
                singleDose: doseNum > 0 ? `${doseNum}g (${gramsToMace(doseNum)})` : '-',
                totalDose: doseNum > 0 && fDays > 0 ? `${doseNum * fDays}g (${gramsToMace(doseNum * fDays)})` : '-',
                instruction: h.instruction || '',
            })
        }
        formulaPrints.push({
            formulaName: f.name || '處方',
            totalDays: fDays,
            dosesPerDay: Number(f.dosesPerDay) || 1,
            herbs: printHerbs,
        })
    }

    const type = detectPrescriptionType(formulas)
    const needsBrewing = type === '飲片'

    return {
        patient,
        doctorName,
        doctorRegNo,
        diagnosis: con.clinicalNotes?.diagnosis || con.clinicalNotes?.chiefComplaint || '',
        herbs,
        formulas: formulaPrints,
        doctorNotes: con.prescription?.advice || '',
        dispenserNotes: '',
        needsBrewing,
        formulaName: formulas[0]?.name || '處方',
        totalDays,
        dosesPerDay: formulas[0]?.dosesPerDay || 1,
    }
}

// ─── 更新配藥狀態並扣減庫存 ──────────────────────────────────────────────────
export async function completeDispense(
    appointmentId: string,
    clinicId: string,
    userId?: string,
    herbs?: Array<{ name: string; quantity: number }>,
): Promise<void> {
    const { error } = await supabase
        .from('appointments')
        .update({ dispense_status: 'ready' })
        .eq('id', appointmentId)

    if (error) throw error

    const items = (herbs || []).filter(h => h.name && h.quantity > 0)
    if (items.length > 0 && clinicId) {
        const { error: rpcErr } = await supabase.rpc('deduct_prescription_stock_by_name', {
            p_clinic_id: clinicId,
            p_appointment_id: appointmentId,
            p_user_id: userId || null,
            p_items: items,
        })
        if (rpcErr) throw rpcErr
    }
}
