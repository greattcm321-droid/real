import { createClient } from 'npm:@supabase/supabase-js@2.39.3'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey, x-sync-secret',
}

// ── 常數時間比較（防 timing attack）─────────────────────────────────────────
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) {
    // 比較一次假 digest，令長度唔同情況嘅耗時接近
    let diff = a.length ^ b.length
    const len = Math.max(a.length, b.length)
    for (let i = 0; i < len; i++) {
      diff |= (a.charCodeAt(i % a.length) || 0) ^ (b.charCodeAt(i % b.length) || 0)
    }
    return diff === 0 ? false : false
  }
  let diff = 0
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  }
  return diff === 0
}

interface SyncRequest {
  external_key?: string
  spreadsheet_id?: string
  sheet_name?: string
  row_number?: number
  date?: string
  time?: string
  doctor?: string
  patient_name?: string
  patient_phone?: string
  status?: string
  note?: string
  system_id?: string
}

// 業務常數 — 如正式項目識別同呢度唔同，要改（已喺報告列明）
const CLINIC_ID = 'great-001'
const DOCTOR_LABEL_MAP: Record<string, string> = {
  '劉醫師': '劉醫師',
  '劉': '劉醫師',
  '黃醫師': '黃醫師',
  '黃': '黃醫師',
}

const CANCELLED_WORDS = ['已取消', '取消', 'cancelled', 'canceled']

function isCancelled(v: string): boolean {
  return CANCELLED_WORDS.includes(v.trim().toLowerCase())
}

