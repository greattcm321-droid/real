import { useState, useEffect } from 'react';
import {
    Search, Receipt, CreditCard, Printer, CheckCircle2, X, Clock, Plus,
    Loader2, BadgeCheck, DollarSign, FileText,
    Wallet, Banknote, Smartphone, Trash2, Gift, Pill, Tag, Percent
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useClinicStore } from '../../contexts/ClinicContext';
import { useRealtime } from '../../hooks/useRealtime';
import { appointmentService } from '../../services/appointmentService';
import { consultationService } from '../../services/consultationService';
import { patientService } from '../../services/patientService';
import { supabase } from '../../config/supabase';
import { clinicServiceService } from '../../services/clinicServiceService';
import type { ClinicService } from '../../types';
import type { Appointment, Patient, PaymentDetails, ServiceCategory, BillingLineItem } from '../../types';
import {
    ReceiptPrintDocument, SickLeavePrintDocument,
    type ReceiptPrintData, type SickLeavePrintData,
} from '../../components/print/MedicalDocuments';

// ─── 名稱 → 標準 Category 映射 ────────────────────────────────────────────────
function getCategory(name: string): ServiceCategory {
    const n = name.toLowerCase();
    if (n.includes('診金') || n.includes('諮詢') || n.includes('consultation')) return 'consultation';
    if (n.includes('藥費') || n.includes('中藥') || n.includes('濃縮顆粒') ||
        n.includes('草藥') || n.includes('藥')   || n.includes('herb'))          return 'herbs';
    if (n.includes('針灸') || n.includes('針')   || n.includes('acupuncture'))     return 'acupuncture';
    if (n.includes('推拿') || n.includes('按摩') || n.includes('tuina'))           return 'tuina';
    if (n.includes('正骨') || n.includes('整脊') || n.includes('bone_setting'))    return 'bone_setting';
    if (n.includes('跌打') || n.includes('敷藥') || n.includes('traumatology'))   return 'traumatology';
    return 'other';
}

const CATEGORY_LABELS: Record<string, string> = {
    consultation: '診金',
    herbs: '藥費',
    acupuncture: '針灸',
    tuina: '推拿',
    bone_setting: '正骨',
    traumatology: '跌打',
    other: '其他',
};

function safeParse(data: any): any {
    if (!data) return null;
    if (typeof data === 'object') return data;
    if (typeof data === 'string') { try { return JSON.parse(data) } catch { return null } }
    return null;
}

