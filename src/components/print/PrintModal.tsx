import { useEffect, useState } from 'react'
import { X, Printer } from 'lucide-react'
import {
    ReceiptPrintDocument, SickLeavePrintDocument, PrescriptionPrintDocument, VisitCertificatePrintDocument,
    type ReceiptPrintData, type SickLeavePrintData, type PrescriptionPrintData, type VisitCertificatePrintData,
} from './MedicalDocuments'
import { useClinicStore } from '../../contexts/ClinicContext'

export type PrintType = 'prescription' | 'sickleave' | 'visit' | 'receipt'

export function PrintModal({
    type, session, doctorName, doctorRegNo, onClose,
}: {
    type: PrintType
    session: any
    doctorName: string
    doctorRegNo: string
    onClose: () => void
}) {
    const [prescriptionStyle, setPrescriptionStyle] = useState<'table' | 'text' | 'style3'>('table')
    const [receiptStyle, setReceiptStyle] = useState<'table' | 'style2'>('table')
    const [sickLeaveStyle, setSickLeaveStyle] = useState<'default' | 'style2'>('default')
    const [visitStyle, setVisitStyle] = useState<'default' | 'style2'>('default')
    const { clinic } = useClinicStore()
    const CLINIC_NAME = clinic?.name || ''
    const CLINIC_ADDR = clinic?.address || ''
    const CLINIC_PHONE = clinic?.phone || ''

    const fmtDate = (iso: string) => {
        if (!iso) return '—'
        return new Date(iso).toLocaleDateString('zh-HK', { year: 'numeric', month: '2-digit', day: '2-digit' })
    }

    const patient = session.patient
    const patientId = patient?.hkid || patient?.idCardNumber || '****'
    const diagnosis = session.notes?.diagnosis || ''
    const today = new Date()
    const dateStr = today.toLocaleDateString('zh-HK')

    useEffect(() => {
        const handler = () => onClose()
        window.addEventListener('afterprint', handler)
        return () => window.removeEventListener('afterprint', handler)
    }, [onClose])

    const prescriptionData: PrescriptionPrintData = (() => {
        const formulas = (session.formulas || []).map((f: any) => ({
            formulaName: f.name || '處方',
            totalDays: Number(f.days) || 0,
            dosesPerDay: Number(f.dosesPerDay) || 0,
            herbs: (f.herbs || []).map((h: any) => ({
                name: h.name || '',
                herbType: h.category === 'herb' ? '中藥材' : h.category === 'granule' ? '顆粒' : (h.form || '中藥材'),
                singleDose: `${h.dosage || ''} ${h.unit || '克'}`,
                totalDose: `${(parseFloat(h.dosage) || 0) * (Number(f.days) || 0)} ${h.unit || '克'}`,
                instruction: h.instruction || '常規',
            })),
        }))
        return {
            clinicName: CLINIC_NAME, clinicAddress: CLINIC_ADDR, clinicPhone: CLINIC_PHONE,
            clinicLogoUrl: clinic?.logoUrl || undefined,
            prescriptionNo: `RX-${Date.now().toString().slice(-8)}`,
            date: dateStr, doctorName, doctorRegNo: doctorRegNo || '—',
            patientName: patient?.name || '病患',
            patientGender: patient?.gender === 'male' ? '男' : patient?.gender === 'female' ? '女' : '其他',
            diagnosis,
            formulas,
            doctorNotes: session.advice || '',
        }
    })()

    const sl = session.sickLeave
    const sickLeaveData: SickLeavePrintData = {
        clinicName: CLINIC_NAME, clinicAddress: CLINIC_ADDR, clinicPhone: CLINIC_PHONE,
        clinicLogoUrl: clinic?.logoUrl || undefined,
        patientName: patient?.name || '病患', patientId,
        doctorName, doctorRegNo: doctorRegNo || '—',
        examDate: sl?.startDate ? fmtDate(sl.startDate) : dateStr,
        sickDays: sl?.days || 0,
        startDate: sl?.startDate ? fmtDate(sl.startDate) : dateStr,
        endDate: sl?.endDate ? fmtDate(sl.endDate) : '—',
        diagnosis: sl?.reason || diagnosis,
        remarks: sl?.remarks || session.notes?.remarks,
        isHalfDay: sl?.isHalfDay,
        halfDaySession: sl?.halfDaySession,
    }

    const visitData: VisitCertificatePrintData = {
        clinicName: CLINIC_NAME, clinicAddress: CLINIC_ADDR, clinicPhone: CLINIC_PHONE,
        clinicLogoUrl: clinic?.logoUrl || undefined,
        patientName: patient?.name || '病患', patientId,
        doctorName, doctorRegNo: doctorRegNo || '—',
        examDate: session.appointment?.scheduledAt
            ? fmtDate(session.appointment.scheduledAt) : dateStr,
        diagnosis,
    }

    const activeBilling = (session.billingItems || [])
        .filter((b: any) => b.active)
        .filter((b: any) => b.name !== '折扣' && b.name !== 'Discount')
    const receiptSubtotal = activeBilling.reduce((s: number, b: any) => s + (b.price * b.qty), 0)
    const discount = session.discount || { type: 'fixed' as const, value: 0 }
    const receiptDiscount = discount.type === 'percentage'
        ? receiptSubtotal * (discount.value / 100)
        : discount.value
    const receiptData: ReceiptPrintData = {
        clinicName: CLINIC_NAME, clinicAddress: CLINIC_ADDR, clinicPhone: CLINIC_PHONE,
        clinicLogoUrl: clinic?.logoUrl || undefined,
        receiptNo: `RCP-${Date.now().toString().slice(-8)}`,
        date: today.toLocaleDateString('zh-HK'),
        doctorName, doctorRegNo: doctorRegNo || '—',
        patientName: patient?.name || '病患', patientId,
        consultationDate: session.appointment?.scheduledAt
            ? new Date(session.appointment.scheduledAt).toLocaleDateString('zh-HK') : dateStr,
        consultationItems: activeBilling.filter((b: any) => b.name?.includes('診')).map((b: any) => ({ name: b.name, price: b.price })),
        herbItems: activeBilling.filter((b: any) => b.name?.includes('藥')).map((b: any) => ({ name: b.name, qty: b.qty, unit: '天', price: b.price })),
        treatmentItems: activeBilling.filter((b: any) => !b.name?.includes('診') && !b.name?.includes('藥')).map((b: any) => ({ name: b.name, qty: b.qty, price: b.price })),
        extraItems: [],
        discount: discount.value > 0 ? { type: discount.type, value: discount.value } : undefined,
        totalAmount: Math.max(0, receiptSubtotal - receiptDiscount),
        paymentMethod: '—',
    }

    const titleMap: Record<string, string> = {
        prescription: '處方箋', sickleave: '病假證明書', visit: '到診證明', receipt: '收據',
    }

    return (
        <div className="fixed inset-0 z-[100] bg-black/80 print:bg-transparent print:static backdrop-blur-md print:backdrop-blur-none flex flex-col items-center justify-center p-4 animate-fade-in">
            <div className="w-full max-w-[210mm] flex justify-between items-center mb-4 print:hidden">
                <span className="text-white font-bold text-sm">{titleMap[type]}預覽</span>
                <div className="flex items-center gap-4">
                    {type === 'prescription' && (
                        <select
                            value={prescriptionStyle}
                            onChange={(e) => setPrescriptionStyle(e.target.value as 'table' | 'text' | 'style3')}
                            className="px-3 py-1.5 rounded-sm bg-white/10 text-white text-xs font-bold border border-white/20 hover:bg-white/20 transition-all outline-none"
                        >
                            <option value="table" className="text-black">風格 1 - 表格</option>
                            <option value="text" className="text-black">風格 2 - 文字</option>
                            <option value="style3" className="text-black">風格 3 - 條列</option>
                        </select>
                    )}
                    {type === 'receipt' && (
                        <select
                            value={receiptStyle}
                            onChange={(e) => setReceiptStyle(e.target.value as 'table' | 'style2')}
                            className="px-3 py-1.5 rounded-sm bg-white/10 text-white text-xs font-bold border border-white/20 hover:bg-white/20 transition-all outline-none"
                        >
                            <option value="table" className="text-black">風格 1 - 表格</option>
                            <option value="style2" className="text-black">風格 2 - 條列</option>
                        </select>
                    )}
                    {type === 'sickleave' && (
                        <select
                            value={sickLeaveStyle}
                            onChange={(e) => setSickLeaveStyle(e.target.value as 'default' | 'style2')}
                            className="px-3 py-1.5 rounded-sm bg-white/10 text-white text-xs font-bold border border-white/20 hover:bg-white/20 transition-all outline-none"
                        >
                            <option value="default" className="text-black">風格 1 - 預設</option>
                            <option value="style2" className="text-black">風格 2 - 條列</option>
                        </select>
                    )}
                    {type === 'visit' && (
                        <select
                            value={visitStyle}
                            onChange={(e) => setVisitStyle(e.target.value as 'default' | 'style2')}
                            className="px-3 py-1.5 rounded-sm bg-white/10 text-white text-xs font-bold border border-white/20 hover:bg-white/20 transition-all outline-none"
                        >
                            <option value="default" className="text-black">風格 1 - 預設</option>
                            <option value="style2" className="text-black">風格 2 - 條列</option>
                        </select>
                    )}
                    <button onClick={onClose} className="text-white hover:text-stone-300"><X size={20} /></button>
                </div>
            </div>
            <div className="bg-white text-black w-full max-w-[210mm] shadow-2xl print:shadow-none overflow-y-auto max-h-[75vh] print:max-h-none print:overflow-visible">
                {type === 'prescription' && <PrescriptionPrintDocument data={prescriptionData} styleType={prescriptionStyle} />}
                {type === 'sickleave' && <SickLeavePrintDocument data={sickLeaveData} styleType={sickLeaveStyle} />}
                {type === 'visit' && <VisitCertificatePrintDocument data={visitData} styleType={visitStyle} />}
                {type === 'receipt' && <ReceiptPrintDocument data={receiptData} styleType={receiptStyle} />}
            </div>
            <button
                type="button"
                onClick={() => window.print()}
                className="w-full max-w-[210mm] mt-6 py-4 bg-white text-black font-bold text-lg rounded-sm flex justify-center items-center gap-2 hover:bg-stone-100 transition-all print:hidden"
            >
                <Printer size={20} /> 立即列印{titleMap[type]}
            </button>
        </div>
    )
}
