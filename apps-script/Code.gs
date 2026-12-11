/**
 * BallVerse 籃球記錄台（原：班尼宇宙） — Google 試算表資料庫
 *
 * 把這整段貼到「擴充功能 → Apps Script」的 Code.gs，然後「部署 → 新增部署作業 → 網頁應用程式」：
 *   執行身分：我
 *   誰可以存取：所有人
 *
 * 想要「記錄密碼」：在 Apps Script 左邊「專案設定 → 指令碼屬性」新增
 *   屬性：PIN   值：你的密碼（例如 8888）
 * 沒設定 PIN 時，任何打開記錄台的人都能記錄。
 *
 * 「賽程（預約比賽）」只有允許名單上的 Email 可以新增或修改：
 *   - 部署這份程式的 Google 帳號（你自己）一定可以。
 *   - 其他人：打開試算表的「允許名單」分頁，在 A 欄一行填一個 Email。刪掉那一行就取消權限。
 *   - 登入方式：在網站輸入 Email，系統寄 6 位數驗證碼到那個信箱，輸入後這台裝置保持登入 60 天。
 * 更新這份程式後，記得「部署 → 管理部署作業 → 編輯 → 版本選『新版本』→ 部署」，網址不會變。
 */

var SHEET = '資料庫';          // 記錄台內部用的資料表，請不要手動修改內容
var CHUNK = 45000;             // 一個儲存格最多 50,000 字，超過就分欄存放
var MAX_CHUNKS = 20;
var ALLOW = '允許名單';         // 可以修改賽程的 Email，A 欄一行一個
var TOKEN_DAYS = 60;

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

function allowSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(ALLOW);
  if (!sh) {
    sh = ss.insertSheet(ALLOW);
    sh.getRange(1, 1, 1, 2).setValues([['可以修改賽程的 Email（一行一個）', '備註']]);
    sh.setFrozenRows(1);
    sh.setColumnWidth(1, 320);
  }
  return sh;
}

function ownerEmail_() {
  try { return String(Session.getEffectiveUser().getEmail() || '').trim().toLowerCase(); } catch (err) { return ''; }
}

function allowed_(email) {
  email = String(email || '').trim().toLowerCase();
  if (!email) return false;
  if (email === ownerEmail_()) return true;
  var sh = allowSheet_();
  var n = sh.getLastRow() - 1;
  if (n < 1) return false;
  var vals = sh.getRange(2, 1, n, 1).getValues();
  for (var i = 0; i < vals.length; i++) if (String(vals[i][0]).trim().toLowerCase() === email) return true;
  return false;
}

/** 登入憑證：回傳仍有效、而且還在允許名單上的 Email；否則回傳空字串 */
function tokEmail_(tok) {
  tok = String(tok || '');
  if (!/^[A-Za-z0-9\-]{20,80}$/.test(tok)) return '';
  var props = PropertiesService.getScriptProperties();
  var raw = props.getProperty('tok_' + tok);
  if (!raw) return '';
  try {
    var t = JSON.parse(raw);
    if (Date.now() > t.x) { props.deleteProperty('tok_' + tok); return ''; }
    return allowed_(t.e) ? t.e : '';
  } catch (err) { return ''; }
}

function authOp_(body) {
  var cache = CacheService.getScriptCache();
  var email = String(body.email || '').trim().toLowerCase();
  if (body.op === 'code') {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return out_({ ok: false, err: 'bad_email' });
    if (!allowed_(email)) return out_({ ok: false, err: 'not_allowed' });
    if (cache.get('cd_' + email)) return out_({ ok: false, err: 'wait' });
    var code = String(Math.floor(100000 + Math.random() * 900000));
    cache.put('code_' + email, JSON.stringify({ c: code, n: 0 }), 600);
    cache.put('cd_' + email, '1', 60);
    try {
      MailApp.sendEmail(email, 'BallVerse 賽程登入驗證碼：' + code,
        '你的驗證碼是 ' + code + '\n\n10 分鐘內有效。如果不是你本人要登入，請忽略這封信。');
    } catch (err) { return out_({ ok: false, err: 'mail' }); }
    return out_({ ok: true });
  }
  if (body.op === 'verify') {
    var raw = cache.get('code_' + email);
    if (!raw) return out_({ ok: false, err: 'expired' });
    var c = JSON.parse(raw);
    if (c.n >= 5) { cache.remove('code_' + email); return out_({ ok: false, err: 'expired' }); }
    if (String(body.code || '').trim() !== c.c) { c.n++; cache.put('code_' + email, JSON.stringify(c), 600); return out_({ ok: false, err: 'bad_code' }); }
    cache.remove('code_' + email);
    if (!allowed_(email)) return out_({ ok: false, err: 'not_allowed' });
    var tok = Utilities.getUuid() + '-' + Utilities.getUuid().slice(0, 8);
    PropertiesService.getScriptProperties().setProperty('tok_' + tok, JSON.stringify({ e: email, x: Date.now() + TOKEN_DAYS * 864e5 }));
    return out_({ ok: true, tok: tok, email: email });
  }
  if (body.op === 'whoami') {
    var em = tokEmail_(body.tok);
    return em ? out_({ ok: true, email: em }) : out_({ ok: false, err: 'auth' });
  }
  if (body.op === 'logout') {
    if (/^[A-Za-z0-9\-]{20,80}$/.test(String(body.tok || ''))) PropertiesService.getScriptProperties().deleteProperty('tok_' + body.tok);
    return out_({ ok: true });
  }
  return out_({ ok: false, err: 'bad_op' });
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
  if (body.op === 'code' || body.op === 'verify' || body.op === 'whoami' || body.op === 'logout') return authOp_(body);
  var PIN = PropertiesService.getScriptProperties().getProperty('PIN');
  if (PIN && String(body.pin || '') !== String(PIN)) return out_({ ok: false, err: 'pin' });
  var path = String(body.path || '');
  if (!/^(teams|games|logs|sched)\/[A-Za-z0-9_\-.:@+~]{1,200}$/.test(path)) return out_({ ok: false, err: 'bad_path' });
  if (path.indexOf('sched/') === 0 && !tokEmail_(body.tok)) return out_({ ok: false, err: 'auth' });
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
