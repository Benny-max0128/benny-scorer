/**
 * 班尼宇宙 籃球記錄台 — Google 試算表資料庫
 *
 * 把這整段貼到「擴充功能 → Apps Script」的 Code.gs，然後「部署 → 新增部署作業 → 網頁應用程式」：
 *   執行身分：我
 *   誰可以存取：所有人
 *
 * 想要「記錄密碼」：在 Apps Script 左邊「專案設定 → 指令碼屬性」新增
 *   屬性：PIN   值：你的密碼（例如 8888）
 * 沒設定 PIN 時，任何打開記錄台的人都能記錄。
 */

var SHEET = '資料庫';          // 記錄台內部用的資料表，請不要手動修改內容
var CHUNK = 45000;             // 一個儲存格最多 50,000 字，超過就分欄存放
var MAX_CHUNKS = 20;

function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET);
  if (!sh) {
    sh = ss.insertSheet(SHEET);
    sh.getRange(1, 1, 1, 4).setValues([['path', 'updated', 'deleted', 'json']]);
    sh.setFrozenRows(1);
  }
  return sh;
}

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function readAll_(sh) {
  var n = sh.getLastRow() - 1;
  if (n < 1) return [];
  var w = Math.min(sh.getLastColumn(), 3 + MAX_CHUNKS);
  return sh.getRange(2, 1, n, w).getValues();
}

function rowJson_(r) {
  var s = '';
  for (var i = 3; i < r.length; i++) s += r[i] || '';
  return s;
}

/** GET ?op=list&since=<毫秒>  → 回傳 since 之後有變動的資料 */
function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.op === 'ping') return out_({ ok: true, now: Date.now(), pin: !!PropertiesService.getScriptProperties().getProperty('PIN') });
  var since = Number(p.since || 0);
  var rows = readAll_(sheet_());
  var docs = [];
  var now = Date.now();
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    if (!r[0] || Number(r[1]) <= since) continue;
    var up = Number(r[1]);
    if (r[2] === true || String(r[2]).toUpperCase() === 'TRUE') { docs.push({ path: String(r[0]), updated: up, deleted: true }); continue; }
    try { docs.push({ path: String(r[0]), updated: up, data: JSON.parse(rowJson_(r)) }); } catch (err) {}
  }
  return out_({ ok: true, now: now, docs: docs, pin: !!PropertiesService.getScriptProperties().getProperty('PIN') });
}

/** POST {op:'set'|'del', path, data, pin} */
function doPost(e) {
  var body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return out_({ ok: false, err: 'bad_json' }); }
  var PIN = PropertiesService.getScriptProperties().getProperty('PIN');
  if (PIN && String(body.pin || '') !== String(PIN)) return out_({ ok: false, err: 'pin' });
  var path = String(body.path || '');
  if (!/^(teams|games|logs)\/[A-Za-z0-9_\-.:@+~]{1,200}$/.test(path)) return out_({ ok: false, err: 'bad_path' });
  var json = '';
  if (body.op === 'set') {
    json = JSON.stringify(body.data || {});
    if (json.length > CHUNK * MAX_CHUNKS) return out_({ ok: false, err: 'too_large' });
  } else if (body.op !== 'del') {
    return out_({ ok: false, err: 'bad_op' });
  }
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return out_({ ok: false, err: 'busy' });
  try {
    var sh = sheet_();
    var n = sh.getLastRow() - 1;
    var row = -1;
    if (n > 0) {
      var keys = sh.getRange(2, 1, n, 1).getValues();
      for (var i = 0; i < keys.length; i++) if (String(keys[i][0]) === path) { row = i + 2; break; }
    }
    if (row < 0) row = sh.getLastRow() + 1;
    var now = Date.now();
    var parts = [];
    for (var j = 0; j < json.length; j += CHUNK) parts.push(json.slice(j, j + CHUNK));
    var vals = [path, now, body.op === 'del'];
    for (var k = 0; k < MAX_CHUNKS; k++) vals.push(parts[k] || '');
    sh.getRange(row, 1, 1, vals.length).setNumberFormat('@').setValues([vals.map(String)]);
    sh.getRange(row, 2).setNumberFormat('0').setValue(now);
    sh.getRange(row, 3).setValue(body.op === 'del');
    return out_({ ok: true, now: now });
  } finally {
    lock.releaseLock();
  }
}
