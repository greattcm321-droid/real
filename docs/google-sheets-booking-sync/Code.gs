/**
 * Google Sheets「Booking List」→ 診症系統即時同步
 *
 * 安裝：見同目錄 README.md（貼入 Apps Script、設定 Script Properties、執行 setup()）。
 *
 * Script Properties：
 *   SHEETS_SYNC_URL    — Edge Function 接口 URL
 *   SHEETS_SYNC_SECRET — 同 Edge Function secrets 入 SHEETS_SYNC_SECRET 一致
 *
 * 運作：installable onEdit trigger；護士改任何一行（非同步結果欄）即送該行
 * 資料去接口，並將回傳（系統ID／同步狀態／同步訊息／最後同步時間）寫返同行。
 */

var HEADER_ALIASES = {
  date: ['日期', 'date'],
  time: ['時間', 'time'],
  doctor: ['醫師', 'doctor', '醫生'],
  name: ['姓名', '病人', 'patient', 'name'],
  phone: ['電話', 'phone', '聯絡電話'],
  status: ['狀態', 'status'],
  note: ['備註', 'notes', 'note'],
  systemId: ['系統id', 'system id', 'systemid'],
  syncStatus: ['同步狀態', 'sync status', 'syncstatus'],
  syncMessage: ['同步訊息', 'sync message', 'syncmessage'],
  lastSync: ['最後同步', 'last sync', 'lastsync']
};

var RESULT_COLUMNS = [];
Object.keys(HEADER_ALIASES).forEach(function (k) {
  if (['systemId', 'syncStatus', 'syncMessage', 'lastSync'].indexOf(k) !== -1) {
    HEADER_ALIASES[k].forEach(function (a) { RESULT_COLUMNS.push(a); });
  }
});

var CANCELLED_WORDS = ['已取消', '取消', 'cancelled', 'canceled'];

function isCancelledStatus(v) {
  if (v === null || v === undefined) return false;
  return CANCELLED_WORDS.indexOf(String(v).trim().toLowerCase()) !== -1;
}

function isResultColumn(header) {
  return RESULT_COLUMNS.indexOf(String(header).trim().toLowerCase()) !== -1;
}

function getProps_() {
  return PropertiesService.getScriptProperties();
}

/** 一次性執行：建立 installable onEdit trigger（避免重複） */
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var existing = ScriptApp.getProjectTriggers();
  for (var i = 0; i < existing.length; i++) {
    if (existing[i].getHandlerFunction() === 'onEditInstallable' &&
        existing[i].getEventType() === ScriptApp.EventType.ON_EDIT) {
      SpreadsheetApp.getUi().alert('同步 trigger 已存在，無需重複安裝。');
      return;
    }
  }
  ScriptApp.newTrigger('onEditInstallable')
    .forSpreadsheet(ss)
    .onEdit()
    .create();
  SpreadsheetApp.getUi().alert('安裝完成：已建立 onEdit 同步 trigger。');
}

/** installable trigger 入口（UrlFetchApp 需要呢個，simple trigger 做唔到） */
function onEditInstallable(e) {
  try {
    handleEdit_(e);
  } catch (err) {
    console.error('sheets-booking-sync error:', err && err.stack ? err.stack : err);
  }
}

function handleEdit_(e) {
  if (!e || !e.range) return;
  var sheet = e.range.getSheet();
  var row = e.range.getRow();
  if (row <= 1) return; // 表頭行

  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var headerNorm = headers.map(function (h) { return String(h).trim().toLowerCase(); });

  // 改嘅係同步結果欄 → 唔觸發，防無限循環
  var colIdx = e.range.getColumn() - 1;
  if (colIdx >= 0 && colIdx < headerNorm.length && isResultColumn(headers[colIdx])) {
    return;
  }

  processRow_(sheet, row, headerNorm);
}

function processRow_(sheet, row, headerNorm) {
  var props = getProps_();
  var url = props.getProperty('SHEETS_SYNC_URL');
  var secret = props.getProperty('SHEETS_SYNC_SECRET');
  if (!url || !secret) {
    sheet.getRange(row, colFor_(headerNorm, 'syncStatus')).setValue('error');
    sheet.getRange(row, colFor_(headerNorm, 'syncMessage')).setValue('未設定 SHEETS_SYNC_URL / SHEETS_SYNC_SECRET');
    return;
  }

  var width = Math.max(sheet.getLastColumn(), 1);
  var rowData = sheet.getRange(row, 1, 1, width).getValues()[0];

  // 整行空白 → 唔送
  var hasData = rowData.some(function (c) { return String(c).trim() !== ''; });
  if (!hasData) return;

  var get = function (key) {
    var aliases = HEADER_ALIASES[key];
    for (var i = 0; i < headerNorm.length; i++) {
      if (aliases.indexOf(headerNorm[i]) !== -1) return rowData[i];
    }
    return '';
  };

  // spreadsheet id + sheet 名 + row 做防重 key（Apps Script 無 system_id 時用）
  var externalKey = SpreadsheetApp.getActiveSpreadsheet().getId() +
    '|' + sheet.getName() + '|' + row;

  var payload = {
    external_key: externalKey,
    spreadsheet_id: SpreadsheetApp.getActiveSpreadsheet().getId(),
    sheet_name: sheet.getName(),
    row_number: row,
    date: String(get('date')).trim(),
    time: String(get('time')).trim(),
    doctor: String(get('doctor')).trim(),
    patient_name: String(get('name')).trim(),
    patient_phone: String(get('phone')).trim(),
    status: String(get('status')).trim(),
    note: String(get('note')).trim(),
    system_id: String(get('systemId')).trim()
  };

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) {
    sheet.getRange(row, colFor_(headerNorm, 'syncStatus')).setValue('error');
    sheet.getRange(row, colFor_(headerNorm, 'syncMessage')).setValue('無法取得鎖（其他同步進行中），請稍後再改一次');
    return;
  }

  try {
    var res = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/json',
      headers: { 'x-sync-secret': secret },
      payload: JSON.stringify(payload),
      muteHttpExceptions: true,
      followRedirects: false
    });
    var body = {};
    try { body = JSON.parse(res.getContentText()); } catch (ignore) {}
    var status = body.status || (res.getResponseCode() === 200 ? 'error' : 'error');
    sheet.getRange(row, colFor_(headerNorm, 'systemId')).setValue(body.system_id || '');
    sheet.getRange(row, colFor_(headerNorm, 'syncStatus')).setValue(status);
    sheet.getRange(row, colFor_(headerNorm, 'syncMessage')).setValue(body.message || '');
    sheet.getRange(row, colFor_(headerNorm, 'lastSync')).setValue(new Date().toISOString());
  } catch (err) {
    sheet.getRange(row, colFor_(headerNorm, 'syncStatus')).setValue('error');
    sheet.getRange(row, colFor_(headerNorm, 'syncMessage')).setValue('無法連接同步接口：' + (err && err.message ? err.message : err));
  } finally {
    lock.releaseLock();
  }
}

function colFor_(headerNorm, key) {
  var aliases = HEADER_ALIASES[key];
  for (var i = 0; i < headerNorm.length; i++) {
    if (aliases.indexOf(headerNorm[i]) !== -1) return i + 1;
  }
  // 無對應表頭：寫入最尾一欄之後（Apps Script 會自動擴展）
  return headerNorm.length + 1;
}