export default function NurseBilling() {
    const { activeClinicId } = useAuth();
    const { clinic } = useClinicStore();
    const clinicId = activeClinicId;

    const { data: allAppointments, loading, refresh } = useRealtime<Appointment>('appointments', clinicId);
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [selectedConsultation, setSelectedConsultation] = useState<any>(null);
    const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);
    const [fetchingData, setFetchingData] = useState(false);
    const [consultDoctorName, setConsultDoctorName] = useState('醫師');
    const [consultDoctorRegNo, setConsultDoctorRegNo] = useState('');

    const [editableBilling, setEditableBilling] = useState<BillingLineItem[]>([]);
    const [paymentMethod, setPaymentMethod] = useState<'cash' | 'credit' | 'alipay' | 'payme' | 'voucher' | 'mixed'>('cash');

    // 拆分付款
    const [splitCash, setSplitCash] = useState<number>(0);
    const [splitCard, setSplitCard] = useState<number>(0);
    const [splitAlipay, setSplitAlipay] = useState<number>(0);
    const [splitPayMe, setSplitPayMe] = useState<number>(0);
    const [splitVoucher, setSplitVoucher] = useState<number>(0);
    const [splitVoucherTransactionNo, setSplitVoucherTransactionNo] = useState('');

    // 現金實收與找零
    const [cashReceived, setCashReceived] = useState<number>(0);

    // 免診金
    const [waiveConsultation, setWaiveConsultation] = useState(false);

    // 醫療券
    const [voucherClaimAmount, setVoucherClaimAmount] = useState<number>(0);
    const [voucherTransactionNo, setVoucherTransactionNo] = useState('');

    // 各付款方式實收金額與交易編號
    const [creditReceived, setCreditReceived] = useState<number>(0);
    const [creditTransactionNo, setCreditTransactionNo] = useState('');
    const [alipayReceived, setAlipayReceived] = useState<number>(0);
    const [alipayTransactionNo, setAlipayTransactionNo] = useState('');
    const [paymeReceived, setPaymeReceived] = useState<number>(0);
    const [paymeTransactionNo, setPaymeTransactionNo] = useState('');
    const [submittingPayment, setSubmittingPayment] = useState(false);

    // 附加費
    const [brewingFee, setBrewingFee] = useState<number>(0);

    // 折扣
    const [discountType, setDiscountType] = useState<'percentage' | 'fixed'>('fixed');
    const [discountValue, setDiscountValue] = useState<number>(0);

    const [standardServices, setStandardServices] = useState<ClinicService[]>([]);

    // 列印
    const [receiptData, setReceiptData] = useState<ReceiptPrintData | null>(null);
    const [sickLeaveData, setSickLeaveData] = useState<SickLeavePrintData | null>(null);

    useEffect(() => {
        if (!receiptData && !sickLeaveData) return
        const handler = () => { setReceiptData(null); setSickLeaveData(null); }
        window.addEventListener('afterprint', handler)
        return () => window.removeEventListener('afterprint', handler)
    }, [receiptData, sickLeaveData]);

    useEffect(() => {
        if (!clinicId) return;
        clinicServiceService.getActive(clinicId)
            .then(data => setStandardServices(data))
            .catch(err => console.error("載入標準收費項目失敗:", err));
    }, [clinicId]);

    const today = new Date();

    const queue = allAppointments.filter(a => {
        const d = new Date(a.scheduledAt);
        return (
            d.toDateString() === today.toDateString() &&
            a.status === 'completed' &&
            (searchQuery ? a.patientName?.includes(searchQuery) : true)
        );
    }).sort((a, b) => new Date(a.scheduledAt as string).getTime() - new Date(b.scheduledAt as string).getTime());

    const selectedAppointment = queue.find(a => a.id === selectedId);

    useEffect(() => {
        if (!selectedAppointment?.id) {
            setSelectedConsultation(null);
            setSelectedPatient(null);
            setEditableBilling([]);
            setConsultDoctorName('醫師');
            setConsultDoctorRegNo('');
            return;
        }

        const fetchData = async () => {
            setFetchingData(true);
            try {
                const [rawCon, pat] = await Promise.all([
                    consultationService.getByAppointment(selectedAppointment.id!),
                    patientService.getById(selectedAppointment.patientId)
                ]);

                const con = {
                    ...rawCon,
                    prescription: safeParse(rawCon?.prescription),
                    acupuncture: safeParse(rawCon?.acupuncture),
                    billing: safeParse(rawCon?.billing),
                    sickLeave: safeParse(rawCon?.sickLeave),
                };

                setSelectedConsultation(con);
                setSelectedPatient(pat);

                // 取得應診醫師姓名及註冊編號
                if (rawCon?.doctorId) {
                    const { data: docData } = await supabase
                        .from('users')
                        .select('*')
                        .eq('id', rawCon.doctorId)
                        .maybeSingle();
                    if (docData?.name) setConsultDoctorName(docData.name);
                    if ((docData as any)?.reg_no) setConsultDoctorRegNo((docData as any).reg_no);
                }

                const existingBilling = Array.isArray(con?.billing) ? con.billing : [];
                const savedDiscount = safeParse(con?.discount) || { type: 'fixed', value: 0 };
                if ((savedDiscount.type === 'percentage' || savedDiscount.type === 'fixed') && Number(savedDiscount.value) > 0) {
                    setDiscountType(savedDiscount.type);
                    setDiscountValue(Number(savedDiscount.value) || 0);
                } else {
                    setDiscountType('fixed');
                    setDiscountValue(0);
                }
                const mkItem = (name: string, price: number, qty: number, unit = '次'): BillingLineItem => ({
                    name, category: getCategory(name), price, qty, subtotal: price * qty, unit,
                });

                let totalDays = Number(con?.prescription?.totalDays) || 0;
                const formulas = con?.prescription?.formulas;
                if (totalDays === 0 && Array.isArray(formulas)) {
                    totalDays = formulas.reduce((acc: number, f: any) => acc + (Number(f?.days) || 0), 0);
                }
                const hasPrescriptionData = totalDays > 0 || (Array.isArray(formulas) && formulas.length > 0);
                const acupunctureItems = con?.acupuncture;
                const hasAcupointData = Array.isArray(acupunctureItems) && acupunctureItems.length > 0;

                const generatedBilling: BillingLineItem[] = [];
                const handledNames = new Set<string>();

                for (const item of existingBilling) {
                    const itemName = item?.name || '';
                    const price = Number(item.price) || 0;
                    const savedQty = Number(item.qty) || 1;

                    if (itemName.includes('藥')) {
                        const herbQty = totalDays > 0 ? totalDays : savedQty;
                        generatedBilling.push(mkItem(itemName, price, herbQty, '天'));
                    } else if (itemName.includes('針')) {
                        generatedBilling.push(mkItem(itemName, price, savedQty, '次'));
                    } else {
                        generatedBilling.push(mkItem(itemName, price, savedQty, item.unit || '次'));
                    }
                    handledNames.add(itemName);
                }

                if (hasAcupointData && !Array.from(handledNames).some(n => n.includes('針'))) {
                    generatedBilling.push(mkItem('針灸治療', 270, 1, '次'));
                }
                if (hasPrescriptionData && !Array.from(handledNames).some(n => n.includes('藥'))) {
                    generatedBilling.push(mkItem('藥費', 80, totalDays > 0 ? totalDays : 1, '天'));
                }

                setEditableBilling(generatedBilling);
                setVoucherClaimAmount(0);
                setVoucherTransactionNo('');
                setPaymentMethod(pat?.voucherEligible ? 'voucher' : 'cash');
                setWaiveConsultation(false);
                setBrewingFee(0);
                setCashReceived(0);
                setCreditReceived(0); setCreditTransactionNo('');
                setAlipayReceived(0); setAlipayTransactionNo('');
                setPaymeReceived(0); setPaymeTransactionNo('');
                setSplitCash(0); setSplitCard(0); setSplitAlipay(0); setSplitPayMe(0); setSplitVoucher(0); setSplitVoucherTransactionNo('');
            } catch (err) {
                console.error("Failed to fetch billing data:", err);
                setEditableBilling([]);
            } finally {
                setFetchingData(false);
            }
        };
        fetchData();
    }, [selectedAppointment?.id]);

    const safeBillingItems: BillingLineItem[] = editableBilling || [];

    // 分類項目
    const consultItems = safeBillingItems.filter(i => i.category === 'consultation');
    const herbItems = safeBillingItems.filter(i => i.category === 'herbs');
    const treatmentItems = safeBillingItems.filter(i => ['acupuncture', 'tuina', 'bone_setting', 'traumatology'].includes(i.category));
    const otherItems = safeBillingItems.filter(i => i.category === 'other');

    const itemSubtotal = (i: BillingLineItem) => i.subtotal ?? (Number(i.price) * Number(i.qty));
    const sumItems = (items: BillingLineItem[]) => items.reduce((s, i) => s + itemSubtotal(i), 0);

    const consultTotal = waiveConsultation ? 0 : sumItems(consultItems);
    const herbTotal = sumItems(herbItems);
    const treatmentTotal = sumItems(treatmentItems);
    const extraTotal = sumItems(otherItems) + brewingFee;

    const totalDue = consultTotal + herbTotal + treatmentTotal + extraTotal;
    const discountAmount = discountType === 'percentage'
        ? totalDue * (discountValue / 100)
        : discountValue;
    const finalTotal = Math.max(0, totalDue - discountAmount - voucherClaimAmount);

    // 拆分付款總和
    const splitTotal = splitCash + splitCard + splitAlipay + splitPayMe + splitVoucher;
    const isSplit = paymentMethod === 'mixed';
    const splitRemaining = finalTotal - splitTotal;
    const change = isSplit ? Math.max(0, splitCash - (finalTotal - splitCard - splitAlipay - splitPayMe - splitVoucher)) : Math.max(0, cashReceived - finalTotal);

    const updateBillingItem = (index: number, field: keyof BillingLineItem, value: string | number) => {
        setEditableBilling(prev => prev.map((item, i) => {
            if (i !== index) return item;
            if (field === 'name') {
                const matched = standardServices.find(s => s.name === String(value));
                if (matched) {
                    const price = matched.defaultPrice;
                    const qty = matched.category === 'herbs' ? (item.qty > 1 ? item.qty : 1) : 1;
                    return { ...item, name: matched.name, category: matched.category, price, qty, unit: matched.unit, subtotal: price * qty };
                }
                return { ...item, name: String(value), category: getCategory(String(value)), subtotal: (Number(item.price) || 0) * (Number(item.qty) || 1) };
            }
            const updated = { ...item, [field]: value };
            updated.subtotal = (Number(updated.price) || 0) * (Number(updated.qty) || 1);
            return updated;
        }));
    };

    const addBillingItem = () => {
        const defaultSvc = standardServices[0];
        const newItem: BillingLineItem = defaultSvc
            ? { name: defaultSvc.name, category: defaultSvc.category, price: defaultSvc.defaultPrice, qty: 1, subtotal: defaultSvc.defaultPrice, unit: defaultSvc.unit }
            : { name: '新增項目', category: 'other', price: 0, qty: 1, subtotal: 0, unit: '次' };
        setEditableBilling([...safeBillingItems, newItem]);
    };

    const removeBillingItem = (index: number) => {
        setEditableBilling(safeBillingItems.filter((_, i) => i !== index));
    };

    // ─── 確認收款 ─────────────────────────────────────────────────
    const handleActionPayment = async () => {
        if (!selectedAppointment?.id || !clinicId) return;

        if (paymentMethod === 'voucher' || (paymentMethod === 'mixed' && splitVoucher > 0) || voucherClaimAmount > 0) {
            if (!voucherTransactionNo && !splitVoucherTransactionNo && paymentMethod !== 'mixed') { alert('請輸入醫療券交易編號'); return; }
            if (paymentMethod === 'mixed' && splitVoucher > 0 && !splitVoucherTransactionNo) { alert('請輸入醫療券交易編號'); return; }
        }

        if (isSplit && Math.abs(splitRemaining) > 0.5) {
            alert('拆分付款金額總和與應收金額不符！');
            return;
        }

        setSubmittingPayment(true);
        try {
                // 計算最終 billing items（反映免診金）
            const finalItems = safeBillingItems.map(item => {
                if (waiveConsultation && item.category === 'consultation') {
                    return { ...item, price: 0, subtotal: 0 };
                }
                return {
                    name: item.name, category: item.category ?? getCategory(item.name),
                    price: Number(item.price), qty: Number(item.qty),
                    subtotal: item.subtotal ?? (Number(item.price) * Number(item.qty)), unit: item.unit ?? '次',
                };
            });
            if (brewingFee > 0) {
                finalItems.push({ name: '代煎費', category: 'other' as ServiceCategory, price: brewingFee, qty: 1, subtotal: brewingFee, unit: '次' });
            }

            const paymentInfo: PaymentDetails = JSON.parse(JSON.stringify({
                method: paymentMethod,
                totalAmount: finalTotal,
                cashAmount: isSplit ? splitCash : (paymentMethod === 'cash' ? cashReceived : 0),
                paidAt: new Date().toISOString(),
                items: finalItems,
                discount: {
                    type: discountType,
                    value: discountValue,
                    amount: discountAmount,
                },
            }));

            if (paymentMethod === 'credit') { paymentInfo.creditReceived = creditReceived; paymentInfo.creditTransactionNo = creditTransactionNo; }
            if (paymentMethod === 'alipay') { paymentInfo.alipayReceived = alipayReceived; paymentInfo.alipayTransactionNo = alipayTransactionNo; }
            if (paymentMethod === 'payme') { paymentInfo.paymeReceived = paymeReceived; paymentInfo.paymeTransactionNo = paymeTransactionNo; }
            if (paymentMethod === 'voucher') { paymentInfo.voucherReceived = finalTotal; }
            if (isSplit && splitVoucher > 0) { paymentInfo.voucherReceived = splitVoucher; paymentInfo.voucherTransactionNo = splitVoucherTransactionNo; }
            if (voucherClaimAmount > 0) paymentInfo.voucherClaimAmount = voucherClaimAmount;
            if (voucherTransactionNo) paymentInfo.voucherTransactionNo = voucherTransactionNo;

            await appointmentService.update(selectedAppointment.id, {
                paymentStatus: 'paid' as const,
                paymentDetails: paymentInfo,
            });

            refresh();

            if (selectedPatient?.id && voucherClaimAmount > 0) {
                const newBalance = (selectedPatient.voucherBalance || 0) - voucherClaimAmount;
                await patientService.update(selectedPatient.id, { voucherBalance: newBalance });
            }

            // 準備收據資料
            const methodMap: Record<string, string> = {
                cash: '現金', credit: '信用卡', alipay: '支付寶/微信', payme: 'PayMe',
                voucher: '醫療券', mixed: '混合支付',
            };
            setReceiptData({
                clinicName: clinic?.name || '',
                clinicAddress: clinic?.address || '',
                clinicPhone: clinic?.phone || '',
                receiptNo: `RCP-${Date.now().toString().slice(-8)}`,
                date: new Date().toLocaleDateString('zh-HK'),
                doctorName: consultDoctorName,
                doctorRegNo: consultDoctorRegNo || '—',
                patientName: selectedAppointment.patientName || '病患',
                patientId: selectedPatient?.hkid || selectedPatient?.idCardNumber || '****',
                consultationDate: new Date(selectedAppointment.scheduledAt).toLocaleDateString('zh-HK'),
                consultationItems: consultItems.map(i => ({ name: i.name, price: waiveConsultation ? 0 : itemSubtotal(i) })),
                herbItems: herbItems.map(i => ({ name: i.name, qty: i.qty, unit: i.unit, price: i.price })),
                treatmentItems: treatmentItems.map(i => ({ name: i.name, qty: i.qty, price: i.price })),
                extraItems: [
                    ...otherItems.map(i => ({ name: i.name, price: itemSubtotal(i) })),
                    ...(brewingFee > 0 ? [{ name: '代煎費', price: brewingFee }] : []),
                ],
                discount: discountAmount > 0 ? { type: discountType, value: discountValue } : undefined,
                totalAmount: finalTotal,
                paymentMethod: methodMap[paymentMethod] || '現金',
                voucherAmount: voucherClaimAmount > 0 ? voucherClaimAmount : undefined,
                cashReceived: paymentMethod === 'cash' ? cashReceived : (isSplit ? splitCash : undefined),
                change: paymentMethod === 'cash' ? change : (isSplit ? change : undefined),
            });

            setSelectedId(null);
        } catch (err: any) {
            console.error("Payment submission failed:", err);
            alert(`結帳失敗！錯誤訊息：${err.message || '未知錯誤'}`);
        } finally {
            setSubmittingPayment(false);
        }
    };

    // ─── 列印病假紙 ───────────────────────────────────────────────
    const handlePrintSickLeave = () => {
        if (!selectedPatient || !selectedAppointment) return;

        const sl = (selectedConsultation as any)?.sickLeave;
        const consultDiagnosis = (selectedConsultation as any)?.clinicalNotes?.diagnosis || '';

        const sickDays = sl?.days ?? 0;
        const startDateStr = sl?.startDate || '';
        const endDateStr = sl?.endDate || '';
        const diagnosis = sl?.reason || consultDiagnosis || '';

        const formatDate = (iso: string) => {
            if (!iso) return '—';
            return new Date(iso).toLocaleDateString('zh-HK', { year: 'numeric', month: '2-digit', day: '2-digit' });
        };

        setSickLeaveData({
            clinicName: clinic?.name || '',
            clinicAddress: clinic?.address || '',
            clinicPhone: clinic?.phone || '',
            patientName: selectedPatient.name,
            patientId: selectedPatient.hkid || selectedPatient.idCardNumber || '****',
            doctorName: consultDoctorName,
            doctorRegNo: consultDoctorRegNo || '—',
            examDate: formatDate(startDateStr),
            sickDays,
            startDate: formatDate(startDateStr),
            endDate: formatDate(endDateStr),
            diagnosis,
        });
    };

    return (
        <div className="flex h-[calc(100vh-3.5rem)] gap-4 animate-fade-in pb-2 relative print:static">
            {/* ─── 左側：收費佇列 ─────────────────────────────────────── */}
            <div className="w-[30%] flex flex-col gap-4 overflow-hidden">
                <div className="bg-theme-surface border border-theme-border rounded-xl p-4 flex-1 flex flex-col shadow-sm">
                    <h3 className="text-theme-primary font-bold flex items-center gap-2 mb-4 border-b border-theme-border pb-3">
                        <Clock size={16} /> 批價結帳隊列
                    </h3>
                    <div className="relative mb-3">
                        <Search size={14} className="absolute left-3 top-2.5 text-theme-text-muted" />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={e => setSearchQuery(e.target.value)}
                            className="w-full pl-9 pr-3 py-2 text-sm bg-theme-bg border border-theme-border rounded-sm focus:border-theme-primary outline-none text-theme-text font-medium"
                            placeholder="搜尋病患姓名..."
                        />
                    </div>
                    <div className="flex-1 overflow-y-auto space-y-2 custom-scrollbar pr-1">
                        {loading ? (
                            <div className="text-center py-10 flex flex-col items-center opacity-50"><Loader2 className="animate-spin mb-2" />載入中...</div>
                        ) : queue.length === 0 ? (
                            <div className="text-center py-10 text-theme-text-muted text-sm font-bold">目前無待結帳項目</div>
                        ) : (
                            queue.map(task => {
                                const isSelected = selectedId === task.id;
                                return (
                                    <div
                                        key={task.id}
                                        onClick={() => setSelectedId(task.id as string)}
                                        className={`p-3 rounded-sm border-2 cursor-pointer transition-all ${isSelected ? 'bg-theme-primary/10 border-theme-primary shadow-sm' : 'bg-theme-bg border-transparent hover:border-theme-border'}`}
                                    >
                                        <div className="flex justify-between items-start mb-1">
                                            <span className={`text-sm font-bold ${isSelected ? 'text-theme-text' : 'text-theme-text-muted'}`}>{task.patientName}</span>
                                            {task.paymentStatus === 'paid' ? (
                                                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-sm bg-emerald-100 text-emerald-700 border border-emerald-300">已完成收費</span>
                                            ) : task.dispenseStatus === 'ready' ? (
                                                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-sm bg-stone-200 text-stone-600 border border-stone-300">待收費</span>
                                            ) : (
                                                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-sm bg-theme-primary/20 text-theme-primary border border-theme-primary/30">配藥中</span>
                                            )}
                                        </div>
                                        <div className="text-[10px] text-theme-text-muted">
                                            診症於 {new Date(task.scheduledAt).toLocaleTimeString('zh-HK', { hour: '2-digit', minute: '2-digit' })}
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>
            </div>

            {/* ─── 右側：收費工作區 ───────────────────────────────────── */}
            <div className="flex-1 overflow-hidden">
                {!selectedAppointment ? (
                    <div className="h-full bg-theme-surface border border-theme-border rounded-xl shadow-sm flex flex-col items-center justify-center p-10 text-center">
                        <Receipt size={48} className="text-theme-text-muted opacity-20 mb-4" />
                        <h2 className="text-xl font-bold text-theme-text">請選擇隊列中的病患</h2>
                    </div>
                ) : fetchingData ? (
                    <div className="h-full bg-theme-surface border border-theme-border rounded-xl shadow-sm flex flex-col items-center justify-center p-10 text-center">
                        <Loader2 size={48} className="text-theme-primary animate-spin" />
                    </div>
                ) : (
                    <div className="h-full bg-theme-surface border border-theme-border rounded-xl shadow-sm flex flex-col overflow-hidden animate-fade-in">
                        {/* ─── 標頭 ──────────────────────────────────────── */}
                        <div className="px-6 py-4 border-b border-theme-border bg-theme-bg/30 flex justify-between items-center shrink-0">
                            <div>
                                <h2 className="text-theme-text font-black text-lg flex items-center gap-2 mb-0.5">
                                    <DollarSign size={20} className="text-theme-primary" /> 收費結帳
                                </h2>
                                <div className="flex items-center gap-2">
                                    <span className="text-xs font-bold text-theme-text">{selectedAppointment.patientName}</span>
                                    {selectedPatient?.voucherEligible && (
                                        <span className="flex items-center gap-1 px-1.5 py-0.5 rounded-sm bg-emerald-100 text-emerald-700 text-[9px] font-bold border border-emerald-200">
                                            <BadgeCheck size={10} /> 醫療券餘額: ${selectedPatient.voucherBalance}
                                        </span>
                                    )}
                                </div>
                            </div>
                            <div className="px-4 py-1.5 bg-theme-surface border border-theme-border rounded-sm text-right">
                                <div className="text-[9px] text-theme-text-muted font-bold uppercase tracking-widest">應收總額</div>
                                <div className="text-3xl font-black font-mono text-theme-primary tracking-tighter leading-none">${finalTotal.toFixed(0)}</div>
                            </div>
                        </div>

                        {/* ─── 內容區 ────────────────────────────────────── */}
                        <div className="flex-1 overflow-y-auto p-6 bg-theme-bg/20 custom-scrollbar space-y-6">
                            {/* ─── 分類收費明細 ─────────────────────────────── */}
                            <datalist id="standard-services-list">
                                {standardServices.map(s => (
                                    <option key={s.id} value={s.name}>
                                        {CATEGORY_LABELS[s.category] || '其他'} - ${s.defaultPrice}/{s.unit}
                                    </option>
                                ))}
                            </datalist>

                            <div className="flex items-center justify-between">
                                <h3 className="text-[10px] font-bold text-theme-text-muted uppercase tracking-widest flex items-center gap-2">
                                    <Receipt size={12} /> 費用清單
                                </h3>
                                <button
                                    onClick={addBillingItem}
                                    className="text-[10px] font-bold flex items-center gap-1 text-theme-primary hover:text-theme-primary/80 bg-theme-primary/10 px-2 py-1 rounded-sm border border-theme-primary/20"
                                >
                                    <Plus size={12} /> 新增項目
                                </button>
                            </div>

                            {/* 診金 */}
                            {consultItems.length > 0 && (
                                <BillingCategorySection
                                    title="診金"
                                    icon={<DollarSign size={14} />}
                                    items={consultItems}
                                    globalIndices={safeBillingItems.map((item, i) => item.category === 'consultation' ? i : -1).filter(i => i >= 0)}
                                    color="text-stone-600"
                                    showWaiveToggle={true}
                                    waiveConsultation={waiveConsultation}
                                    onWaiveToggle={() => setWaiveConsultation(!waiveConsultation)}
                                    waiverAmount={sumItems(consultItems)}
                                    onUpdate={updateBillingItem}
                                    onRemove={removeBillingItem}
                                    totalDisplay={consultTotal}
                                />
                            )}

                            {/* 藥費 */}
                            {herbItems.length > 0 && (
                                <BillingCategorySection
                                    title="藥費"
                                    icon={<Pill size={14} />}
                                    items={herbItems}
                                    globalIndices={safeBillingItems.map((item, i) => item.category === 'herbs' ? i : -1).filter(i => i >= 0)}
                                    color="text-emerald-600"
                                    onUpdate={updateBillingItem}
                                    onRemove={removeBillingItem}
                                    totalDisplay={herbTotal}
                                />
                            )}

                            {/* 理療費 */}
                            {treatmentItems.length > 0 && (
                                <BillingCategorySection
                                    title="理療費"
                                    icon={<CreditCard size={14} />}
                                    items={treatmentItems}
                                    globalIndices={safeBillingItems.map((item, i) => ['acupuncture', 'tuina', 'bone_setting', 'traumatology'].includes(item.category) ? i : -1).filter(i => i >= 0)}
                                    color="text-blue-600"
                                    onUpdate={updateBillingItem}
                                    onRemove={removeBillingItem}
                                    totalDisplay={treatmentTotal}
                                />
                            )}

                            {/* 附加費 */}
                            {(otherItems.length > 0 || true) && (
                                <div className="bg-theme-surface border border-theme-border rounded-lg p-4 space-y-3">
                                    <div className="flex items-center justify-between">
                                        <h4 className="text-xs font-bold text-theme-text-muted uppercase tracking-wider flex items-center gap-1.5">
                                            <Plus size={12} /> 其他
                                        </h4>
                                        <span className="font-mono font-black text-theme-text text-sm">${extraTotal.toFixed(0)}</span>
                                    </div>
                                    {otherItems.map((item, idx) => {
                                        const actualIdx = safeBillingItems.indexOf(item);
                                        return (
                                            <div key={idx} className="flex items-center gap-2 group">
                                                <input
                                                    list="standard-services-list"
                                                    className="flex-1 text-sm font-bold bg-transparent border-b border-dashed border-theme-border focus:border-theme-primary px-1 py-0.5 outline-none"
                                                    value={item.name}
                                                    onChange={e => updateBillingItem(actualIdx, 'name', e.target.value)}
                                                />
                                                <span className="text-xs text-theme-text-muted">$</span>
                                                <input
                                                    type="number"
                                                    className="w-16 text-sm font-mono font-bold text-right bg-transparent border-b border-dashed border-theme-border focus:border-theme-primary outline-none"
                                                    value={item.price}
                                                    onChange={e => updateBillingItem(actualIdx, 'price', parseFloat(e.target.value) || 0)}
                                                />
                                                <span className="font-mono font-bold text-theme-text w-12 text-right">${itemSubtotal(item).toFixed(0)}</span>
                                                <button onClick={() => removeBillingItem(actualIdx)} className="text-red-400 hover:text-red-600 opacity-0 group-hover:opacity-100 p-1">
                                                    <Trash2 size={12} />
                                                </button>
                                            </div>
                                        );
                                    })}
                                    {/* 代煎費 */}
                                    <div className="flex items-center gap-2 pt-2 border-t border-dashed border-theme-border">
                                        <span className="text-xs font-bold text-theme-text">代煎費</span>
                                        <span className="ml-auto text-xs text-theme-text-muted">$</span>
                                        <input
                                            type="number"
                                            className="w-16 text-sm font-mono font-bold text-right bg-transparent border-b border-dashed border-theme-border focus:border-theme-primary outline-none"
                                            value={brewingFee}
                                            onChange={e => setBrewingFee(parseFloat(e.target.value) || 0)}
                                            placeholder="0"
                                        />
                                        <span className="font-mono font-bold text-theme-text w-12 text-right">${brewingFee.toFixed(0)}</span>
                                    </div>
                                </div>
                            )}

                            {/* ─── 折扣設定 ─────────────────────────────── */}
                            <div className="bg-theme-surface border border-theme-border rounded-lg p-4 space-y-3">
                                <div className="flex items-center justify-between">
                                    <h4 className="text-xs font-bold text-theme-text-muted uppercase tracking-wider flex items-center gap-1.5">
                                        <Tag size={12} /> 折扣
                                    </h4>
                                    <span className={`font-mono font-black text-sm ${discountAmount > 0 ? 'text-emerald-600' : 'text-theme-text-muted'}`}>
                                        {discountAmount > 0 ? `- ${discountAmount.toFixed(0)}` : '$0'}
                                    </span>
                                </div>
                                <div className="flex items-center gap-3">
                                    <div className="flex rounded-sm border border-theme-border overflow-hidden shrink-0">
                                        <button
                                            onClick={() => setDiscountType('percentage')}
                                            className={`flex items-center gap-1 px-3 py-2 text-xs font-bold transition-all ${discountType === 'percentage' ? 'bg-theme-primary text-white' : 'bg-theme-bg text-theme-text-muted hover:bg-theme-surface-alt'}`}
                                        >
                                            <Percent size={12} /> %
                                        </button>
                                        <button
                                            onClick={() => setDiscountType('fixed')}
                                            className={`flex items-center gap-1 px-3 py-2 text-xs font-bold transition-all ${discountType === 'fixed' ? 'bg-theme-primary text-white' : 'bg-theme-bg text-theme-text-muted hover:bg-theme-surface-alt'}`}
                                        >
                                            <DollarSign size={12} /> $
                                        </button>
                                    </div>
                                    <input
                                        type="number"
                                        min="0"
                                        className="flex-1 text-sm font-mono font-bold text-right bg-theme-bg border border-theme-border rounded-sm px-3 py-2 focus:border-theme-primary outline-none"
                                        value={discountValue || ''}
                                        onChange={e => setDiscountValue(parseFloat(e.target.value) || 0)}
                                        placeholder="0"
                                    />
                                    <span className="text-xs font-bold text-theme-text-muted shrink-0">
                                        {discountType === 'percentage' ? '％ 折扣' : '元 折扣'}
                                    </span>
                                </div>
                                {discountType === 'percentage' && discountValue > 100 && (
                                    <p className="text-[10px] font-bold text-red-500">百分比不可超過 100%</p>
                                )}
                                {discountAmount > 0 && (
                                    <div className="flex items-center justify-between pt-2 border-t border-dashed border-theme-border">
                                        <span className="text-xs font-bold text-theme-text-muted">折扣前總額</span>
                                        <span className="font-mono font-bold text-theme-text-muted">${totalDue.toFixed(0)}</span>
                                    </div>
                                )}
                            </div>

                            {/* ─── 醫療券扣除 ─────────────────────────────── */}
                            {(selectedPatient?.voucherEligible || voucherClaimAmount > 0) && (
                                <section className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg space-y-3">
                                    <div className="flex items-center justify-between border-b border-emerald-100 pb-2">
                                        <h3 className="text-xs font-bold text-emerald-800 flex items-center gap-2 uppercase tracking-wider">
                                            <Gift size={16} /> 長者醫療券
                                        </h3>
                                        <div className="text-[10px] font-bold text-emerald-600">餘額: ${selectedPatient?.voucherBalance || 0}</div>
                                    </div>
                                    <div className="grid grid-cols-2 gap-4">
                                        <div>
                                            <label className="text-[10px] font-bold text-emerald-700 uppercase">扣除金額</label>
                                            <input
                                                type="number"
                                                max={totalDue}
                                                className="w-full bg-white border border-emerald-200 rounded-sm px-3 py-2 text-sm font-mono font-bold focus:border-emerald-500 outline-none"
                                                value={voucherClaimAmount}
                                                onChange={e => setVoucherClaimAmount(parseFloat(e.target.value) || 0)}
                                            />
                                        </div>
                                        <div>
                                            <label className="text-[10px] font-bold text-emerald-700 uppercase">交易編號</label>
                                            <input
                                                className="w-full bg-white border border-emerald-200 rounded-sm px-3 py-2 text-sm font-mono font-bold focus:border-emerald-500 outline-none"
                                                placeholder="醫健通交易編號..."
                                                value={voucherTransactionNo}
                                                onChange={e => setVoucherTransactionNo(e.target.value)}
                                            />
                                        </div>
                                    </div>
                                </section>
                            )}

                            {/* ─── 付款方式 ─────────────────────────────────── */}
                            <section>
                                <h3 className="text-[10px] font-bold text-theme-text-muted uppercase tracking-widest mb-3 flex items-center gap-2">
                                    <Wallet size={12} /> 付款方式
                                </h3>
                                <div className="grid grid-cols-6 gap-2">
                                    {[
                                        { id: 'cash', label: '現金', icon: Banknote },
                                        { id: 'credit', label: '信用卡', icon: CreditCard },
                                        { id: 'alipay', label: '支付寶', icon: Smartphone },
                                        { id: 'payme', label: 'PayMe', icon: Smartphone },
                                        { id: 'voucher', label: '醫療券', icon: Gift },
                                        { id: 'mixed', label: '混合支付', icon: Wallet },
                                    ].map(method => (
                                        <button
                                            key={method.id}
                                            onClick={() => setPaymentMethod(method.id as any)}
                                            className={`flex flex-col items-center gap-1 py-2.5 rounded-sm text-[10px] font-bold border transition-all ${paymentMethod === method.id ? 'bg-theme-primary text-white border-theme-primary' : 'bg-theme-surface text-theme-text-muted border-theme-border hover:border-theme-text-muted'}`}
                                        >
                                            <method.icon size={14} />
                                            {method.label}
                                        </button>
                                    ))}
                                </div>
                            </section>

                            {/* ─── 現金收款：實收與找零 ─────────────────────── */}
                            {paymentMethod === 'cash' && (
                                <section className="p-4 bg-theme-surface border-2 border-theme-primary/30 rounded-lg space-y-3 animate-fade-in">
                                    <div className="grid grid-cols-2 gap-4">
                                        <div>
                                            <label className="text-[10px] font-bold text-theme-text-muted uppercase">實收金額</label>
                                            <div className="flex items-center gap-2 mt-1">
                                                <span className="text-lg font-bold text-theme-text-muted">$</span>
                                                <input
                                                    type="number"
                                                    className="flex-1 min-w-0 w-full text-2xl font-mono font-black text-theme-text bg-theme-bg border border-theme-border rounded-sm px-3 py-2 focus:border-theme-primary outline-none"
                                                    value={cashReceived || ''}
                                                    onChange={e => setCashReceived(parseFloat(e.target.value) || 0)}
                                                    placeholder="0"
                                                />
                                            </div>
                                        </div>
                                        <div className="flex flex-col justify-center">
                                            <label className="text-[10px] font-bold text-theme-text-muted uppercase">找零</label>
                                            <div className="text-2xl font-mono font-black text-emerald-600 mt-1">
                                                ${change.toFixed(0)}
                                            </div>
                                        </div>
                                    </div>
                                </section>
                            )}

                            {/* ─── 信用卡收款 ─────────────────────────────── */}
                            {paymentMethod === 'credit' && (
                                <section className="p-4 bg-theme-surface border-2 border-theme-primary/30 rounded-lg space-y-3 animate-fade-in">
                                    <div className="grid grid-cols-2 gap-4">
                                        <div>
                                            <label className="text-[10px] font-bold text-theme-text-muted uppercase">實收金額</label>
                                            <div className="flex items-center gap-2 mt-1">
                                                <span className="text-lg font-bold text-theme-text-muted">$</span>
                                                <input
                                                    type="number"
                                                    className="flex-1 text-2xl font-mono font-black text-theme-text bg-theme-bg border border-theme-border rounded-sm px-3 py-2 focus:border-theme-primary outline-none"
                                                    value={creditReceived || ''}
                                                    onChange={e => setCreditReceived(parseFloat(e.target.value) || 0)}
                                                    placeholder="0"
                                                />
                                            </div>
                                        </div>
                                        <div>
                                            <label className="text-[10px] font-bold text-theme-text-muted uppercase">信用卡交易編號</label>
                                            <input
                                                type="text"
                                                className="w-full text-sm font-mono font-bold text-theme-text bg-theme-bg border border-theme-border rounded-sm px-3 py-2 mt-1 focus:border-theme-primary outline-none"
                                                placeholder="輸入交易編號..."
                                                value={creditTransactionNo}
                                                onChange={e => setCreditTransactionNo(e.target.value)}
                                            />
                                        </div>
                                    </div>
                                </section>
                            )}

                            {/* ─── 支付寶收款 ─────────────────────────────── */}
                            {paymentMethod === 'alipay' && (
                                <section className="p-4 bg-theme-surface border-2 border-theme-primary/30 rounded-lg space-y-3 animate-fade-in">
                                    <div className="grid grid-cols-2 gap-4">
                                        <div>
                                            <label className="text-[10px] font-bold text-theme-text-muted uppercase">實收金額</label>
                                            <div className="flex items-center gap-2 mt-1">
                                                <span className="text-lg font-bold text-theme-text-muted">$</span>
                                                <input
                                                    type="number"
                                                    className="flex-1 text-2xl font-mono font-black text-theme-text bg-theme-bg border border-theme-border rounded-sm px-3 py-2 focus:border-theme-primary outline-none"
                                                    value={alipayReceived || ''}
                                                    onChange={e => setAlipayReceived(parseFloat(e.target.value) || 0)}
                                                    placeholder="0"
                                                />
                                            </div>
                                        </div>
                                        <div>
                                            <label className="text-[10px] font-bold text-theme-text-muted uppercase">支付寶交易編號</label>
                                            <input
                                                type="text"
                                                className="w-full text-sm font-mono font-bold text-theme-text bg-theme-bg border border-theme-border rounded-sm px-3 py-2 mt-1 focus:border-theme-primary outline-none"
                                                placeholder="輸入交易編號..."
                                                value={alipayTransactionNo}
                                                onChange={e => setAlipayTransactionNo(e.target.value)}
                                            />
                                        </div>
                                    </div>
                                </section>
                            )}

                            {/* ─── PayMe 收款 ─────────────────────────────── */}
                            {paymentMethod === 'payme' && (
                                <section className="p-4 bg-theme-surface border-2 border-theme-primary/30 rounded-lg space-y-3 animate-fade-in">
                                    <div className="grid grid-cols-2 gap-4">
                                        <div>
                                            <label className="text-[10px] font-bold text-theme-text-muted uppercase">實收金額</label>
                                            <div className="flex items-center gap-2 mt-1">
                                                <span className="text-lg font-bold text-theme-text-muted">$</span>
                                                <input
                                                    type="number"
                                                    className="flex-1 text-2xl font-mono font-black text-theme-text bg-theme-bg border border-theme-border rounded-sm px-3 py-2 focus:border-theme-primary outline-none"
                                                    value={paymeReceived || ''}
                                                    onChange={e => setPaymeReceived(parseFloat(e.target.value) || 0)}
                                                    placeholder="0"
                                                />
                                            </div>
                                        </div>
                                        <div>
                                            <label className="text-[10px] font-bold text-theme-text-muted uppercase">PayMe 交易編號</label>
                                            <input
                                                type="text"
                                                className="w-full text-sm font-mono font-bold text-theme-text bg-theme-bg border border-theme-border rounded-sm px-3 py-2 mt-1 focus:border-theme-primary outline-none"
                                                placeholder="輸入交易編號..."
                                                value={paymeTransactionNo}
                                                onChange={e => setPaymeTransactionNo(e.target.value)}
                                            />
                                        </div>
                                    </div>
                                </section>
                            )}

                            {/* ─── 醫療券收款 ─────────────────────────────── */}
                            {paymentMethod === 'voucher' && (
                                <section className="p-4 bg-theme-surface border-2 border-theme-primary/30 rounded-lg space-y-3 animate-fade-in">
                                    <div className="grid grid-cols-2 gap-4">
                                        <div>
                                            <label className="text-[10px] font-bold text-theme-text-muted uppercase">實收金額</label>
                                            <div className="flex items-center gap-2 mt-1">
                                                <span className="text-lg font-bold text-theme-text-muted">$</span>
                                                <input
                                                    type="number"
                                                    className="flex-1 text-2xl font-mono font-black text-theme-text bg-theme-bg border border-theme-border rounded-sm px-3 py-2 focus:border-theme-primary outline-none"
                                                    value={finalTotal || ''}
                                                    readOnly
                                                    placeholder="0"
                                                />
                                            </div>
                                        </div>
                                        <div>
                                            <label className="text-[10px] font-bold text-theme-text-muted uppercase">醫療券交易號碼</label>
                                            <input
                                                type="text"
                                                className="w-full text-sm font-mono font-bold text-theme-text bg-theme-bg border border-theme-border rounded-sm px-3 py-2 mt-1 focus:border-theme-primary outline-none"
                                                placeholder="輸入醫療券交易號碼..."
                                                value={voucherTransactionNo}
                                                onChange={e => setVoucherTransactionNo(e.target.value)}
                                            />
                                        </div>
                                    </div>
                                </section>
                            )}

                            {/* ─── 混合支付：拆分輸入 ────────────────────────── */}
                            {isSplit && (
                                <section className="p-4 bg-theme-surface border-2 border-theme-primary/30 rounded-lg space-y-3 animate-fade-in">
                                    <div className="grid grid-cols-2 gap-3">
                                        <SplitInput label="現金" icon={Banknote} value={splitCash} onChange={setSplitCash} />
                                        <SplitInput label="信用卡" icon={CreditCard} value={splitCard} onChange={setSplitCard} />
                                        <SplitInput label="支付寶/微信" icon={Smartphone} value={splitAlipay} onChange={setSplitAlipay} />
                                        <SplitInput label="PayMe" icon={Smartphone} value={splitPayMe} onChange={setSplitPayMe} />
                                        <SplitInput label="醫療券" icon={Gift} value={splitVoucher} onChange={setSplitVoucher} />
                                    </div>
                                    {splitVoucher > 0 && (
                                        <div>
                                            <label className="text-[10px] font-bold text-theme-text-muted uppercase">醫療券交易號碼</label>
                                            <input
                                                type="text"
                                                className="w-full text-sm font-mono font-bold text-theme-text bg-theme-bg border border-theme-border rounded-sm px-3 py-2 mt-1 focus:border-theme-primary outline-none"
                                                placeholder="輸入醫療券交易號碼..."
                                                value={splitVoucherTransactionNo}
                                                onChange={e => setSplitVoucherTransactionNo(e.target.value)}
                                            />
                                        </div>
                                    )}
                                    <div className="flex items-center justify-between pt-2 border-t border-theme-border">
                                        <span className="text-xs font-bold text-theme-text-muted">已拆分：${splitTotal.toFixed(0)} / 應收：${finalTotal.toFixed(0)}</span>
                                        <span className={`text-xs font-black ${Math.abs(splitRemaining) < 0.5 ? 'text-emerald-600' : 'text-red-600'}`}>
                                            {splitRemaining > 0 ? `尚欠 $${splitRemaining.toFixed(0)}` : splitRemaining < -0.5 ? `多收 $${Math.abs(splitRemaining).toFixed(0)}` : '✓ 金額相符'}
                                        </span>
                                    </div>
                                </section>
                            )}
                        </div>

                        {/* ─── 底部操作列 ─────────────────────────────────── */}
                        <div className="px-6 py-4 border-t border-theme-border bg-theme-surface shrink-0 flex items-center gap-3">
                            <button
                                onClick={handlePrintSickLeave}
                                disabled={!(selectedConsultation as any)?.sickLeave?.days}
                                className="flex items-center gap-2 px-4 py-2.5 text-sm font-bold bg-theme-bg border border-theme-border text-theme-text rounded-sm hover:bg-theme-surface-alt transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                                <FileText size={16} /> 列印病假紙
                            </button>
                            <div className="flex-1" />
                            <button
                                onClick={handleActionPayment}
                                disabled={submittingPayment}
                                className="flex items-center gap-2 px-6 py-2.5 text-sm font-bold text-white bg-theme-primary hover:bg-theme-primary/90 rounded-sm shadow-sm transition-all disabled:opacity-50"
                            >
                                {submittingPayment ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
                                確認收款
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {/* ─── 收據列印 Modal ───────────────────────────────────── */}
            {receiptData && (
                <div className="fixed inset-0 z-[100] bg-black/80 print:bg-transparent print:static backdrop-blur-md print:backdrop-blur-none flex flex-col items-center justify-center p-4 animate-fade-in">
                    <div className="w-full max-w-[210mm] flex justify-end mb-4 print:hidden">
                        <button onClick={() => setReceiptData(null)} className="text-white hover:text-stone-300"><X /></button>
                    </div>
                    <div className="bg-white text-black w-full max-w-[210mm] shadow-2xl print-receipt-document print:shadow-none">
                        <ReceiptPrintDocument data={receiptData} />
                    </div>
                    <button
                        type="button"
                        onClick={() => window.print()}
                        className="w-full max-w-[210mm] mt-6 py-4 bg-white text-black font-bold text-lg rounded-sm flex justify-center items-center gap-2 hover:bg-stone-100 transition-all print:hidden"
                    >
                        <Printer size={20} /> 立即列印收據
                    </button>
                </div>
            )}

            {/* ─── 病假紙列印 Modal ─────────────────────────────────── */}
            {sickLeaveData && (
                <div className="fixed inset-0 z-[100] bg-black/80 print:bg-transparent print:static backdrop-blur-md print:backdrop-blur-none flex flex-col items-center justify-center p-4 animate-fade-in">
                    <div className="w-full max-w-[210mm] flex justify-end mb-4 print:hidden">
                        <button onClick={() => setSickLeaveData(null)} className="text-white hover:text-stone-300"><X /></button>
                    </div>
                    <div className="bg-white text-black w-full max-w-[210mm] shadow-2xl print-sickleave-document print:shadow-none">
                        <SickLeavePrintDocument data={sickLeaveData} />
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

// ─── 分類收費區塊 ────────────────────────────────────────────────────────────
function BillingCategorySection({
    title, icon, items, globalIndices, color, showWaiveToggle, waiveConsultation, onWaiveToggle,
    waiverAmount, onUpdate, onRemove, totalDisplay,
}: {
    title: string
    icon: React.ReactNode
    items: BillingLineItem[]
    globalIndices: number[]
    color: string
    showWaiveToggle?: boolean
    waiveConsultation?: boolean
    onWaiveToggle?: () => void
    waiverAmount?: number
    onUpdate: (index: number, field: keyof BillingLineItem, value: string | number) => void
    onRemove: (index: number) => void
    totalDisplay: number
}) {
    return (
        <div className="bg-theme-surface border border-theme-border rounded-lg p-4 space-y-2">
            <div className="flex items-center justify-between">
                <h4 className={`text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 ${color}`}>
                    {icon} {title}
                </h4>
                <div className="flex items-center gap-2">
                    {showWaiveToggle && (
                        <button
                            onClick={onWaiveToggle}
                            className={`text-[10px] font-bold px-2 py-1 rounded-sm border transition-all ${waiveConsultation ? 'bg-red-100 text-red-700 border-red-300' : 'bg-theme-bg text-theme-text-muted border-theme-border hover:border-red-300'}`}
                        >
                            {waiveConsultation ? '已免診金' : '免診金'}
                        </button>
                    )}
                    <span className="font-mono font-black text-theme-text text-sm">${totalDisplay.toFixed(0)}</span>
                </div>
            </div>
            {items.map((item, idx) => {
                const gi = globalIndices[idx]
                return (
                    <div key={idx} className="flex items-center gap-2 group">
                        <input
                            list="standard-services-list"
                            className="flex-1 text-sm font-bold bg-transparent border-b border-dashed border-theme-border focus:border-theme-primary px-1 py-0.5 outline-none"
                            value={item.name}
                            onChange={e => onUpdate(gi, 'name', e.target.value)}
                        />
                        <span className="text-xs text-theme-text-muted">$</span>
                        <input
                            type="number"
                            className="w-16 text-sm font-mono font-bold text-right bg-transparent border-b border-dashed border-theme-border focus:border-theme-primary outline-none"
                            value={item.price}
                            onChange={e => onUpdate(gi, 'price', parseFloat(e.target.value) || 0)}
                        />
                        <div className="flex items-center bg-theme-bg rounded-sm border border-theme-border">
                            <button onClick={() => onUpdate(gi, 'qty', Math.max(1, item.qty - 1))} className="px-2 py-0.5 text-theme-text-muted font-bold">-</button>
                            <span className="text-xs font-bold w-6 text-center">{item.qty}</span>
                            <button onClick={() => onUpdate(gi, 'qty', item.qty + 1)} className="px-2 py-0.5 text-theme-text-muted font-bold">+</button>
                        </div>
                        <span className="text-xs font-bold text-theme-text-muted">/ {item.unit || '次'}</span>
                        <span className="font-mono font-black text-theme-text w-12 text-right">${(item.subtotal ?? 0).toFixed(0)}</span>
                        <button onClick={() => onRemove(gi)} className="text-red-400 hover:text-red-600 opacity-0 group-hover:opacity-100 p-1">
                            <X size={14} />
                        </button>
                    </div>
                );
            })}
            {showWaiveToggle && waiveConsultation && (
                <div className="text-[10px] font-bold text-red-600 bg-red-50 px-2 py-1 rounded-sm border border-red-200">
                    已免除診金 ${waiverAmount?.toFixed(0) || 0}
                </div>
            )}
        </div>
    );
}

// ─── 拆分付款輸入 ────────────────────────────────────────────────────────────
function SplitInput({
    label, icon: Icon, value, onChange,
}: {
    label: string
    icon: React.ElementType
    value: number
    onChange: (v: number) => void
}) {
    return (
        <div className="flex items-center gap-2 bg-theme-bg border border-theme-border rounded-sm p-2">
            <Icon size={14} className="text-theme-text-muted" />
            <span className="text-xs font-bold text-theme-text">{label}</span>
            <span className="ml-auto text-xs text-theme-text-muted">$</span>
            <input
                type="number"
                className="w-20 text-sm font-mono font-bold text-right bg-transparent border-b border-dashed border-theme-border focus:border-theme-primary outline-none"
                value={value || ''}
                onChange={e => onChange(parseFloat(e.target.value) || 0)}
                placeholder="0"
            />
        </div>
    );
}
