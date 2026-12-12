import React, { useState, useCallback, useRef, useEffect } from 'react';
import { Pill, Syringe, Activity, Image as ImageIcon, CreditCard, Plus, Trash2, CheckCircle2, FileText, FilePlus, Tag, DollarSign, Percent } from 'lucide-react';
import PrescriptionGrid, { Formula } from './PrescriptionGrid';
import SickLeaveTab from './SickLeaveTab';
import MedicalDocsTab from './MedicalDocsTab';
import type { Patient } from '../../../types';
import type { SickLeaveData, MedicalDocumentsData } from '../../../contexts/ConsultationContext';

export interface Acupoint { id: string; meridian: string; acupoint: string; method: string; location: string; }
export interface BillingItemRow { id: string; name: string; price: number; active: boolean; qty: number; editableQty: boolean; }

interface TreatmentTabsProps {
    formulas: Formula[];
    onFormulasChange: (formulas: Formula[]) => void;
    advice: string;
    onAdviceChange: (val: string) => void;
    contraindications: string;
    onContraindicationsChange: (val: string) => void;
    incomingHerb: string;
    onHerbAdded: () => void;

    acupoints: Acupoint[];
    onAcupointsChange: (val: Acupoint[]) => void;
    otherTreatments: string;
    onOtherTreatmentsChange: (val: string) => void;
    billingItems: BillingItemRow[];
    onBillingItemsChange: (val: BillingItemRow[]) => void;
    discount: { type: 'fixed' | 'percentage'; value: number };
    onDiscountChange: (val: { type: 'fixed' | 'percentage'; value: number }) => void;

    sickLeave: SickLeaveData | null;
    onSickLeaveChange: (val: SickLeaveData | null) => void;
    medicalDocuments: MedicalDocumentsData | null;
    onMedicalDocumentsChange: (val: MedicalDocumentsData | null) => void;

    highlightPrescription?: boolean;
    patient?: Patient | null;
    diagnosis?: string;
    doctorName?: string;
    clinicName?: string;
    clinicAddress?: string;
    clinicPhone?: string;
    doctorRegNo?: string;
    clinicId?: string;
    readOnly?: boolean;
    onPreviewPrescription?: () => void;
}

const METHODS = ['補', '瀉', '平', '放血', '艾灸'];
const LOCATIONS = ['-','左', '右', '雙'];

