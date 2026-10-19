import { useState } from 'react'
import { X } from 'lucide-react'
import SickLeaveTab from '../../pages/doctor/components/SickLeaveTab'
import type { Patient } from '../../types'
import type { SickLeaveData } from '../../contexts/ConsultationContext'
import { consultationService } from '../../services/consultationService'
import type { Consultation } from '../../types'

interface Props {
    consultation: Consultation | null
    patient: Patient | null
    doctorName: string
    doctorRegNo: string
    clinicName?: string
    clinicAddress?: string
    clinicPhone?: string
    onClose: () => void
}

export default function SickLeaveModal({
    consultation, patient, doctorName, doctorRegNo,
    clinicName, clinicAddress, clinicPhone, onClose,
}: Props) {
    const [sickLeave, setSickLeave] = useState<SickLeaveData | null>(
        consultation?.sickLeave ?? null
    )
    const [saving, setSaving] = useState(false)

    const diagnosis = consultation?.clinicalNotes?.diagnosis || ''

    const handleSave = async () => {
        if (!consultation) return
        setSaving(true)
        try {
            await consultationService.save(consultation.clinicId, {
                ...consultation,
                sickLeave,
                status: consultation.status,
            } as Omit<Consultation, 'id' | 'clinicId' | 'createdAt'>)
        } catch (e) {
            console.error('Save sick leave failed:', e)
        } finally {
            setSaving(false)
        }
    }

    return (
        <div className="fixed inset-0 z-[90] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
            <div className="bg-theme-surface w-full max-w-2xl rounded-lg shadow-2xl flex flex-col max-h-[90vh]">
                <div className="flex items-center justify-between px-4 py-3 border-b border-theme-border shrink-0">
                    <h2 className="text-sm font-bold text-theme-text">病假證明書</h2>
                    <button onClick={onClose} className="text-theme-text-muted hover:text-theme-text transition-colors">
                        <X size={20} />
                    </button>
                </div>
                <div className="flex-1 overflow-hidden">
                    <SickLeaveTab
                        data={sickLeave}
                        onChange={setSickLeave}
                        patient={patient}
                        doctorName={doctorName}
                        doctorRegNo={doctorRegNo}
                        clinicName={clinicName}
                        clinicAddress={clinicAddress}
                        clinicPhone={clinicPhone}
                        diagnosis={diagnosis}
                    />
                </div>
                <div className="px-4 py-3 border-t border-theme-border shrink-0 flex justify-end gap-2">
                    <button
                        onClick={handleSave}
                        disabled={saving || !consultation}
                        className="px-4 py-2 bg-theme-primary text-white text-sm font-bold rounded-lg hover:opacity-90 transition-all disabled:opacity-50"
                    >
                        {saving ? '儲存中...' : '儲存至病歷'}
                    </button>
                    <button
                        onClick={onClose}
                        className="px-4 py-2 bg-stone-100 text-stone-600 text-sm font-bold rounded-lg hover:bg-stone-200 transition-all"
                    >
                        關閉
                    </button>
                </div>
            </div>
        </div>
    )
}
