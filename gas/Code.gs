// ==========================================
// 系統設定
// ==========================================
// 密鑰不要寫在程式碼裡。請到 Apps Script 編輯器：
//   專案設定（齒輪）→ 指令碼屬性 → 新增屬性  名稱 WRITE_TOKEN，值 = 新的長密鑰
// 舊密鑰 "1234567890" 已經外流，請務必更換。
var SHEET_NAME = '工作表1';   // 固定讀寫這個分頁，不用 getActiveSheet()
var HEADERS = ["ID", "任務名稱", "負責人", "開始日期", "工期(天)", "結束日期", "進度%", "前置任務", "父任務ID", "備註", "顏色", "是否里程碑"];
var END_COL = 6; // F 欄「結束日期」：網頁寫入時保留原內容（公式或手動輸入），不覆蓋
// 子任務：工期 0 或 1 天 → 結束日 = 開始日；其餘 = 開始日 + 工期 - 1
// 父任務（I 欄以「無」開頭）：取到下一個父任務之前，所有子任務結束日的最大值
// 如需改用自動計算，可把下面這條公式貼到 F1
var END_FORMULA = '={"結束日期"; LET(d, D2:D, e, E2:E, p, I2:I, isP, LEFT(p, 1)="無", ' +
  'own, IF(d="", "", IF(e<=1, d, d+e-1)), ' +
  'grp, SCAN(0, p, LAMBDA(a, v, IF(LEFT(v, 1)="無", a+1, a))), ' +
  'MAP(own, isP, grp, LAMBDA(o, ip, g, IF(o="", "", IF(ip, LET(m, MAXIFS(own, grp, g, isP, FALSE), IF(m=0, o, m)), o)))))}';

function getSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) throw new Error('找不到分頁：' + SHEET_NAME);
  return sheet;
}

function getToken_() {
  return PropertiesService.getScriptProperties().getProperty('WRITE_TOKEN');
}

