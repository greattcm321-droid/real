import React from 'react'

// ─── 列印收據資料結構 ──────────────────────────────────────────────────────
export interface ReceiptPrintData {
    clinicName: string
    clinicAddress: string
    clinicPhone: string
    clinicLogoUrl?: string
    receiptNo: string
    date: string
    doctorName: string
    doctorRegNo: string
    patientName: string
    patientId: string
    consultationDate: string
    consultationItems: { name: string; price: number }[]
    herbItems: { name: string; qty: number; unit: string; price: number }[]
    treatmentItems: { name: string; qty: number; price: number }[]
    extraItems: { name: string; price: number }[]
    subtotalAmount?: number
    discountAmount?: number
    discount?: { type: 'fixed' | 'percentage'; value: number }
    totalAmount: number
    paymentMethod: string
    voucherAmount?: number
    cashReceived?: number
    change?: number
}

export function ReceiptPrintDocument({ data, styleType = 'table' }: { data: ReceiptPrintData, styleType?: 'table' | 'style2' }) {
    const sum = (items: { price: number; qty?: number }[]) =>
        items.reduce((s, i) => s + (i.price * (i.qty ?? 1)), 0)

    const consultTotal = sum(data.consultationItems)
    const herbTotal = sum(data.herbItems)
    const treatTotal = sum(data.treatmentItems)
    const extraTotal = sum(data.extraItems)

    const subtotalAmount = data.subtotalAmount ?? (consultTotal + herbTotal + treatTotal + extraTotal)
    const discount = data.discount
    const discountAmount = data.discountAmount ?? (discount && discount.value > 0
        ? (discount.type === 'percentage' ? subtotalAmount * (discount.value / 100) : discount.value)
        : 0)
    const discountLabel = discount && discount.type === 'percentage' ? `-${discount.value}%` : `-${discountAmount.toFixed(0)}`
    const finalTotal = Math.max(0, subtotalAmount - discountAmount)

    if (styleType === 'style2') {
        const detailGroups: { label: string; items: { name: string; qty?: number; unit?: string; price: number }[] }[] = [
            { label: '診金', items: data.consultationItems },
            { label: '中藥', items: data.herbItems },
            { label: '理療', items: data.treatmentItems },
            { label: '其他', items: data.extraItems },
        ]
        return (
            <div className="receipt-document print-receipt-document text-black" style={{ fontFamily: '"PingFang TC", "Microsoft JhengHei", serif', color: '#000', padding: '32px 40px', maxWidth: '210mm', margin: '0 auto', fontSize: '13px', lineHeight: '1.8' }}>
                {/* 頂部：Logo 與標題 */}
                <div style={{ textAlign: 'center', marginBottom: '20px' }}>
                    {data.clinicLogoUrl && (
                        <img src={data.clinicLogoUrl} alt="診所 Logo" className="h-24 object-contain mx-auto mb-2" />
                    )}
                    <h1 className="text-lg font-bold text-center mb-4" style={{ letterSpacing: '8px', margin: 0 }}>收據</h1>
                </div>

                {/* 資訊區塊 */}
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '2px solid #000', paddingBottom: '8px', marginBottom: '16px', fontSize: '13px' }}>
                    <div><span style={{ fontWeight: 700 }}>姓名：</span>{data.patientName}</div>
                    <div><span style={{ fontWeight: 700 }}>日期：</span>{data.date}</div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '16px', fontSize: '12px' }}>
                    <div><span style={{ fontWeight: 700 }}>收據號碼：</span>{data.receiptNo}</div>
                    <div><span style={{ fontWeight: 700 }}>就診日期：</span>{data.consultationDate}</div>
                </div>

                {/* 收費明細 */}
                <div className="border-t border-b py-4 my-4" style={{ borderTop: '1px solid #000', borderBottom: '1px solid #000', paddingTop: '16px', paddingBottom: '16px', margin: '16px 0' }}>
                    {detailGroups.map(group => group.items.map((item, i) => (
                        <div key={`${group.label}${i}`} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px', fontSize: '13px' }}>
                            <div>
                                {i === 0 && <span style={{ fontWeight: 700, marginRight: '12px' }}>{group.label}</span>}
                                {item.name}{(item.qty ?? 1) > 1 ? ` x ${item.qty}${item.unit ? ` ${item.unit}` : ''}` : ''}
                            </div>
                            <div>${(item.price * (item.qty ?? 1)).toFixed(0)}</div>
                        </div>
                    )))}
                </div>

                {/* 總額計算 */}
                <div style={{ textAlign: 'right', fontSize: '13px' }}>
                    <div style={{ marginBottom: '4px' }}>小計：${subtotalAmount.toFixed(0)}</div>
                    {discount && discount.value > 0 && (
                        <div style={{ marginBottom: '4px', color: '#0a7' }}>
                            折扣{discount.type === 'percentage' ? ` (${discount.value}%)` : ''}：-${discountAmount.toFixed(0)}
                        </div>
                    )}
                    {data.voucherAmount != null && data.voucherAmount > 0 && (
                        <div style={{ marginBottom: '4px', color: '#0a7' }}>醫療券扣除：-${data.voucherAmount}</div>
                    )}
                    <div className="text-base font-bold" style={{ fontSize: '16px', fontWeight: 900, borderTop: '2px solid #000', paddingTop: '8px', marginTop: '8px', display: 'inline-block', minWidth: '220px' }}>
                        總計 (應收總額)：${(data.totalAmount ?? finalTotal).toFixed(0)}
                    </div>
                </div>

                {/* 付款資訊 */}
                <div style={{ fontSize: '12px', color: '#555', marginTop: '16px' }}>
                    付款方式：{data.paymentMethod}
                    {data.cashReceived != null && `　|　實收：${data.cashReceived}　|　找零：${data.change ?? 0}`}
                </div>

                {/* 底部 */}
                <div style={{ borderTop: '1px solid #000', paddingTop: '16px', marginTop: '24px', fontSize: '12px', lineHeight: 1.8 }}>
                    <div><span style={{ fontWeight: 700 }}>醫師姓名：</span>{data.doctorName}</div>
                    <div><span style={{ fontWeight: 700 }}>註冊編號：</span>{data.doctorRegNo}</div>
                    <div><span style={{ fontWeight: 700 }}>地址：</span>{data.clinicAddress}</div>
                    <div><span style={{ fontWeight: 700 }}>電話：</span>{data.clinicPhone}</div>
                    <div style={{ textAlign: 'center', marginTop: '20px', fontWeight: 700, fontStyle: 'italic' }}>*祝 早日康復*</div>
                </div>
            </div>
        )
    }

    return (
        <div className="receipt-document print-receipt-document" style={{ fontFamily: '"PingFang TC", "Microsoft JhengHei", serif', color: '#000', padding: '32px 28px', maxWidth: '210mm', margin: '0 auto', fontSize: '12px', lineHeight: '1.6' }}>
            {/* 診所標頭 */}
            <div style={{ textAlign: 'center', borderBottom: '3px double #000', paddingBottom: '12px', marginBottom: '16px' }}>
                <h1 style={{ fontSize: '22px', fontWeight: 900, letterSpacing: '4px', margin: 0 }}>{data.clinicName}</h1>
                <p style={{ fontSize: '10px', color: '#555', marginTop: '4px' }}>{data.clinicAddress}　|　電話：{data.clinicPhone}</p>
                <p style={{ fontSize: '11px', fontWeight: 700, marginTop: '6px', letterSpacing: '2px' }}>正式收據 OFFICIAL RECEIPT</p>
            </div>

            {/* 收據基本資料 */}
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '12px', fontSize: '11px' }}>
                <div>
                    <span style={{ color: '#666' }}>收據編號：</span>
                    <span style={{ fontWeight: 700 }}>{data.receiptNo}</span>
                </div>
                <div>
                    <span style={{ color: '#666' }}>日期：</span>
                    <span style={{ fontWeight: 700 }}>{data.date}</span>
                </div>
            </div>

            {/* 醫師資訊 */}
            <div style={{ marginBottom: '12px', fontSize: '11px', padding: '6px 10px', background: '#f5f5f5', borderRadius: '4px' }}>
                <span style={{ color: '#666' }}>應診醫師：</span>
                <span style={{ fontWeight: 700 }}>{data.doctorName}</span>
                <span style={{ marginLeft: '20px', color: '#666' }}>註冊中醫編號：</span>
                <span style={{ fontWeight: 700 }}>{data.doctorRegNo}</span>
            </div>

            {/* 病患資訊 */}
            <div style={{ marginBottom: '16px', fontSize: '11px' }}>
                <span style={{ color: '#666' }}>病患姓名：</span>
                <span style={{ fontWeight: 700 }}>{data.patientName}</span>
                <span style={{ marginLeft: '20px', color: '#666' }}>身份證號碼：</span>
                <span style={{ fontWeight: 700 }}>{data.patientId}</span>
                <span style={{ marginLeft: '20px', color: '#666' }}>就診日期：</span>
                <span style={{ fontWeight: 700 }}>{data.consultationDate}</span>
            </div>

            {/* 收費明細表 */}
            <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '16px', fontSize: '11px' }}>
                <thead>
                    <tr style={{ background: '#333', color: '#fff' }}>
                        <th style={{ padding: '6px 8px', textAlign: 'left' }}>項目分類</th>
                        <th style={{ padding: '6px 8px', textAlign: 'left' }}>項目名稱</th>
                        <th style={{ padding: '6px 8px', textAlign: 'right' }}>數量</th>
                        <th style={{ padding: '6px 8px', textAlign: 'right' }}>單價</th>
                        <th style={{ padding: '6px 8px', textAlign: 'right' }}>金額</th>
                    </tr>
                </thead>
                <tbody>
                    {/* 診金 */}
                    {data.consultationItems.map((item, i) => (
                        <tr key={`c${i}`} style={{ borderBottom: '1px solid #ddd' }}>
                            <td style={{ padding: '5px 8px', fontWeight: 700 }}>{i === 0 ? '診金' : ''}</td>
                            <td style={{ padding: '5px 8px' }}>{item.name}</td>
                            <td style={{ padding: '5px 8px', textAlign: 'right' }}>1</td>
                            <td style={{ padding: '5px 8px', textAlign: 'right' }}>${item.price}</td>
                            <td style={{ padding: '5px 8px', textAlign: 'right', fontWeight: 700 }}>${item.price}</td>
                        </tr>
                    ))}
                    {/* 藥費 */}
                    {data.herbItems.map((item, i) => (
                        <tr key={`h${i}`} style={{ borderBottom: '1px solid #ddd' }}>
                            <td style={{ padding: '5px 8px', fontWeight: 700 }}>{i === 0 ? '中藥' : ''}</td>
                            <td style={{ padding: '5px 8px' }}>{item.name}</td>
                            <td style={{ padding: '5px 8px', textAlign: 'right' }}>{item.qty} {item.unit}</td>
                            <td style={{ padding: '5px 8px', textAlign: 'right' }}>${item.price}</td>
                            <td style={{ padding: '5px 8px', textAlign: 'right', fontWeight: 700 }}>${item.price * item.qty}</td>
                        </tr>
                    ))}
                    {/* 理療 */}
                    {data.treatmentItems.map((item, i) => (
                        <tr key={`t${i}`} style={{ borderBottom: '1px solid #ddd' }}>
                            <td style={{ padding: '5px 8px', fontWeight: 700 }}>{i === 0 ? '理療' : ''}</td>
                            <td style={{ padding: '5px 8px' }}>{item.name}</td>
                            <td style={{ padding: '5px 8px', textAlign: 'right' }}>{item.qty}</td>
                            <td style={{ padding: '5px 8px', textAlign: 'right' }}>${item.price}</td>
                            <td style={{ padding: '5px 8px', textAlign: 'right', fontWeight: 700 }}>${item.price * item.qty}</td>
                        </tr>
                    ))}
                    {/* 附加費 */}
                    {data.extraItems.map((item, i) => (
                        <tr key={`e${i}`} style={{ borderBottom: '1px solid #ddd' }}>
                            <td style={{ padding: '5px 8px', fontWeight: 700 }}>{i === 0 ? '其他' : ''}</td>
                            <td style={{ padding: '5px 8px' }}>{item.name}</td>
                            <td style={{ padding: '5px 8px', textAlign: 'right' }}>1</td>
                            <td style={{ padding: '5px 8px', textAlign: 'right' }}>${item.price}</td>
                            <td style={{ padding: '5px 8px', textAlign: 'right', fontWeight: 700 }}>${item.price}</td>
                        </tr>
                    ))}
                </tbody>
            </table>

            {/* 小計與總計 */}
            <div style={{ marginLeft: 'auto', width: '280px', marginBottom: '16px', fontSize: '11px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0' }}>
                    <span>診金合計</span><span>${consultTotal}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0' }}>
                    <span>藥費合計</span><span>${herbTotal}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0' }}>
                    <span>理療合計</span><span>${treatTotal}</span>
                </div>
                {extraTotal > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0' }}>
                        <span>其他合計</span><span>${extraTotal}</span>
                    </div>
                )}
                {discount && discount.value > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0', color: '#0a7' }}>
                        <span>折扣 (Discount)</span><span>{discountLabel}</span>
                    </div>
                )}
                {data.voucherAmount && data.voucherAmount > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0', color: '#0a7' }}>
                        <span>醫療券扣除</span><span>-${data.voucherAmount}</span>
                    </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderTop: '2px solid #000', fontWeight: 900, fontSize: '14px' }}>
                    <span>總計 HKD</span><span>${(data.totalAmount ?? finalTotal).toFixed(0)}</span>
                </div>
            </div>

            {/* 付款資訊 */}
            <div style={{ fontSize: '10px', color: '#555', marginBottom: '24px' }}>
                付款方式：{data.paymentMethod}
                {data.cashReceived != null && `　|　實收：$${data.cashReceived}　|　找零：$${data.change ?? 0}`}
            </div>

            {/* 蓋章簽署區 */}
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '40px' }}>
                <div style={{ fontSize: '10px', color: '#666' }}>
                    *此收據可用於保險索償<br />
                    *Please retain this receipt for insurance claims
                </div>
                <div style={{ textAlign: 'center', fontSize: '11px' }}>
                    <div style={{ width: '160px', borderTop: '1px solid #000', paddingTop: '4px' }}>
                        診所蓋章及簽署<br />
                        <span style={{ fontSize: '9px', color: '#999' }}>Clinic Chop & Signature</span>
                    </div>
                </div>
            </div>
        </div>
    )
}

