import { useState, useEffect } from 'react';
import { FileText, Calendar, Printer, X, Save, CheckCircle2, AlertCircle } from 'lucide-react';
import type { Patient } from '../../../types';
import type { SickLeaveData } from '../../../contexts/ConsultationContext';
import { SickLeavePrintDocument, type SickLeavePrintData } from '../../../components/print/MedicalDocuments';

interface Props {
    data: SickLeaveData | null;
    onChange: (val: SickLeaveData | null) => void;
    patient?: Patient | null;
    doctorName?: string;
    clinicName?: string;
    clinicAddress?: string;
    clinicPhone?: string;
    doctorRegNo?: string;
    diagnosis?: string;
    readOnly?: boolean;
}

function calcEndDate(start: string, days: number): string {
    if (!start || days < 1) return '';
    const d = new Date(start);
    d.setDate(d.getDate() + days - 1);
    return d.toISOString().slice(0, 10);
}

export default function SickLeaveTab({
    data,
    onChange,
    patient,
    doctorName = '註冊中醫師',
    clinicName = '',
    clinicAddress = '',
    clinicPhone = '',
    doctorRegNo = '',
    diagnosis = '',
    readOnly = false,
}: Props) {
    const [printData, setPrintData] = useState<SickLeavePrintData | null>(null);
    const [saved, setSaved] = useState(false);

    useEffect(() => {
        if (!printData) return;
        const handler = () => setPrintData(null);
        window.addEventListener('afterprint', handler);
        return () => window.removeEventListener('afterprint', handler);
    }, [printData]);

    const today = new Date().toISOString().slice(0, 10);
    const isIssued = data !== null;
    const current: SickLeaveData = data ?? { startDate: today, days: 1, endDate: calcEndDate(today, 1), reason: diagnosis, isHalfDay: false, halfDaySession: 'morning' };

    const update = (patch: Partial<SickLeaveData>) => {
        if (readOnly) return;
        const next = { ...current, ...patch };
        if (patch.startDate !== undefined || patch.days !== undefined) {
            next.endDate = calcEndDate(next.startDate, next.days);
        }
        onChange(next);
        setSaved(false);
    };

    const handleToggleHalfDay = () => {
        const newIsHalfDay = !current.isHalfDay;
        update({
            isHalfDay: newIsHalfDay,
            days: newIsHalfDay ? 0.5 : 1,
            halfDaySession: newIsHalfDay ? (current.halfDaySession || 'morning') : undefined,
        });
    };

    const handleToggleIssue = () => {
        if (readOnly) return;
        if (isIssued) {
            onChange(null);
            setSaved(false);
        } else {
            onChange({ startDate: today, days: 1, endDate: calcEndDate(today, 1), reason: diagnosis, isHalfDay: false, halfDaySession: 'morning' });
            setSaved(false);
        }
    };

    const handleSave = () => {
        setSaved(true);
        setTimeout(() => setSaved(false), 2500);
    };

    const formatDate = (iso: string) => {
        if (!iso) return '—';
        return new Date(iso).toLocaleDateString('zh-HK', { year: 'numeric', month: '2-digit', day: '2-digit' });
    };

    const handlePrint = () => {
        if (!current.startDate || current.days < 0.5) return;
        const patientId = patient?.hkid || patient?.idCardNumber || patient?.id || '';
        setPrintData({
            clinicName,
            clinicAddress,
            clinicPhone,
            patientName: patient?.name || '—',
            patientId,
            doctorName,
            doctorRegNo,
            examDate: formatDate(current.startDate),
            sickDays: current.days,
            startDate: formatDate(current.startDate),
            endDate: formatDate(current.endDate),
            diagnosis: current.reason || diagnosis || '',
            isHalfDay: current.isHalfDay || false,
            halfDaySession: current.halfDaySession || 'morning',
        });
    };

    return (
        <div className="flex flex-col h-full overflow-y-auto custom-scrollbar bg-theme-bg/30">
            <div className="p-4 space-y-4 max-w-2xl mx-auto w-full">
                <div className="flex items-center justify-between border-b border-theme-border pb-2">
                    <h3 className="text-base font-bold text-theme-text flex items-center gap-2">
                        <FileText size={16} className="text-theme-primary" /> 病假證明書
                    </h3>
                    <label className="flex items-center gap-2 cursor-pointer select-none">
                        <input
                            type="checkbox"
                            checked={isIssued}
                            onChange={handleToggleIssue}
                            disabled={readOnly}
                            className="w-4 h-4 rounded border-theme-border text-theme-primary focus:ring-theme-primary cursor-pointer disabled:opacity-50"
                        />
                        <span className="text-xs font-bold text-theme-text">開發病假</span>
                    </label>
                </div>

                {isIssued && (
                    <>
                        <div className="bg-theme-surface border border-theme-border rounded-lg p-4 space-y-4 shadow-sm">
                            <div className="grid grid-cols-2 gap-4">
                                <div className="flex flex-col gap-1.5">
                                    <label className="text-xs font-bold text-theme-text-muted flex items-center gap-1">
                                        <Calendar size={12} /> 病假起始日
                                    </label>
                                    <input
                                        type="date"
                                        value={current.startDate}
                                        onChange={e => update({ startDate: e.target.value })}
                                        disabled={readOnly}
                                        className="bg-theme-bg border border-theme-border rounded px-3 py-2 text-sm text-theme-text focus:border-theme-primary outline-none disabled:opacity-70"
                                    />
                                </div>
                                <div className="flex flex-col gap-1.5">
                                    {current.isHalfDay ? (
                                        <>
                                            <label className="text-xs font-bold text-theme-text-muted">半日時段</label>
                                            <div className="flex gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() => update({ halfDaySession: 'morning' })}
                                                    disabled={readOnly}
                                                    className={`flex-1 py-2 text-sm font-bold rounded transition-all ${current.halfDaySession === 'morning' ? 'bg-theme-primary text-white border border-theme-primary' : 'bg-theme-bg border border-theme-border text-theme-text hover:bg-theme-surface-alt'}`}
                                                >
                                                    上午
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => update({ halfDaySession: 'afternoon' })}
                                                    disabled={readOnly}
                                                    className={`flex-1 py-2 text-sm font-bold rounded transition-all ${current.halfDaySession === 'afternoon' ? 'bg-theme-primary text-white border border-theme-primary' : 'bg-theme-bg border border-theme-border text-theme-text hover:bg-theme-surface-alt'}`}
                                                >
                                                    下午
                                                </button>
                                            </div>
                                        </>
                                    ) : (
                                        <>
                                            <label className="text-xs font-bold text-theme-text-muted">病假天數</label>
                                            <input
                                                type="number"
                                                min="1"
                                                max="365"
                                                value={current.days}
                                                onChange={e => update({ days: Math.max(1, parseInt(e.target.value) || 1) })}
                                                disabled={readOnly}
                                                className="bg-theme-bg border border-theme-border rounded px-3 py-2 text-sm text-theme-text focus:border-theme-primary outline-none disabled:opacity-70"
                                            />
                                        </>
                                    )}
                                </div>
                                <div className="flex flex-col gap-1.5 justify-end">
                                    <label className="text-xs font-bold text-theme-text-muted">半日病假</label>
                                    <label className="flex items-center gap-2 cursor-pointer select-none py-2">
                                        <input
                                            type="checkbox"
                                            checked={current.isHalfDay || false}
                                            onChange={handleToggleHalfDay}
                                            disabled={readOnly}
                                            className="w-4 h-4 rounded border-theme-border text-theme-primary focus:ring-theme-primary cursor-pointer disabled:opacity-50"
                                        />
                                        <span className="text-xs font-bold text-theme-text">半日病假</span>
                                    </label>
                                </div>
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label className="text-xs font-bold text-theme-text-muted">病假原因 / 診斷</label>
                                <input
                                    type="text"
                                    value={current.reason}
                                    onChange={e => update({ reason: e.target.value })}
                                    disabled={readOnly}
                                    placeholder={diagnosis || '如：感冒、腰痛...'}
                                    className="bg-theme-bg border border-theme-border rounded px-3 py-2 text-sm text-theme-text focus:border-theme-primary outline-none disabled:opacity-70"
                                />
                                {diagnosis && current.reason !== diagnosis && (
                                    <button
                                        onClick={() => update({ reason: diagnosis })}
                                        disabled={readOnly}
                                        className="text-[10px] text-theme-primary font-bold self-start hover:underline disabled:opacity-40 disabled:pointer-events-none"
                                    >
                                        套用中醫診斷：{diagnosis}
                                    </button>
                                )}
                            </div>

                            <div className="bg-theme-primary/5 border border-theme-primary/20 rounded-lg p-3 flex items-center justify-between">
                                <div className="text-xs text-theme-text-muted">
                                    <span className="font-bold">病假期：</span>
                                    <span className="text-theme-text font-bold ml-1">{formatDate(current.startDate)}</span>
                                    {current.isHalfDay ? (
                                        <span className="text-theme-text font-bold ml-1">（{current.halfDaySession === 'morning' ? '上午' : '下午'}）半日</span>
                                    ) : (
                                        <>
                                            <span className="mx-1">至</span>
                                            <span className="text-theme-text font-bold">{formatDate(current.endDate)}</span>
                                        </>
                                    )}
                                </div>
                                <div className="text-2xl font-black text-theme-primary">
                                    {current.isHalfDay ? '半日' : `${current.days} 天`}
                                </div>
                            </div>
                        </div>

                        <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 flex items-start gap-2">
                            <AlertCircle size={16} className="text-amber-600 shrink-0 mt-0.5" />
                            <p className="text-xs text-amber-800 font-medium">
                                病假資料會隨病歷儲存至資料庫，並可列印正式病假證明書。列印前請確認病患身分證號碼已填寫。
                            </p>
                        </div>

                        <div className="flex gap-3">
                            <button
                                type="button"
                                onClick={handleSave}
                                className="flex-1 py-3 bg-theme-surface border border-theme-primary text-theme-primary font-bold text-sm rounded-lg flex items-center justify-center gap-2 hover:bg-theme-primary/5 transition-all shadow-sm"
                            >
                                {saved ? <><CheckCircle2 size={18} /> 已儲存</> : <><Save size={18} /> 儲存病假資料</>}
                            </button>
                            <button
                                type="button"
                                onClick={handlePrint}
                                disabled={!current.startDate || current.days < 0.5}
                                className="flex-1 py-3 bg-theme-primary text-white font-bold text-sm rounded-lg flex items-center justify-center gap-2 hover:bg-theme-primary/90 transition-all disabled:opacity-50 shadow-sm"
                            >
                                <Printer size={18} /> 預覽及列印
                            </button>
                        </div>
                    </>
                )}

                {!isIssued && (
                    <div className="bg-theme-surface border border-dashed border-theme-border rounded-lg p-8 text-center">
                        <FileText size={48} className="text-theme-text-muted opacity-30 mx-auto mb-3" />
                        <p className="text-sm font-bold text-theme-text-muted">尚未開發病假</p>
                        <p className="text-xs text-theme-text-muted mt-1">勾選上方「開發病假」即可填寫病假資料</p>
                    </div>
                )}
            </div>

            {printData && (
                <div className="fixed inset-0 z-[100] bg-black/80 print:bg-transparent print:static backdrop-blur-md print:backdrop-blur-none flex flex-col items-center justify-center p-4 animate-fade-in">
                    <div className="w-full max-w-[210mm] flex justify-end mb-4 print:hidden">
                        <button onClick={() => setPrintData(null)} className="text-white hover:text-stone-300">
                            <X size={24} />
                        </button>
                    </div>
                    <div className="bg-white text-black w-full max-w-[210mm] shadow-2xl print-sickleave-document print:shadow-none overflow-y-auto max-h-[70vh] print:max-h-none print:overflow-visible">
                        <SickLeavePrintDocument data={printData} />
                    </div>
                    <button
                        type="button"
                        onClick={() => window.print()}
                        className="w-full max-w-[210mm] mt-6 py-4 bg-white text-black font-bold text-lg rounded-sm flex justify-center items-center gap-2 hover:bg-stone-100 transition-all print:hidden"
                    >
                        <Printer size={20} /> 立即列印病假紙
                    </button>
                </div>
            )}
        </div>
    );
}