function output_(obj, callback) {
  var json = JSON.stringify(obj);
  // JSONP callback 名稱只允許安全字元，避免被注入任意程式碼
  if (callback && /^[A-Za-z_$][\w$]*$/.test(callback)) {
    return ContentService.createTextOutput(callback + '(' + json + ')')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
}

function toDateStr_(v) {
  if (v instanceof Date) {
    return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  return String(v || '');
}

/** "2026-12-16" → Date，讓試算表存成真正的日期（結束日期公式才算得出來） */
function toDate_(s) {
  var m = String(s || '').match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : (s || '');
}

/** 試算表進度 → 0~100 整數（百分比格式儲存格會讀到 0.52） */
function toPercent_(v) {
  if (v === '' || v === null) return 0;
  var s = String(v).trim();
  var n = parseFloat(s);
  if (isNaN(n)) return 0;
  if (typeof v === 'number' && n <= 1) n = n * 100;   // 0.52 → 52、1 → 100
  return Math.max(0, Math.min(100, Math.round(n)));
}

/**
 * GET：公開讀取
 */
function doGet(e) {
  var callback = e && e.parameter ? e.parameter.callback : null;
  try {
    var data = getSheet_().getDataRange().getValues();
    // 依「標題名稱」找欄位，之後再插入/移動欄位也不會讀錯
    var header = data[0].map(function (h) { return String(h).trim(); });
    var idx = {};
    HEADERS.forEach(function (h) { idx[h] = header.indexOf(h); });
    var get = function (row, name) { return idx[name] === -1 ? '' : row[idx[name]]; };

    var tasks = [];
    for (var i = 1; i < data.length; i++) {
      var row = data[i];
      if (!get(row, 'ID') && !get(row, '任務名稱')) continue;
      var parent = get(row, '父任務ID');
      var ms = get(row, '是否里程碑');
      tasks.push({
        id: Number(get(row, 'ID')) || i,
        name: String(get(row, '任務名稱') || ''),
        owner: String(get(row, '負責人') || ''),
        start: toDateStr_(get(row, '開始日期')),
        duration: Number(get(row, '工期(天)')) || 0,
        end: toDateStr_(get(row, '結束日期')),
        progress: toPercent_(get(row, '進度%')),
        predecessor: String(get(row, '前置任務') || '').replace(/#REF!/g, ''),
        parentId: (parent !== '' && parent !== null && !isNaN(parent)) ? Number(parent) : null,
        remark: String(get(row, '備註') || ''),
        color: String(get(row, '顏色') || 'blue'),
        isMilestone: ms === true || String(ms).toLowerCase() === 'true',
        expanded: true
      });
    }
    return output_(tasks, callback);
  } catch (err) {
    return output_({ error: err.message }, callback);
  }
}

/**
 * POST：寫入/覆蓋，必須驗證密鑰
 */
function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return output_({ error: "未接收到資料" });
    }
    var body = JSON.parse(e.postData.contents);

    var token = getToken_();
    if (!token) return output_({ error: "伺服器尚未設定 WRITE_TOKEN" });
    if (!body || body.token !== token) {
      Utilities.sleep(1000); // 拖慢暴力猜測
      return output_({ error: "Unauthorized: 密鑰錯誤，拒絕寫入！" });
    }

    var tasks = body.tasks;
    if (!Array.isArray(tasks)) return output_({ error: "tasks 格式錯誤" });
    // 防呆：避免誤按「清空資料」後把整張表覆蓋成空的
    if (tasks.length === 0 && body.allowEmpty !== true) {
      return output_({ error: "任務清單是空的，已拒絕覆蓋（避免誤刪整張表）" });
    }

    lock.waitLock(20000); // 兩個人同時寫入時排隊，不互相覆蓋
    var sheet = getSheet_();

    // 寫入前先備份一份到「備份_日期時間」分頁
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var backupName = '備份_' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyyMMdd_HHmmss');
    sheet.copyTo(ss).setName(backupName);
    pruneBackups_(ss, 10);

    // F 欄（結束日期）是公式，所以分成 A:E 與 G:L 兩塊寫入
    var left = [], right = [];
    tasks.forEach(function (t) {
      left.push([
        t.id,
        t.name || '',
        t.owner || '',
        toDate_(t.start),
        Number(t.duration) || 0
      ]);
      right.push([
        (Number(t.progress) || 0) / 100,          // 存成比例，配合百分比格式顯示 52%
        t.predecessor || '',
        t.parentId === null || t.parentId === undefined ? '無(最上層副任務)' : t.parentId,
        t.remark || '',
        t.color || 'blue',
        !!t.isMilestone
      ]);
    });

    // 保留 F 欄（結束日期）現有內容：F1 是公式就原樣放回；是手動輸入就依 ID 放回原值
    var lastRow = Math.max(sheet.getLastRow(), 1);
    var keepFormula = sheet.getRange(1, END_COL).getFormula();
    var oldIds = sheet.getRange(1, 1, lastRow, 1).getValues();
    var oldEnd = sheet.getRange(1, END_COL, lastRow, 1).getValues();
    var endById = {};
    for (var r = 1; r < lastRow; r++) endById[String(oldIds[r][0])] = oldEnd[r][0];

    sheet.clearContents();
    sheet.getRange(1, 1, 1, END_COL - 1).setValues([HEADERS.slice(0, END_COL - 1)]);
    sheet.getRange(1, END_COL + 1, 1, HEADERS.length - END_COL).setValues([HEADERS.slice(END_COL)]);
    if (left.length) {
      sheet.getRange(2, 1, left.length, END_COL - 1).setValues(left);       // 一次寫入，比逐列 appendRow 快很多
      sheet.getRange(2, END_COL + 1, right.length, right[0].length).setValues(right);
      sheet.getRange(2, 4, left.length, 1).setNumberFormat('yyyy-mm-dd');
      sheet.getRange(2, END_COL + 1, left.length, 1).setNumberFormat('0%');
    }
    if (keepFormula) {
      sheet.getRange(1, END_COL).setFormula(keepFormula);
    } else {
      sheet.getRange(1, END_COL).setValue('結束日期');
      if (tasks.length) {
        sheet.getRange(2, END_COL, tasks.length, 1).setValues(tasks.map(function (t) {
          var v = endById[String(t.id)];
          return [v === undefined ? '' : v];
        }));
      }
    }
    sheet.getRange(2, END_COL, sheet.getMaxRows() - 1, 1).setNumberFormat('yyyy-mm-dd');

    return output_({ result: "success", count: tasks.length, backup: backupName });
  } catch (err) {
    return output_({ error: err.message });
  } finally {
    lock.releaseLock();
  }
}

/** 只保留最近 keep 份備份分頁 */
function pruneBackups_(ss, keep) {
  var backups = ss.getSheets()
    .filter(function (s) { return s.getName().indexOf('備份_') === 0; })
    .sort(function (a, b) { return a.getName() < b.getName() ? 1 : -1; });
  backups.slice(keep).forEach(function (s) { ss.deleteSheet(s); });
}