// ─── 病假證明書資料結構 ──────────────────────────────────────────────────────
export interface SickLeavePrintData {
    clinicName: string
    clinicAddress: string
    clinicPhone: string
    clinicLogoUrl?: string
    patientName: string
    patientId: string
    doctorName: string
    doctorRegNo: string
    examDate: string
    sickDays: number
    startDate: string
    endDate: string
    diagnosis: string
    remarks?: string
    isHalfDay?: boolean
    halfDaySession?: 'morning' | 'afternoon'
}

export function SickLeavePrintDocument({ data, styleType = 'default' }: { data: SickLeavePrintData, styleType?: 'default' | 'style2' }) {
    if (styleType === 'style2') {
        return (
            <div className="sickleave-document print-sickleave-document text-black leading-relaxed" style={{ fontFamily: '"PingFang TC", "Microsoft JhengHei", serif', color: '#000', padding: '32px 40px', maxWidth: '210mm', margin: '0 auto', fontSize: '13px', lineHeight: '1.8' }}>
                {/* 頂部：Logo 與標題 */}
                <div style={{ textAlign: 'center', marginBottom: '20px' }}>
                    {data.clinicLogoUrl && (
                        <img src={data.clinicLogoUrl} alt="診所 Logo" className="h-24 object-contain mx-auto mb-2" />
                    )}
                    <h1 className="text-lg font-bold text-center mb-4" style={{ letterSpacing: '8px', margin: 0 }}>病假證明書</h1>
                </div>

                {/* 病患資訊 */}
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '2px solid #000', paddingBottom: '8px', marginBottom: '16px', fontSize: '13px' }}>
                    <div><span style={{ fontWeight: 700 }}>姓名：</span>{data.patientName}</div>
                    <div><span style={{ fontWeight: 700 }}>日期：</span>{data.examDate}</div>
                </div>

                {/* 內文 */}
                <div className="py-4 my-4" style={{ paddingTop: '16px', paddingBottom: '16px', margin: '16px 0' }}>
                    <div style={{ marginBottom: '12px' }}>
                        <span style={{ fontWeight: 700 }}>診斷：</span>{data.diagnosis || '未記錄'}
                    </div>
                    <div style={{ marginBottom: '12px' }}>
                        <span style={{ fontWeight: 700 }}>病假建議：</span>
                        <div style={{ paddingLeft: '2em', marginTop: '4px' }}>
                            {data.isHalfDay
                                ? `病者因上述疾病需休息半天 (${data.halfDaySession === 'morning' ? '上午' : '下午'})，日期為 ${data.startDate}。`
                                : `病者因上述疾病需休息 ${data.sickDays} 天，由 ${data.startDate} 至 ${data.endDate}。`}
                        </div>
                    </div>
                    {data.remarks && (
                        <div style={{ marginBottom: '12px' }}>
                            <span style={{ fontWeight: 700 }}>備註：</span>{data.remarks}
                        </div>
                    )}
                </div>

                {/* 底部簽章 */}
                <div style={{ borderTop: '1px solid #000', paddingTop: '16px', marginTop: '32px', fontSize: '12px', lineHeight: 1.8 }}>
                    <div><span style={{ fontWeight: 700 }}>醫師姓名：</span>{data.doctorName}</div>
                    <div><span style={{ fontWeight: 700 }}>註冊編號：</span>{data.doctorRegNo}</div>
                    <div><span style={{ fontWeight: 700 }}>地址：</span>{data.clinicAddress}</div>
                    <div><span style={{ fontWeight: 700 }}>電話：</span>{data.clinicPhone}</div>
                    <div className="mt-8 mb-4 border-b border-black w-48" style={{ marginTop: '32px', marginBottom: '16px', borderBottom: '1px solid #000', width: '192px' }} />
                    <div style={{ textAlign: 'center', marginTop: '20px', fontWeight: 700, fontStyle: 'italic' }}>*祝 早日康復*</div>
                </div>
            </div>
        )
    }

    return (
        <div className="sickleave-document print-sickleave-document" style={{ fontFamily: '"PingFang TC", "Microsoft JhengHei", serif', color: '#000', padding: '40px 32px', maxWidth: '210mm', margin: '0 auto', fontSize: '13px', lineHeight: '2' }}>
            {/* 標頭 */}
            <div style={{ textAlign: 'center', borderBottom: '3px double #000', paddingBottom: '12px', marginBottom: '28px' }}>
                <h1 style={{ fontSize: '24px', fontWeight: 900, letterSpacing: '4px', margin: 0 }}>{data.clinicName}</h1>
                <p style={{ fontSize: '11px', color: '#555', marginTop: '4px' }}>{data.clinicAddress}　|　電話：{data.clinicPhone}</p>
                <h2 style={{ fontSize: '16px', fontWeight: 700, marginTop: '12px', letterSpacing: '2px' }}>
                    病假證明書<br />
                    <span style={{ fontSize: '12px', color: '#555' }}>MEDICAL CERTIFICATE</span>
                </h2>
            </div>

            {/* 正文 */}
            <div style={{ marginBottom: '32px', fontSize: '13px', lineHeight: '2.2' }}>
                <p>
                    此證明
                    <span style={{ fontWeight: 700, borderBottom: '1px solid #000', padding: '0 12px' }}>{data.patientName}</span>
                    先生／女士，身份證號碼
                    <span style={{ fontWeight: 700, borderBottom: '1px solid #000', padding: '0 12px' }}>{data.patientId}</span>
                    ，
                </p>
                <p>
                    於
                    <span style={{ fontWeight: 700, borderBottom: '1px solid #000', padding: '0 12px' }}>{data.examDate}</span>
                    到本診所求診。
                </p>
                {data.diagnosis && (
                    <p>
                        診斷：
                        <span style={{ fontWeight: 700, borderBottom: '1px solid #000', padding: '0 12px' }}>{data.diagnosis}</span>
                    </p>
                )}
                {data.sickDays > 0 ? (
                    <>
                        <p>經本人診斷後，認為上述病患不宜工作，需要休息</p>
                        <p style={{ textAlign: 'center', margin: '16px 0' }}>
                            {data.isHalfDay ? (
                                <>
                                    <span style={{ fontWeight: 900, padding: '0 8px' }}>{data.halfDaySession === 'afternoon' ? '下午' : '上午'}</span>
                                    （半日）
                                </>
                            ) : (
                                <>
                                    <span style={{ fontSize: '20px', fontWeight: 900, padding: '0 8px' }}>{data.sickDays}</span>
                                    天
                                </>
                            )}
                        </p>
                        <p>
                            病假期於
                            <span style={{ fontWeight: 700, borderBottom: '1px solid #000', padding: '0 12px' }}>{data.startDate}</span>
                            {data.isHalfDay ? (
                                <span> {data.halfDaySession === 'afternoon' ? '下午' : '上午'}療養半日。</span>
                            ) : (
                                <>
                                    <span> 至</span>
                                    <span style={{ fontWeight: 700, borderBottom: '1px solid #000', padding: '0 12px' }}>{data.endDate}</span>
                                    。
                                </>
                            )}
                        </p>
                    </>
                ) : (
                    <p>經本人診斷後，上述病患確實到診求醫，特此證明。</p>
                )}
            </div>

            {/* 醫師簽署 */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '48px' }}>
                <div style={{ textAlign: 'center', fontSize: '12px' }}>
                    <p style={{ margin: 0, color: '#555' }}>註冊中醫師</p>
                    <p style={{ margin: '4px 0', fontWeight: 700 }}>{data.doctorName}</p>
                    <p style={{ margin: 0, color: '#555' }}>註冊編號：{data.doctorRegNo}</p>
                    <div style={{ width: '200px', borderTop: '1px solid #000', paddingTop: '6px', marginTop: '12px' }}>
                        醫師簽署及診所蓋章<br />
                        <span style={{ fontSize: '10px', color: '#999' }}>Doctor's Signature & Clinic Chop</span>
                    </div>
                </div>
            </div>
        </div>
    )
}

