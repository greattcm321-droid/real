import { useState } from 'react';
import { FilePlus, Heart, Stethoscope, Clock } from 'lucide-react';
import type { Patient } from '../../../types';
import type { MedicalDocumentsData } from '../../../contexts/ConsultationContext';

interface Props {
    data: MedicalDocumentsData | null;
    onChange: (val: MedicalDocumentsData | null) => void;
    patient?: Patient | null;
    doctorName?: string;
    clinicName?: string;
    readOnly?: boolean;
}

export default function MedicalDocsTab({
    data,
    onChange,
    patient,
    readOnly = false,
}: Props) {
    const [activeDoc, setActiveDoc] = useState<'pregnancy' | 'referral'>('pregnancy');

    const current: MedicalDocumentsData = data ?? {};
    const today = new Date().toISOString().slice(0, 10);

    const updatePregnancy = (patch: Partial<NonNullable<MedicalDocumentsData['pregnancyCert']>>) => {
        if (readOnly) return;
        const existing = current.pregnancyCert ?? { weeks: 0, edd: '', createdAt: today };
        onChange({ ...current, pregnancyCert: { ...existing, ...patch } });
    };

    const updateReferral = (patch: Partial<NonNullable<MedicalDocumentsData['referralLetter']>>) => {
        if (readOnly) return;
        const existing = current.referralLetter ?? { specialty: '', reason: '', createdAt: today };
        onChange({ ...current, referralLetter: { ...existing, ...patch } });
    };

    return (
        <div className="flex flex-col h-full overflow-y-auto custom-scrollbar bg-theme-bg/30">
            <div className="p-4 space-y-4 max-w-2xl mx-auto w-full">
                <div className="border-b border-theme-border pb-2">
                    <h3 className="text-base font-bold text-theme-text flex items-center gap-2">
                        <FilePlus size={16} className="text-theme-primary" /> 醫療文件
                    </h3>
                </div>

                {/* Document type selector */}
                <div className="flex gap-2">
                    <button
                        onClick={() => setActiveDoc('pregnancy')}
                        className={`flex-1 flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-bold border transition-all ${
                            activeDoc === 'pregnancy'
                                ? 'bg-theme-primary/10 text-theme-primary border-theme-primary/30'
                                : 'bg-theme-surface text-theme-text-muted border-theme-border hover:bg-theme-bg'
                        }`}
                    >
                        <Heart size={16} /> 懷孕證明書
                    </button>
                    <button
                        onClick={() => setActiveDoc('referral')}
                        className={`flex-1 flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-bold border transition-all ${
                            activeDoc === 'referral'
                                ? 'bg-theme-primary/10 text-theme-primary border-theme-primary/30'
                                : 'bg-theme-surface text-theme-text-muted border-theme-border hover:bg-theme-bg'
                        }`}
                    >
                        <Stethoscope size={16} /> 轉介信
                    </button>
                </div>

                {activeDoc === 'pregnancy' && (
                    <div className="bg-theme-surface border border-theme-border rounded-lg p-4 space-y-4 shadow-sm">
                        <div className="flex items-center gap-2 text-sm font-bold text-theme-text border-b border-theme-border pb-2">
                            <Heart size={14} className="text-pink-500" /> 懷孕證明書
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <div className="flex flex-col gap-1.5">
                                <label className="text-xs font-bold text-theme-text-muted">妊娠週數</label>
                                <input
                                    type="number"
                                    min="1"
                                    max="45"
                                    value={current.pregnancyCert?.weeks ?? ''}
                                    onChange={e => updatePregnancy({ weeks: parseInt(e.target.value) || 0 })}
                                    disabled={readOnly}
                                    placeholder="如：12"
                                    className="bg-theme-bg border border-theme-border rounded px-3 py-2 text-sm text-theme-text focus:border-theme-primary outline-none disabled:opacity-70"
                                />
                            </div>
                            <div className="flex flex-col gap-1.5">
                                <label className="text-xs font-bold text-theme-text-muted flex items-center gap-1">
                                    <Clock size={12} /> 預產期 (EDD)
                                </label>
                                <input
                                    type="date"
                                    value={current.pregnancyCert?.edd ?? ''}
                                    onChange={e => updatePregnancy({ edd: e.target.value })}
                                    disabled={readOnly}
                                    className="bg-theme-bg border border-theme-border rounded px-3 py-2 text-sm text-theme-text focus:border-theme-primary outline-none disabled:opacity-70"
                                />
                            </div>
                        </div>
                        <div className="bg-theme-bg/50 rounded-lg p-3 text-xs text-theme-text-muted">
                            <p className="font-bold mb-1">病患：{patient?.name || '—'}</p>
                            <p>本功能保留開發中。填寫的資料會隨病歷儲存，日後可生成正式懷孕證明書。</p>
                        </div>
                    </div>
                )}

                {activeDoc === 'referral' && (
                    <div className="bg-theme-surface border border-theme-border rounded-lg p-4 space-y-4 shadow-sm">
                        <div className="flex items-center gap-2 text-sm font-bold text-theme-text border-b border-theme-border pb-2">
                            <Stethoscope size={14} className="text-theme-primary" /> 轉介信
                        </div>
                        <div className="flex flex-col gap-1.5">
                            <label className="text-xs font-bold text-theme-text-muted">轉介科別 / 專科</label>
                            <input
                                type="text"
                                value={current.referralLetter?.specialty ?? ''}
                                onChange={e => updateReferral({ specialty: e.target.value })}
                                disabled={readOnly}
                                placeholder="如：骨科、婦產科..."
                                className="bg-theme-bg border border-theme-border rounded px-3 py-2 text-sm text-theme-text focus:border-theme-primary outline-none disabled:opacity-70"
                            />
                        </div>
                        <div className="flex flex-col gap-1.5">
                            <label className="text-xs font-bold text-theme-text-muted">轉介原因</label>
                            <textarea
                                value={current.referralLetter?.reason ?? ''}
                                onChange={e => updateReferral({ reason: e.target.value })}
                                disabled={readOnly}
                                placeholder="說明轉介原因及臨床觀察..."
                                rows={3}
                                className="bg-theme-bg border border-theme-border rounded px-3 py-2 text-sm text-theme-text focus:border-theme-primary outline-none resize-none disabled:opacity-70"
                            />
                        </div>
                        <div className="bg-theme-bg/50 rounded-lg p-3 text-xs text-theme-text-muted">
                            <p className="font-bold mb-1">病患：{patient?.name || '—'}</p>
                            <p>本功能保留開發中。填寫的資料會隨病歷儲存，日後可生成正式轉介信。</p>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
