# Google Sheets「Booking List」同步 — 部署手冊

呢個目錄保存 Google Sheets Apps Script 同步方案嘅檔案副本，方便版本管理。
真正的安裝係喺 Google Sheets Apps Script 編輯器內貼上 `Code.gs`。

## 檔案

- `Code.gs` — 完整 Apps Script，直接貼上 Booking List 嘅 Apps Script 編輯器。
- 邊個 Edge Function 接收：`supabase/functions/sheets-booking-sync/index.ts`。

## 預期欄位（表頭，中英文別名均支援）

| 欄位 | 可接受表頭 |
|---|---|
| 日期 | 日期 / Date |
| 時間 | 時間 / Time |
| 醫師 | 醫師 / Doctor |
| 姓名 | 姓名 / 病人 / Patient |
| 電話 | 電話 / Phone |
| 狀態 | 狀態 / Status |
| 備註 | 備註 / Notes |
| 系統ID | 系統ID / System ID（同步結果寫回，勿手改） |
| 同步狀態 | 同步狀態 / Sync Status（同步結果寫回，勿手改） |
| 同步訊息 | 同步訊息 / Sync Message（同步結果寫回，勿手改） |
| 最後同步 | 最後同步 / Last Sync（同步結果寫回，勿手改） |

狀態欄寫「已取消 / 取消 / cancelled」（不分大小寫）＝取消預約、釋放時段；
清空或「已預約 / booked」＝新增／更新。

## 安裝步驟（一次性）

1. 開 Google Sheets「Booking List」→ 擴充功能 → Apps Script。
2. 將 `Code.gs` 完整貼上，取代預設內容，儲存。
3. 右上「專案設定」→ Script Properties 新增兩個項目：
   - `SHEETS_SYNC_URL`：Edge Function 部署後嘅 URL
     （`https://<project-ref>.supabase.co/functions/v1/sheets-booking-sync`）
   - `SHEETS_SYNC_SECRET`：同 Supabase Edge Function secrets 入設定嘅
     `SHEETS_SYNC_SECRET` 一樣嘅密鑰值（自行生成長隨機字串，勿提交入 repo）。
4. 返回編輯器，揀 `setup` 函數 →「執行」，首次會要求授權，批准。
   `setup` 會建立 installable onEdit trigger 並檢查重複（唔會建多個）。
5. 測試：喺 Booking List 改任何一行資料，等幾秒，該行「同步狀態」「系統ID」
   應自動填上。取消測試：狀態欄改「已取消」，「同步狀態」應變 `cancelled`。

## 注意

- 撳「同步狀態」等結果欄位唔會觸發同步（避免無限循環）。
- 每次編輯只送該行；用 LockService 防併發。
- Apps Script 用 UrlFetchApp 呼叫 Edge Function，需要上述授權一次。