// ─── 到診證明書資料結構 ──────────────────────────────────────────────────────
export interface VisitCertificatePrintData {
    clinicName: string
    clinicAddress: string
    clinicPhone: string
    clinicLogoUrl?: string
    patientName: string
    patientId: string
    doctorName: string
    doctorRegNo: string
    examDate: string
    diagnosis: string
}

export function VisitCertificatePrintDocument({ data, styleType = 'default' }: { data: VisitCertificatePrintData, styleType?: 'default' | 'style2' }) {
    if (styleType === 'style2') {
        return (
            <div className="visit-document print-visit-document text-black leading-relaxed" style={{ fontFamily: '"PingFang TC", "Microsoft JhengHei", serif', color: '#000', padding: '32px 40px', maxWidth: '210mm', margin: '0 auto', fontSize: '13px', lineHeight: '1.8' }}>
                {/* 頂部：Logo 與標題 */}
                <div style={{ textAlign: 'center', marginBottom: '20px' }}>
                    {data.clinicLogoUrl && (
                        <img src={data.clinicLogoUrl} alt="診所 Logo" className="h-24 object-contain mx-auto mb-2" />
                    )}
                    <h1 className="text-lg font-bold text-center mb-4" style={{ letterSpacing: '8px', margin: 0 }}>到診證明書</h1>
                </div>

                {/* 病患資訊 */}
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '2px solid #000', paddingBottom: '8px', marginBottom: '16px', fontSize: '13px' }}>
                    <div><span style={{ fontWeight: 700 }}>姓名：</span>{data.patientName}</div>
                    <div><span style={{ fontWeight: 700 }}>日期：</span>{data.examDate}</div>
                </div>

                {/* 內文 */}
                <div className="py-6 my-4" style={{ paddingTop: '24px', paddingBottom: '24px', margin: '16px 0' }}>
                    <p style={{ marginBottom: '12px', textIndent: '2em' }}>
                        茲證明病者 <span style={{ fontWeight: 700 }}>{data.patientName}</span> 於 <span style={{ fontWeight: 700 }}>{data.examDate}</span> 到本診所接受中醫診療。
                    </p>
                    {data.diagnosis && (
                        <p style={{ marginBottom: '12px', textIndent: '2em' }}>
                            <span style={{ fontWeight: 700 }}>診斷：</span>{data.diagnosis}
                        </p>
                    )}
                    <p style={{ textIndent: '2em' }}>經本人診斷後，上述病患確實到診求醫，特此證明。</p>
                </div>

                {/* 底部簽章 */}
                <div className="border-t pt-4 mt-10" style={{ borderTop: '1px solid #000', paddingTop: '16px', marginTop: '40px', fontSize: '12px', lineHeight: 1.8 }}>
                    <div><span style={{ fontWeight: 700 }}>醫師姓名：</span>{data.doctorName}</div>
                    <div><span style={{ fontWeight: 700 }}>註冊編號：</span>{data.doctorRegNo}</div>
                    <div><span style={{ fontWeight: 700 }}>地址：</span>{data.clinicAddress}</div>
                    <div><span style={{ fontWeight: 700 }}>電話：</span>{data.clinicPhone}</div>
                    <div className="mt-8 mb-4 border-b border-black w-48" style={{ marginTop: '32px', marginBottom: '16px', borderBottom: '1px solid #000', width: '192px' }} />
                    <div style={{ textAlign: 'center', marginTop: '20px', fontWeight: 700, fontStyle: 'italic' }}>*祝 早日康復*</div>
                </div>
            </div>
        )
    }

    return (
        <div className="visit-document print-visit-document" style={{ fontFamily: '"PingFang TC", "Microsoft JhengHei", serif', color: '#000', padding: '40px 32px', maxWidth: '210mm', margin: '0 auto', fontSize: '13px', lineHeight: '2' }}>
            {/* 標頭 */}
            <div style={{ textAlign: 'center', borderBottom: '3px double #000', paddingBottom: '12px', marginBottom: '28px' }}>
                <h1 style={{ fontSize: '24px', fontWeight: 900, letterSpacing: '4px', margin: 0 }}>{data.clinicName}</h1>
                <p style={{ fontSize: '11px', color: '#555', marginTop: '4px' }}>{data.clinicAddress}　|　電話：{data.clinicPhone}</p>
                <h2 style={{ fontSize: '16px', fontWeight: 700, marginTop: '12px', letterSpacing: '2px' }}>
                    到診證明書<br />
                    <span style={{ fontSize: '12px', color: '#555' }}>MEDICAL ATTENDANCE CERTIFICATE</span>
                </h2>
            </div>

            {/* 正文 */}
            <div style={{ marginBottom: '32px', fontSize: '13px', lineHeight: '2.2' }}>
                <p>
                    此證明
                    <span style={{ fontWeight: 700, borderBottom: '1px solid #000', padding: '0 12px' }}>{data.patientName}</span>
                    先生／女士，身份證號碼
                    <span style={{ fontWeight: 700, borderBottom: '1px solid #000', padding: '0 12px' }}>{data.patientId}</span>
                    ，
                </p>
                <p>
                    於
                    <span style={{ fontWeight: 700, borderBottom: '1px solid #000', padding: '0 12px' }}>{data.examDate}</span>
                    到本診所求診。
                </p>
                {data.diagnosis && (
                    <p>
                        診斷：
                        <span style={{ fontWeight: 700, borderBottom: '1px solid #000', padding: '0 12px' }}>{data.diagnosis}</span>
                    </p>
                )}
                <p>經本人診斷後，上述病患確實到診求醫，特此證明。</p>
            </div>

            {/* 醫師簽署 */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '48px' }}>
                <div style={{ textAlign: 'center', fontSize: '12px' }}>
                    <p style={{ margin: 0, color: '#555' }}>註冊中醫師</p>
                    <p style={{ margin: '4px 0', fontWeight: 700 }}>{data.doctorName}</p>
                    <p style={{ margin: 0, color: '#555' }}>註冊編號：{data.doctorRegNo}</p>
                    <div style={{ width: '200px', borderTop: '1px solid #000', paddingTop: '6px', marginTop: '12px' }}>
                        醫師簽署及診所蓋章<br />
                        <span style={{ fontSize: '10px', color: '#999' }}>Doctor's Signature & Clinic Chop</span>
                    </div>
                </div>
            </div>
        </div>
    )
}

