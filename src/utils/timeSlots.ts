/**
 * 依指定間隔生成一天內的可預約時段（HH:mm 格式）。
 * 預設診療時段 09:00–18:30。
 */
export function generateTimeSlots(interval: number = 30, startHour: number = 9, endHour: number = 19): string[] {
    const slots: string[] = []
    let total = startHour * 60
    const end = endHour * 60
    while (total < end) {
        const h = Math.floor(total / 60)
        const m = total % 60
        slots.push(`${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`)
        total += interval
    }
    return slots
}

/**
 * 取得醫師的預約時間間隔，未設定時 fallback 到 30。
 */
export function getDoctorInterval(appointmentInterval?: number | null): number {
    if (!appointmentInterval) return 30
    return [10, 15, 30].includes(appointmentInterval) ? appointmentInterval : 30
}