const TreatmentTabs: React.FC<TreatmentTabsProps> = ({
    formulas,
    onFormulasChange,
    advice,
    onAdviceChange,
    contraindications,
    onContraindicationsChange,
    incomingHerb,
    onHerbAdded,

    acupoints,
    onAcupointsChange,
    otherTreatments,
    onOtherTreatmentsChange,
    billingItems,
    onBillingItemsChange,
    discount,
    onDiscountChange,

    sickLeave,
    onSickLeaveChange,
    medicalDocuments,
    onMedicalDocumentsChange,

    highlightPrescription,
    patient,
    diagnosis,
    doctorName,
    clinicName,
    clinicAddress,
    clinicPhone,
    doctorRegNo,
    clinicId,
    readOnly = false,
    onPreviewPrescription,
}) => {
    const [activeTab, setActiveTab] = useState<'prescription' | 'acupuncture' | 'other' | 'images' | 'sickleave' | 'medicaldocs' | 'billing'>('prescription');

    const updateAcupoint = (id: string, field: string, value: string) => { if (readOnly) return; onAcupointsChange(acupoints.map(a => a.id === id ? { ...a, [field]: value } : a)); };
    const removeAcupoint = (id: string) => {
        if (readOnly) return;
        const newAcupoints = acupoints.filter(a => a.id !== id);
        onAcupointsChange(newAcupoints.length > 0 ? newAcupoints : [{ id: Date.now().toString(), meridian: '', acupoint: '', method: '平', location: '雙' }]);
    };

    const billingItemsRef = useRef(billingItems);
    billingItemsRef.current = billingItems;
    const onBillingItemsChangeRef = useRef(onBillingItemsChange);
    onBillingItemsChangeRef.current = onBillingItemsChange;

    const handleTotalDaysChange = useCallback((totalDays: number) => {
        const days = Math.max(1, totalDays);
        onBillingItemsChangeRef.current(
            billingItemsRef.current.map(item =>
                item.name === '中藥' ? { ...item, qty: days } : item
            )
        );
    }, []);

    const formulaTotalDays = formulas.reduce((sum, f) => sum + (Number(f.days) || 0), 0);
    useEffect(() => {
        const days = Math.max(1, formulaTotalDays);
        onBillingItemsChangeRef.current(
            billingItemsRef.current.map(item =>
                item.name === '中藥' ? { ...item, qty: days } : item
            )
        );
    }, [formulaTotalDays]);

    const toggleBillingItem = (id: string) => {
        if (readOnly) return;
        onBillingItemsChange(billingItems.map(item => item.id === id ? { ...item, active: !item.active } : item));
    };
    const updateBillingQty = (id: string, qty: number) => {
        if (readOnly) return;
        if (qty < 1) return;
        onBillingItemsChange(billingItems.map(item => item.id === id ? { ...item, qty } : item));
    };
    const updateBillingPrice = (id: string, price: number) => {
        if (readOnly) return;
        if (price < 0) return;
        onBillingItemsChange(billingItems.map(item => item.id === id ? { ...item, price } : item));
    };

    const totalAmount = billingItems.reduce((sum, item) => item.active ? sum + (item.price * item.qty) : sum, 0);
    const discountAmount = discount.type === 'percentage'
        ? totalAmount * (discount.value / 100)
        : discount.value;
    const estimatedTotal = Math.max(0, totalAmount - discountAmount);

    const [customName, setCustomName] = useState('');
    const [customPrice, setCustomPrice] = useState('');
    const [customQty, setCustomQty] = useState('1');

    const handleAddCustomBillingItem = () => {
        if (readOnly) return;
        const name = customName.trim();
        if (!name) return;
        const price = parseFloat(customPrice) || 0;
        const qty = Math.max(1, parseInt(customQty) || 1);
        const newItem: BillingItemRow = {
            id: `custom_${Date.now()}`,
            name,
            price,
            active: true,
            qty,
            editableQty: true,
        };
        onBillingItemsChange([...billingItems, newItem]);
        setCustomName('');
        setCustomPrice('');
        setCustomQty('1');
    };

    const handleRemoveBillingItem = (id: string) => {
        if (readOnly) return;
        onBillingItemsChange(billingItems.filter(item => item.id !== id));
    };

  // 👇 ===== 新增以下這段 ===== 👇
    const newAcupointIdRef = useRef<string | null>(null);

    const handleAddAcupoint = () => {
        if (readOnly) return;
        const newId = Date.now().toString();
        newAcupointIdRef.current = newId;
        onAcupointsChange([
            ...acupoints, 
            { id: newId, meridian: '', acupoint: '', method: '平', location: '-' }
        ]);
    };

    const handleAcupointKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            handleAddAcupoint();
        }
    };
    // 👆 ===== 新增到這裡 ===== 👆
  
    return (
        <div className="flex-1 flex flex-row bg-theme-surface border border-theme-border rounded-sm overflow-hidden shadow-sm min-h-[400px] transition-all duration-300">
            {/* Collapsible Left Mini-Sidebar */}
            <div className="group/sidebar flex flex-col bg-theme-bg/30 border-r border-theme-border w-12 hover:w-36 transition-all duration-250 overflow-hidden shrink-0 z-10">
                <div className="flex flex-col gap-1 p-1.5 flex-1">
                    {[
                        { id: 'prescription', label: '處方', icon: Pill },
                        { id: 'acupuncture', label: '針灸', icon: Syringe },
                        { id: 'other', label: '其他治療', icon: Activity },
                        { id: 'images', label: '圖片記錄', icon: ImageIcon },
                        { id: 'sickleave', label: '病假', icon: FileText },
                        { id: 'medicaldocs', label: '醫療文件', icon: FilePlus },
                        { id: 'billing', label: '收費', icon: CreditCard },
                    ].map(tab => (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id as any)}
                            className={`flex items-center gap-3 px-2 py-3 rounded text-sm font-bold transition-all w-full overflow-hidden whitespace-nowrap
                  ${activeTab === tab.id ? 'text-theme-primary bg-theme-primary/10' : 'text-theme-text-muted hover:text-theme-text hover:bg-theme-bg'}`}
                            title={tab.label}
                        >
                            <tab.icon size={16} className="shrink-0" />
                            <span className="opacity-0 group-hover/sidebar:opacity-100 transition-opacity duration-250 select-none">
                                {tab.label}
                            </span>
                        </button>
                    ))}
                </div>
            </div>

            <div className="flex-1 overflow-hidden flex flex-col relative bg-theme-surface">
                {activeTab === 'prescription' && (
                    <PrescriptionGrid
                        formulas={formulas}
                        onChange={onFormulasChange}
                        advice={advice}
                        onAdviceChange={onAdviceChange}
                        contraindications={contraindications}
                        onContraindicationsChange={onContraindicationsChange}
                        incomingHerb={incomingHerb}
                        onHerbAdded={onHerbAdded}
                        onTotalDaysChange={handleTotalDaysChange}
                        highlight={highlightPrescription}
                        clinicId={clinicId}
                        readOnly={readOnly}
                        onPreviewPrescription={onPreviewPrescription}
                    />
                )}

                {activeTab === 'acupuncture' && (
                    <div className="flex flex-col h-full relative">
                        <div className="flex gap-2 px-4 py-2 bg-theme-bg text-xs font-bold text-theme-primary border-b border-theme-border">
                            <div className="flex-[2] min-w-[100px]">經絡 (Meridian)</div><div className="flex-[2] min-w-[100px]">穴位 (Acupoint)</div><div className="w-[80px]">方法</div><div className="w-[80px]">位置</div><div className="w-[35px]"></div>
                        </div>
                        <div className="flex-1 overflow-y-auto p-2 space-y-1 custom-scrollbar">
                            {acupoints.map((a) => (
                                <div key={a.id} className="flex gap-2 items-center p-1 rounded-lg hover:bg-theme-bg">
                                    <input 
                                        type="text" 
                                        className="flex-[2] min-w-[100px] bg-theme-surface border border-theme-border rounded px-2 py-1 text-sm text-theme-text focus:border-theme-primary outline-none disabled:opacity-70" 
                                        placeholder="經絡..." 
                                        value={a.meridian} 
                                        onChange={(e) => updateAcupoint(a.id, 'meridian', e.target.value)} 
                                        onKeyDown={handleAcupointKeyDown}
                                        disabled={readOnly}
                                        
                                    />
                                    <input 
                                        type="text" 
                                        className="flex-[2] min-w-[100px] bg-theme-surface border border-theme-border rounded px-2 py-1 text-sm text-theme-text focus:border-theme-primary outline-none disabled:opacity-70" 
                                        placeholder="穴位..." 
                                        value={a.acupoint} 
                                        onChange={(e) => updateAcupoint(a.id, 'acupoint', e.target.value)} 
                                        onKeyDown={handleAcupointKeyDown}
                                        disabled={readOnly}
                                      ref={el => { if (el && newAcupointIdRef.current === a.id) { el.focus(); newAcupointIdRef.current = null; } }}
                                    />
                                    <select 
                                        className="w-[80px] shrink-0 bg-theme-surface border border-theme-border rounded px-2 py-1 text-sm text-theme-text focus:border-theme-primary outline-none disabled:opacity-70" 
                                        value={a.method} 
                                        onChange={(e) => updateAcupoint(a.id, 'method', e.target.value)}
                                        onKeyDown={handleAcupointKeyDown}
                                        disabled={readOnly}
                                    >
                                        {METHODS.map(m => <option key={m} value={m}>{m}</option>)}
                                    </select>
                                    <select 
                                        className="w-[80px] shrink-0 bg-theme-surface border border-theme-border rounded px-2 py-1 text-sm text-theme-text focus:border-theme-primary outline-none disabled:opacity-70" 
                                        value={a.location} 
                                        onChange={(e) => updateAcupoint(a.id, 'location', e.target.value)}
                                        onKeyDown={handleAcupointKeyDown}
                                        disabled={readOnly}
                                    >
                                        {LOCATIONS.map(l => <option key={l} value={l}>{l}</option>)}
                                    </select>
                                    <button onClick={() => removeAcupoint(a.id)} disabled={readOnly} className="w-[35px] shrink-0 text-theme-text-muted hover:text-red-600 hover:bg-red-50 p-1 rounded flex justify-center disabled:opacity-40 disabled:pointer-events-none">
                                        <Trash2 size={14} />
                                    </button>
                                </div>
                            ))}
                            <button onClick={() => onAcupointsChange([...acupoints, { id: Date.now().toString(), meridian: '', acupoint: '', method: '平', location: '-' }])} disabled={readOnly} className="mt-2 text-theme-primary hover:bg-theme-primary/10 text-xs flex items-center gap-1 px-3 py-1.5 rounded-sm border border-dashed border-theme-primary/40 w-full justify-center font-bold disabled:opacity-40 disabled:pointer-events-none">
                                <Plus size={14} /> 新增穴位
                            </button>
                        </div>
                    </div>
                )}

                {activeTab === 'other' && (
                    <div className="p-4 h-full flex flex-col">
                        <label className="text-xs font-bold text-theme-text-muted mb-2 block">臨床筆記與理療紀錄</label>
                        <textarea
                            value={otherTreatments}
                            onChange={(e) => onOtherTreatmentsChange(e.target.value)}
                            className="flex-1 text-sm p-4 resize-none bg-theme-bg border border-theme-border rounded-md text-theme-text focus:border-theme-primary outline-none"
                            placeholder="輸入細節..."
                        />
                    </div>
                )}

                {activeTab === 'billing' && (
                    <div className="p-4 pb-20 h-full flex flex-col bg-theme-bg overflow-y-auto custom-scrollbar">
                        <div className="mb-4 pb-3 border-b border-theme-border flex justify-between items-end">
                            <div>
                                <h3 className="text-base font-bold text-theme-text flex items-center gap-2 mb-1">
                                    <CreditCard className="text-theme-primary" size={16} /> 醫囑收費項目勾選
                                </h3>
                                <p className="text-theme-text-muted text-xs">中藥收費依處方天數自動計算（每日 $80）。其他項目可自行勾選。</p>
                            </div>
                            <div className="text-right">
                                <div className="text-theme-text-muted text-[10px] font-bold mb-0.5">預估總計</div>
                                <div className="text-2xl font-bold text-theme-primary leading-none">${estimatedTotal.toFixed(0)}</div>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {billingItems.map(item => (
                                <div key={item.id} onClick={() => toggleBillingItem(item.id)} className={`flex items-center justify-between p-3 rounded-sm border transition-all cursor-pointer select-none ${item.active ? 'bg-theme-surface border-theme-primary shadow-sm' : 'bg-theme-surface border-theme-border hover:border-theme-text-muted/50'}`}>
                                    <div className="flex items-center gap-2.5">
                                        <div className={`rounded-full flex items-center justify-center transition-colors ${item.active ? 'text-theme-primary' : 'text-theme-text-muted/30'}`}>
                                            <CheckCircle2 size={20} />
                                        </div>
                                        <div>
                                            <div className={`text-sm font-bold ${item.active ? 'text-theme-primary' : 'text-theme-text'}`}>{item.name}</div>
                                            <div className="flex items-center gap-1 text-theme-text-muted text-[10px] font-medium">
                                                <span>$</span>
                                                <input
                                                    type="number"
                                                    min="0"
                                                    className="w-12 bg-transparent border-b border-dashed border-theme-border focus:border-theme-primary text-theme-text font-bold text-[10px] outline-none text-center disabled:opacity-70"
                                                    value={item.price}
                                                    onClick={e => e.stopPropagation()}
                                                    onChange={(e) => updateBillingPrice(item.id, parseFloat(e.target.value) || 0)}
                                                    disabled={readOnly}
                                                />
                                                <span>/ {item.name === '中藥' ? '日' : '次'}</span>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2" onClick={e => e.stopPropagation()}>
                                        {item.name === '中藥' && item.active && (
                                            <div className="flex items-center gap-1.5 bg-theme-bg rounded p-1 border border-theme-border">
                                                <span className="text-theme-text-muted text-[10px] pl-1 font-bold">天數:</span>
                                                <span className="w-8 text-center text-theme-text font-bold text-xs">{item.qty}</span>
                                            </div>
                                        )}
                                        {item.editableQty && item.name !== '中藥' && item.active && (
                                            <div className="flex items-center gap-1.5 bg-theme-bg rounded p-1 border border-theme-border">
                                                <span className="text-theme-text-muted text-[10px] pl-1 font-bold">數量:</span>
                                                <input type="number" min="1" className="w-8 bg-transparent text-center text-theme-text font-bold text-xs focus:outline-none disabled:opacity-70" value={item.qty} onChange={(e) => updateBillingQty(item.id, parseInt(e.target.value) || 1)} disabled={readOnly} />
                                            </div>
                                        )}
                                        <div className={`font-mono font-bold text-base w-12 text-right ${item.active ? 'text-theme-text' : 'text-theme-text-muted'}`}>
                                            ${item.price * (item.active ? item.qty : 1)}
                                        </div>
                                        {item.id.startsWith('custom_') && (
                                            <button onClick={() => handleRemoveBillingItem(item.id)} disabled={readOnly} className="p-1 text-theme-text-muted hover:text-red-600 hover:bg-red-50 rounded transition-colors disabled:opacity-40 disabled:pointer-events-none" title="刪除">
                                                <Trash2 size={14} />
                                            </button>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>

                        {/* ─── 折扣設定 ─────────────────────────────── */}
                        <div className="mt-4 bg-theme-surface border border-theme-border rounded-lg p-4 space-y-3">
                            <div className="flex items-center justify-between">
                                <h4 className="text-xs font-bold text-theme-text-muted uppercase tracking-wider flex items-center gap-1.5">
                                    <Tag size={12} /> 折扣
                                </h4>
                                <span className={'font-mono font-black text-sm ' + (discountAmount > 0 ? 'text-emerald-600' : 'text-theme-text-muted')}>
                                    {discountAmount > 0 ? '- ' + String.fromCharCode(36) + discountAmount.toFixed(0) : String.fromCharCode(36) + '0'}
                                </span>
                            </div>
                            <div className="flex items-center gap-3">
                                <div className="flex rounded-sm border border-theme-border overflow-hidden shrink-0">
                                    <button
                                        onClick={() => onDiscountChange({ ...discount, type: 'percentage' })}
                                        disabled={readOnly}
                                        className={'flex items-center gap-1 px-3 py-2 text-xs font-bold transition-all disabled:opacity-40 disabled:pointer-events-none ' + (discount.type === 'percentage' ? 'bg-theme-primary text-white' : 'bg-theme-bg text-theme-text-muted hover:bg-theme-surface-alt')}
                                    >
                                        <Percent size={12} /> %
                                    </button>
                                    <button
                                        onClick={() => onDiscountChange({ ...discount, type: 'fixed' })}
                                        disabled={readOnly}
                                        className={'flex items-center gap-1 px-3 py-2 text-xs font-bold transition-all disabled:opacity-40 disabled:pointer-events-none ' + (discount.type === 'fixed' ? 'bg-theme-primary text-white' : 'bg-theme-bg text-theme-text-muted hover:bg-theme-surface-alt')}
                                    >
                                        <DollarSign size={12} /> $
                                    </button>
                                </div>
                                <input
                                    type="number"
                                    min="0"
                                    className="flex-1 text-sm font-mono font-bold text-right bg-theme-bg border border-theme-border rounded-sm px-3 py-2 focus:border-theme-primary outline-none disabled:opacity-70"
                                    value={discount.value || ''}
                                    onChange={e => onDiscountChange({ ...discount, value: parseFloat(e.target.value) || 0 })}
                                    placeholder="0"
                                    disabled={readOnly}
                                />
                                <span className="text-xs font-bold text-theme-text-muted shrink-0">
                                    {discount.type === 'percentage' ? '％ 折扣' : '元 折扣'}
                                </span>
                            </div>
                            {discount.type === 'percentage' && discount.value > 100 && (
                                <p className="text-[10px] font-bold text-red-500">百分比不可超過 100%</p>
                            )}
                            <div className="pt-2 border-t border-dashed border-theme-border space-y-1.5">
                                <div className="flex items-center justify-between text-xs">
                                    <span className="font-bold text-theme-text-muted">小計</span>
                                    <span className="font-mono font-bold text-theme-text">{String.fromCharCode(36) + totalAmount.toFixed(0)}</span>
                                </div>
                                <div className="flex items-center justify-between text-xs">
                                    <span className="font-bold text-theme-text-muted">折扣金額</span>
                                    <span className={'font-mono font-bold ' + (discountAmount > 0 ? 'text-emerald-600' : 'text-theme-text-muted')}>{'- ' + String.fromCharCode(36) + discountAmount.toFixed(0)}</span>
                                </div>
                                <div className="flex items-center justify-between text-sm pt-1 border-t border-theme-border">
                                    <span className="font-black text-theme-text">預估總額</span>
                                    <span className="font-mono font-black text-theme-primary">{String.fromCharCode(36) + estimatedTotal.toFixed(0)}</span>
                                </div>
                            </div>
                        </div>

                        <div className="mt-4 pt-3 border-t border-dashed border-theme-border">
                            <div className="flex items-center gap-2 mb-2">
                                <Plus size={14} className="text-theme-primary" />
                                <span className="text-xs font-bold text-theme-text-muted">新增自訂收費項目</span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                                <input
                                    type="text"
                                    value={customName}
                                    onChange={e => setCustomName(e.target.value)}
                                    onKeyDown={e => { if (e.key === 'Enter') handleAddCustomBillingItem(); }}
                                    placeholder="項目名稱..."
                                    disabled={readOnly}
                                    className="flex-1 min-w-[140px] bg-theme-surface border border-theme-border rounded-sm px-3 py-2 text-sm font-bold text-theme-text focus:border-theme-primary outline-none disabled:opacity-70"
                                />
                                <input
                                    type="number"
                                    value={customPrice}
                                    onChange={e => setCustomPrice(e.target.value)}
                                    onKeyDown={e => { if (e.key === 'Enter') handleAddCustomBillingItem(); }}
                                    placeholder="價錢"
                                    disabled={readOnly}
                                    className="w-24 bg-theme-surface border border-theme-border rounded-sm px-3 py-2 text-sm font-bold text-theme-text font-mono text-right focus:border-theme-primary outline-none disabled:opacity-70"
                                />
                                <input
                                    type="number"
                                    min="1"
                                    value={customQty}
                                    onChange={e => setCustomQty(e.target.value)}
                                    onKeyDown={e => { if (e.key === 'Enter') handleAddCustomBillingItem(); }}
                                    placeholder="數量"
                                    disabled={readOnly}
                                    className="w-20 bg-theme-surface border border-theme-border rounded-sm px-3 py-2 text-sm font-bold text-theme-text font-mono text-center focus:border-theme-primary outline-none disabled:opacity-70"
                                />
                                <button
                                    onClick={handleAddCustomBillingItem}
                                    disabled={!customName.trim() || readOnly}
                                    className="flex items-center gap-1.5 px-4 py-2 text-sm font-bold text-white bg-theme-primary hover:bg-theme-primary/90 rounded-sm transition-all disabled:opacity-50"
                                >
                                    <Plus size={14} /> 新增
                                </button>
                            </div>
                        </div>
                    </div>
                )}
                {activeTab === 'images' && <div className="p-4 h-full flex items-center justify-center text-theme-text-muted">圖片記錄區保留</div>}

                {activeTab === 'sickleave' && (
                    <SickLeaveTab
                        data={sickLeave}
                        onChange={onSickLeaveChange}
                        patient={patient}
                        doctorName={doctorName}
                        clinicName={clinicName}
                        clinicAddress={clinicAddress}
                        clinicPhone={clinicPhone}
                        doctorRegNo={doctorRegNo}
                        diagnosis={diagnosis}
                    />
                )}

                {activeTab === 'medicaldocs' && (
                    <MedicalDocsTab
                        data={medicalDocuments}
                        onChange={onMedicalDocumentsChange}
                        patient={patient}
                        doctorName={doctorName}
                        clinicName={clinicName}
                    />
                )}
            </div>
        </div>
    );
};

export default TreatmentTabs;