// ─── 處方箋資料結構 ──────────────────────────────────────────────────────────
export interface PrescriptionFormulaPrint {
    formulaName: string
    totalDays: number
    dosesPerDay: number
    herbs: { name: string; herbType: string; singleDose: string; totalDose: string; instruction: string }[]
}

export interface PrescriptionPrintData {
    clinicName: string
    clinicAddress: string
    clinicPhone: string
    clinicLogoUrl?: string
    prescriptionNo: string
    date: string
    doctorName: string
    doctorRegNo: string
    patientName: string
    patientGender: string
    diagnosis: string
    formulas: PrescriptionFormulaPrint[]
    doctorNotes: string
}

export function PrescriptionPrintDocument({ data, styleType = 'table' }: { data: PrescriptionPrintData, styleType?: 'table' | 'text' | 'style3' }) {
    if (styleType === 'style3') {
        return <PrescriptionStyle3Document data={data} />
    }
    return (
        <div className="prescription-document print-prescription-document" style={{ fontFamily: '"PingFang TC", "Microsoft JhengHei", serif', color: '#000', padding: '32px 28px', maxWidth: '210mm', margin: '0 auto', fontSize: '12px', lineHeight: '1.6' }}>
            {/* 診所標頭 */}
            <div style={{ textAlign: 'center', borderBottom: '3px double #000', paddingBottom: '12px', marginBottom: '16px' }}>
                <h1 style={{ fontSize: '22px', fontWeight: 900, letterSpacing: '4px', margin: 0 }}>{data.clinicName}</h1>
                <p style={{ fontSize: '10px', color: '#555', marginTop: '4px' }}>{data.clinicAddress}　|　電話：{data.clinicPhone}</p>
                <p style={{ fontSize: '14px', fontWeight: 700, marginTop: '8px', letterSpacing: '2px' }}>處方箋 PRESCRIPTION</p>
            </div>

            {/* 基本資料 */}
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '12px', fontSize: '11px' }}>
                <div>
                    <span style={{ color: '#666' }}>處方編號：</span>
                    <span style={{ fontWeight: 700 }}>{data.prescriptionNo}</span>
                </div>
                <div>
                    <span style={{ color: '#666' }}>日期：</span>
                    <span style={{ fontWeight: 700 }}>{data.date}</span>
                </div>
            </div>

            {/* 醫師資訊 */}
            <div style={{ marginBottom: '12px', fontSize: '11px', padding: '6px 10px', background: '#f5f5f5', borderRadius: '4px' }}>
                <span style={{ color: '#666' }}>應診醫師：</span>
                <span style={{ fontWeight: 700 }}>{data.doctorName}</span>
                <span style={{ marginLeft: '20px', color: '#666' }}>註冊中醫編號：</span>
                <span style={{ fontWeight: 700 }}>{data.doctorRegNo || '—'}</span>
            </div>

            {/* 病患資訊 */}
            <div style={{ marginBottom: '12px', fontSize: '11px' }}>
                <span style={{ color: '#666' }}>病患姓名：</span>
                <span style={{ fontWeight: 700 }}>{data.patientName}</span>
                <span style={{ marginLeft: '20px', color: '#666' }}>性別：</span>
                <span style={{ fontWeight: 700 }}>{data.patientGender}</span>
                <span style={{ marginLeft: '20px', color: '#666' }}>診斷：</span>
                <span style={{ fontWeight: 700 }}>{data.diagnosis || '—'}</span>
            </div>

            {/* 處方明細表 */}
            {styleType === 'table' ? (
                <>
                    {data.formulas.map((formula, idx) => (
                        <div key={idx} style={{ marginBottom: '24px' }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '8px', fontSize: '11px' }}>
                                <thead>
                                    <tr style={{ background: '#333', color: '#fff' }}>
                                        <th style={{ padding: '6px 8px', textAlign: 'center', width: '36px' }}>#</th>
                                        <th style={{ padding: '6px 8px', textAlign: 'left' }}>藥材名稱</th>
                                        <th style={{ padding: '6px 8px', textAlign: 'center', width: '80px' }}>藥庫類別</th>
                                        <th style={{ padding: '6px 8px', textAlign: 'right', width: '100px' }}>每日劑量</th>
                                        <th style={{ padding: '6px 8px', textAlign: 'right', width: '100px' }}>總劑量</th>
                                        <th style={{ padding: '6px 8px', textAlign: 'center', width: '70px' }}>特殊指示</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {formula.herbs.map((h, i) => (
                                        <tr key={i} style={{ borderBottom: '1px solid #ddd' }}>
                                            <td style={{ padding: '5px 8px', textAlign: 'center', border: '1px solid #ddd' }}>{i + 1}</td>
                                            <td style={{ padding: '5px 8px', border: '1px solid #ddd', fontWeight: 700 }}>{h.name}</td>
                                            <td style={{ padding: '5px 8px', textAlign: 'center', border: '1px solid #ddd' }}>{h.herbType}</td>
                                            <td style={{ padding: '5px 8px', textAlign: 'right', border: '1px solid #ddd' }}>{h.singleDose}</td>
                                            <td style={{ padding: '5px 8px', textAlign: 'right', border: '1px solid #ddd', fontWeight: 700 }}>{h.totalDose}</td>
                                            <td style={{ padding: '5px 8px', textAlign: 'center', border: '1px solid #ddd', color: '#c00', fontWeight: 700 }}>{h.instruction || '—'}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>

                            {/* 處方概要 */}
                            <div style={{ fontSize: '11px' }}>
                                {formula.formulaName}：（共{formula.totalDays}天，每日{formula.dosesPerDay}次，每次1包）
                            </div>
                        </div>
                    ))}
                </>
            ) : (
                <div>
                    {data.formulas.map((formula, idx) => (
                        <div key={idx} style={{ marginBottom: '16px', fontSize: '12px', lineHeight: 1.8 }}>
                            <div style={{ fontWeight: 700, marginBottom: '4px' }}>
                                {formula.formulaName}（{formula.herbs[0]?.herbType || '中藥材'}）：{formula.herbs.map(h => `${h.name} ${h.singleDose}`).join(' ')}
                            </div>
                            <div style={{ color: '#666' }}>
                                共{formula.totalDays}天，每日{formula.dosesPerDay}次，每次1包
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* 醫囑 */}
            {data.doctorNotes && (
                <div style={{ margin: '12px 0', padding: '10px', background: '#f9f9f9', borderLeft: '4px solid #c00', fontSize: '11px' }}>
                    <span style={{ fontWeight: 700 }}>醫囑：</span>{data.doctorNotes}
                </div>
            )}

            {/* 頁腳 */}
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '40px', fontSize: '10px', color: '#666' }}>
                <div>*此處方僅供本診所配藥使用</div>
                <div style={{ textAlign: 'center', fontSize: '11px' }}>
                    <div>註冊中醫師 {data.doctorName}</div>
                    <div style={{ color: '#555' }}>註冊編號：{data.doctorRegNo || '—'}</div>
                    <div style={{ width: '180px', borderTop: '1px solid #000', paddingTop: '6px', marginTop: '12px' }}>
                        醫師簽署及診所蓋章<br />
                        <span style={{ fontSize: '9px', color: '#999' }}>Doctor's Signature & Clinic Chop</span>
                    </div>
                </div>
            </div>
        </div>
    )
}

// ─── 處方箋：風格 3（經典條列式）─────────────────────────────────────────────
function PrescriptionStyle3Document({ data }: { data: PrescriptionPrintData }) {
    return (
        <div className="prescription-document print-prescription-document text-black" style={{ fontFamily: '"PingFang TC", "Microsoft JhengHei", serif', color: '#000', padding: '32px 40px', maxWidth: '210mm', margin: '0 auto', fontSize: '13px', lineHeight: '1.8' }}>
            {/* 頂部：Logo 與標題 */}
            <div style={{ textAlign: 'center', marginBottom: '20px' }}>
                {data.clinicLogoUrl && (
                    <img src={data.clinicLogoUrl} alt="診所 Logo" className="h-32 object-contain mx-auto mb-2" />
                )}
                <h1 className="text-sm font-bold text-center mb-4" style={{ letterSpacing: '8px', margin: 0 }}>處方</h1>
            </div>

            {/* 病患與日期 */}
            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '2px solid #000', paddingBottom: '8px', marginBottom: '16px', fontSize: '13px' }}>
                <div><span style={{ fontWeight: 700 }}>姓名：</span>{data.patientName}</div>
                <div><span style={{ fontWeight: 700 }}>日期：</span>{data.date}</div>
            </div>

            {/* 內容 */}
            <div style={{ lineHeight: 1.9, fontSize: '13px' }}>
                <div style={{ marginBottom: '12px' }}>
                    <span style={{ fontWeight: 700 }}>診斷：</span>{data.diagnosis || '未記錄'}
                </div>

                <div style={{ marginBottom: '12px' }}>
                    <span style={{ fontWeight: 700 }}>處方：</span>
                    <div style={{ paddingLeft: '2em', marginTop: '4px' }}>
                        {data.formulas.map((formula, idx) => (
                            <div key={idx} style={{ marginBottom: '6px' }}>
                                {formula.formulaName}：{formula.herbs.map(h => `${h.name}${h.singleDose}`).join('　')}
                            </div>
                        ))}
                    </div>
                </div>

                <div style={{ marginBottom: '12px' }}>
                    <span style={{ fontWeight: 700 }}>服法：</span>
                    <div style={{ paddingLeft: '2em', marginTop: '4px' }}>
                        {data.formulas.map((formula, idx) => (
                            <div key={idx} style={{ marginBottom: '4px' }}>
                                滾水沖服 {formula.totalDays} 天，每天 {formula.dosesPerDay} 次，每次 1 包，合共 {formula.totalDays * formula.dosesPerDay} 包
                                {data.doctorNotes && `（${data.doctorNotes}）`}
                            </div>
                        ))}
                    </div>
                </div>

                <div style={{ marginBottom: '12px' }}>
                    <span style={{ fontWeight: 700 }}>醫囑：</span>
                    <ul style={{ paddingLeft: '2em', marginTop: '4px', listStyle: 'disc' }}>
                        <li>中藥需與其他藥物或補充品相隔最少2小時服</li>
                        <li>服藥期間必須忌煎炸、油甜、辛辣、生冷之品</li>
                        <li>服後不適，感冒或懷孕請先諮詢醫師</li>
                    </ul>
                </div>
            </div>

            {/* 底部 */}
            <div style={{ borderTop: '1px solid #000', paddingTop: '16px', marginTop: '24px', fontSize: '12px', lineHeight: 1.8 }}>
                <div><span style={{ fontWeight: 700 }}>醫師姓名：</span>{data.doctorName}</div>
                <div><span style={{ fontWeight: 700 }}>註冊編號：</span>{data.doctorRegNo || '—'}</div>
                <div><span style={{ fontWeight: 700 }}>地址：</span>{data.clinicAddress}</div>
                <div><span style={{ fontWeight: 700 }}>電話：</span>{data.clinicPhone}</div>
                <div style={{ textAlign: 'center', marginTop: '20px', fontWeight: 700, fontStyle: 'italic' }}>*喜樂的心乃是良藥*</div>
            </div>
        </div>
    )
}

// ─── 列印容器 wrapper ────────────────────────────────────────────────────────
export function PrintContainer({ children }: { children: React.ReactNode }) {
    return (
        <div className="hidden print:block fixed inset-0 z-[9999] bg-white overflow-auto">
            {children}
        </div>
    )
}