function json(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 200, headers: corsHeaders })
  }

  try {
    // ── 驗證密鑰（server-side secret）───────────────────────────────────────
    const secret = Deno.env.get('SHEETS_SYNC_SECRET')
    if (!secret) {
      return json(500, { ok: false, status: 'error', message: '同步未設定（SHEETS_SYNC_SECRET 未配置）' })
    }
    const provided = req.headers.get('x-sync-secret') ||
      (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '')
    if (!provided || !safeEqual(provided, secret)) {
      return json(401, { ok: false, status: 'error', message: '驗證失敗' })
    }

    // ── 讀取＋基本輸入驗證 ─────────────────────────────────────────────────
    let body: SyncRequest
    try {
      body = await req.json()
    } catch {
      return json(400, { ok: false, status: 'error', message: '請求必須係 JSON' })
    }

    const externalKey = (body.external_key || '').trim()
    if (!externalKey) {
      return json(400, { ok: false, status: 'error', message: '缺少 external_key（防重鍵）' })
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      { auth: { autoRefreshToken: false, persistSession: false } },
    )

    const recordSync = async (
      syncStatus: string,
      message: string,
      systemId: string | null,
      payload: SyncRequest,
    ): Promise<void> => {
      await supabase.from('sheets_booking_sync').upsert({
        clinic_id: CLINIC_ID,
        external_key: externalKey,
        system_id: systemId,
        sync_status: syncStatus,
        last_message: message,
        last_payload: payload as unknown as Record<string, unknown>,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'external_key' })
    }

    const cancelled = isCancelled(body.status || '')

    // ── 取消：標記 cancelled 釋放時段 ─────────────────────────────────────
    if (cancelled) {
      // 優先用 system_id 搵，否則用 external_key 反查
      let apptId: string | null = (body.system_id || '').trim() || null
      if (!apptId) {
        const { data: syncRow } = await supabase
          .from('sheets_booking_sync')
          .select('system_id')
          .eq('external_key', externalKey)
          .maybeSingle()
        apptId = syncRow?.system_id || null
      }
      if (!apptId) {
        await recordSync('cancelled', '找不到對應系統預約，視為已取消（無需釋放）', null, body)
        return json(200, { ok: true, status: 'cancelled', system_id: null, message: '找不到對應系統預約，視為已取消' })
      }
      const { error: updErr } = await supabase
        .from('appointments')
        .update({ status: 'cancelled' })
        .eq('id', apptId)
        .eq('clinic_id', CLINIC_ID)
        .eq('source', 'external')
      if (updErr) {
        await recordSync('error', '取消失敗：資料庫更新錯誤', apptId, body)
        return json(500, { ok: false, status: 'error', message: '取消失敗' })
      }
      await recordSync('cancelled', '已取消並釋放時段', apptId, body)
      return json(200, { ok: true, status: 'cancelled', system_id: apptId, message: '已取消並釋放時段' })
    }

    // ── 新增／改期：驗證必填、日期時間格式 ─────────────────────────────────
    const date = (body.date || '').trim() // 預期 YYYY-MM-DD 或 Sheets 日期字串
    const time = (body.time || '').trim() // 預期 HH:mm 或 Sheets 時間字串
    const patientName = (body.patient_name || '').trim()
    const patientPhone = (body.patient_phone || '').trim()
    const doctorLabel = DOCTOR_LABEL_MAP[(body.doctor || '').trim()]
    const normalizedDate = date.replace(/[\/]/g, '-')
    const dateOk = /^\d{4}-\d{2}-\d{2}$/.test(normalizedDate)
    const timeMatch = time.match(/(\d{1,2}):(\d{2})/)
    const timeOk = !!timeMatch && Number(timeMatch[1]) < 24 && Number(timeMatch[2]) < 60

    if (!dateOk) {
      await recordSync('error', '日期格式無效（需 YYYY-MM-DD）', null, body)
      return json(400, { ok: false, status: 'error', message: '日期格式無效（需 YYYY-MM-DD）' })
    }
    if (!timeOk) {
      await recordSync('error', '時間格式無效（需 HH:mm）', null, body)
      return json(400, { ok: false, status: 'error', message: '時間格式無效（需 HH:mm）' })
    }
    if (!doctorLabel) {
      await recordSync('error', '醫師名稱無法識別', null, body)
      return json(400, { ok: false, status: 'error', message: '醫師名稱無法識別（需 劉醫師/黃醫師）' })
    }
    if (!patientName || !patientPhone) {
      await recordSync('needs_review', '姓名或電話缺失，需人工確認', null, body)
      return json(200, { ok: true, status: 'needs_review', system_id: null, message: '姓名或電話缺失，需人工確認' })
    }

    const scheduledAt = `${normalizedDate}T${timeMatch![1].padStart(2, '0')}:${timeMatch![2]}:00+08:00`
    const dateStr = normalizedDate

    // ── 醫師識別（doctor_label → users.id）───────────────────────────────
    const { data: doctorRow, error: doctorErr } = await supabase
      .from('users')
      .select('id, name, email')
      .eq('role', 'doctor')
      .or(`name.eq.${doctorLabel},email.ilike.${doctorLabel === '劉醫師' ? 'tcmlau@%' : 'tcmwong@%'}`)
      .limit(1)
      .maybeSingle()
    if (doctorErr || !doctorRow) {
      await recordSync('error', '醫師帳號不存在', null, body)
      return json(500, { ok: false, status: 'error', message: '醫師帳號不存在' })
    }
    const doctorId = doctorRow.id as string

    // ── 防重：external_key → 現有 appointment ─────────────────────────────
    const { data: existingSync } = await supabase
      .from('sheets_booking_sync')
      .select('system_id')
      .eq('external_key', externalKey)
      .maybeSingle()
    let existingApptId: string | null = existingSync?.system_id || null

    // 優先用傳入 system_id（Apps Script 寫回後同一行再改期）
    const passedSystemId = (body.system_id || '').trim()
    if (!existingApptId && passedSystemId) {
      const { data: apptRow } = await supabase
        .from('appointments')
        .select('id')
        .eq('id', passedSystemId)
        .eq('clinic_id', CLINIC_ID)
        .eq('source', 'external')
        .maybeSingle()
      existingApptId = apptRow?.id || null
    }

    // ── 病人配對：電話＋姓名完全吻合先綁；唔清唔估 ────────────────────────
    let patientId: string | null = null
    let needsReview = false
    let reviewMsg = ''
    if (patientPhone && patientName) {
      const { data: matches, error: patErr } = await supabase
        .from('patients')
        .select('id, name, phone')
        .eq('clinic_id', CLINIC_ID)
        .eq('phone', patientPhone)
      if (patErr) {
        await recordSync('error', '病人查詢失敗', existingApptId, body)
        return json(500, { ok: false, status: 'error', message: '病人查詢失敗' })
      }
      const exact = (matches || []).filter(m => (m.name || '').trim() === patientName)
      if (exact.length === 1) {
        patientId = exact[0].id as string
      } else if (exact.length > 1) {
        needsReview = true
        reviewMsg = '多個姓名電話吻合病人，需人工確認'
      } else {
        // 無完全吻合 → 唔綁、唔建病人，照佔時段，標記待處理
        needsReview = (matches || []).length > 0
          ? '電話有紀錄但姓名唔吻合，需人工確認'
          : '無此電話病人，需人工確認／建立病人紀錄'
      }
    }

    // ── 衝突檢查：同日同醫師同時段已有非取消預約 → conflict ────────────────
    const { data: conflicts, error: confErr } = await supabase
      .from('appointments')
      .select('id, scheduled_at')
      .eq('clinic_id', CLINIC_ID)
      .eq('doctor_id', doctorId)
      .eq('date_str', dateStr)
      .neq('status', 'cancelled')
      .eq('scheduled_at', scheduledAt)
    if (confErr) {
      await recordSync('error', '衝突檢查失敗', existingApptId, body)
      return json(500, { ok: false, status: 'error', message: '衝突檢查失敗' })
    }
    const conflictRows = (conflicts || []).filter(c => c.id !== existingApptId)
    if (conflictRows.length > 0) {
      await recordSync('conflict', '該時段已被預約（同醫師同日同時）', existingApptId, body)
      return json(200, { ok: false, status: 'conflict', system_id: existingApptId, message: '該時段已被預約，請改期' })
    }

    // ── 寫入：upsert 一筆 appointment ────────────────────────────────────
    const apptPayload = {
      clinic_id: CLINIC_ID,
      patient_id: patientId || '',
      patient_name: patientName,
      doctor_id: doctorId,
      scheduled_at: scheduledAt,
      date_str: dateStr,
      duration: 30,
      status: 'pending',
      dispense_status: 'pending',
      payment_status: 'pending',
      type: 'initial',
      notes: (body.note || '').trim(),
      source: 'external',
      external_booking_id: externalKey,
    }

    let systemId: string
    let syncStatus: string
    let message: string
    if (existingApptId) {
      const { data: updRow, error: updErr } = await supabase
        .from('appointments')
        .update(apptPayload)
        .eq('id', existingApptId)
        .eq('clinic_id', CLINIC_ID)
        .eq('source', 'external')
        .select('id')
        .maybeSingle()
      if (updErr || !updRow) {
        await recordSync('error', '更新失敗', existingApptId, body)
        return json(500, { ok: false, status: 'error', message: '更新失敗' })
      }
      systemId = existingApptId
      syncStatus = 'updated'
      message = '已更新預約'
    } else {
      const { data: insRow, error: insErr } = await supabase
        .from('appointments')
        .insert(apptPayload)
        .select('id')
        .single()
      if (insErr || !insRow) {
        await recordSync('error', '建立失敗', null, body)
        return json(500, { ok: false, status: 'error', message: '建立失敗' })
      }
      systemId = insRow.id as string
      syncStatus = 'created'
      message = '已建立預約'
    }

    if (needsReview) {
      syncStatus = 'needs_review'
      message = `${message}；${reviewMsg}（時段已佔用，病人未綁定）`
    }

    await recordSync(syncStatus, message, systemId, body)
    return json(200, { ok: true, status: syncStatus, system_id: systemId, message })
  } catch (err) {
    console.error('sheets-booking-sync error:', err)
    return json(500, { ok: false, status: 'error', message: '內部錯誤，請稍後再試' })
  }
})
