/**
 * BallVerse 籃球記錄台（原：班尼宇宙） — Google 試算表資料庫
 *
 * 把這整段貼到「擴充功能 → Apps Script」的 Code.gs，然後「部署 → 新增部署作業 → 網頁應用程式」：
 *   執行身分：我
 *   誰可以存取：所有人
 *
 * 權限（三種身分）：
 *   - 一般人：不用登入，只能看（比分、賽程、排名、球員數據、球隊名單）。
 *   - 記錄員：可以開始比賽、記錄數據、修改比賽資訊。不能改名單、聯盟、賽程，也不能刪除任何東西。
 *   - 管理者：全部功能。部署這份程式的 Google 帳號（你自己）一定是管理者。
 * 設定方式：打開試算表的「允許名單」分頁，一行一個人：
 *   A 欄 Email、B 欄身分（填「管理者」或「記錄員」，空白當作記錄員）、C 欄備註。刪掉那一行就取消權限。
 *   改了允許名單，最多 1 分鐘後生效。
 * 登入方式：在網站輸入 Email，系統寄 6 位數驗證碼到這個信箱，輸入後這台裝置保持登入 60 天。
 * 更新這份程式後，記得「部署 → 管理部署作業 → 編輯 → 版本選『新版本』→ 部署」，網址不會變。
 */

var SHEET = '資料庫';          // 記錄台內部用的資料表，請不要手動修改內容
var CHUNK = 45000;             // 一個儲存格最多 50,000 字，超過就分欄存放
var MAX_CHUNKS = 20;
var ALLOW = '允許名單';         // A 欄 Email、B 欄身分（管理者／記錄員）、C 欄備註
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
    sh.setFrozenRows(1);
    sh.setColumnWidth(1, 320);
  }
  if (String(sh.getRange(1, 1).getValue()).indexOf('Email（一行一個人）') < 0) {
    sh.getRange(1, 1, 1, 3).setValues([['Email（一行一個人）', '身分（管理者／記錄員）', '備註']]);
  }
  return sh;
}

function ownerEmail_() {
  try { return String(Session.getEffectiveUser().getEmail() || '').trim().toLowerCase(); } catch (err) { return ''; }
}

/** 允許名單：{ email: 'admin' | 'rec' }，快取 60 秒 */
function allowMap_() {
  var cache = CacheService.getScriptCache();
  var raw = cache.get('allowmap');
  if (raw) { try { return JSON.parse(raw); } catch (err) {} }
  var sh = allowSheet_();
  var n = sh.getLastRow() - 1;
  var m = {};
  if (n > 0) {
    var vals = sh.getRange(2, 1, n, 2).getValues();
    for (var i = 0; i < vals.length; i++) {
      var em = String(vals[i][0]).trim().toLowerCase();
      if (!em) continue;
      m[em] = /管理|admin/i.test(String(vals[i][1])) ? 'admin' : 'rec';
    }
  }
  cache.put('allowmap', JSON.stringify(m), 60);
  return m;
}

/** 回傳 'admin'、'rec' 或 ''（不在名單上） */
function roleOf_(email) {
  email = String(email || '').trim().toLowerCase();
  if (!email) return '';
  if (email === ownerEmail_()) return 'admin';
  return allowMap_()[email] || '';
}

/** 登入憑證：回傳 { e: Email, r: 身分 }；憑證無效、過期或已不在允許名單上就回傳 null */
function tokAuth_(tok) {
  tok = String(tok || '');
  if (!/^[A-Za-z0-9\-]{20,80}$/.test(tok)) return null;
  var props = PropertiesService.getScriptProperties();
  var raw = props.getProperty('tok_' + tok);
  if (!raw) return null;
  try {
    var t = JSON.parse(raw);
    if (Date.now() > t.x) { props.deleteProperty('tok_' + tok); return null; }
    var r = roleOf_(t.e);
    return r ? { e: t.e, r: r } : null;
  } catch (err) { return null; }
}

function authOp_(body) {
  var cache = CacheService.getScriptCache();
  var email = String(body.email || '').trim().toLowerCase();
  if (body.op === 'code') {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return out_({ ok: false, err: 'bad_email' });
    if (!roleOf_(email)) return out_({ ok: false, err: 'not_allowed' });
    if (cache.get('cd_' + email)) return out_({ ok: false, err: 'wait' });
    var code = String(Math.floor(100000 + Math.random() * 900000));
    cache.put('code_' + email, JSON.stringify({ c: code, n: 0 }), 600);
    cache.put('cd_' + email, '1', 60);
    try {
      MailApp.sendEmail(email, 'BallVerse 登入驗證碼：' + code,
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
    var role = roleOf_(email);
    if (!role) return out_({ ok: false, err: 'not_allowed' });
    var tok = Utilities.getUuid() + '-' + Utilities.getUuid().slice(0, 8);
    PropertiesService.getScriptProperties().setProperty('tok_' + tok, JSON.stringify({ e: email, x: Date.now() + TOKEN_DAYS * 864e5 }));
    return out_({ ok: true, tok: tok, email: email, role: role });
  }
  if (body.op === 'whoami') {
    var who = tokAuth_(body.tok);
    return who ? out_({ ok: true, email: who.e, role: who.r }) : out_({ ok: false, err: 'auth' });
  }
  if (body.op === 'logout') {
    if (/^[A-Za-z0-9\-]{20,80}$/.test(String(body.tok || ''))) PropertiesService.getScriptProperties().deleteProperty('tok_' + body.tok);
    return out_({ ok: true });
  }
  return out_({ ok: false, err: 'bad_op' });
}

/** GET ?op=list&since=<毫秒>  → 回傳 since 之後有變動的資料（任何人都能讀） */
function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.op === 'ping') return out_({ ok: true, now: Date.now(), pin: false });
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
  return out_({ ok: true, now: now, docs: docs, pin: false });
}

/** POST {op:'set'|'del', path, data, tok}
 *  games/、logs/ 的寫入：記錄員或管理者
 *  teams/（球隊、聯盟）、sched/（賽程）的寫入，以及所有刪除：只有管理者 */
function doPost(e) {
  var body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return out_({ ok: false, err: 'bad_json' }); }
  if (body.op === 'code' || body.op === 'verify' || body.op === 'whoami' || body.op === 'logout') return authOp_(body);
  var path = String(body.path || '');
  if (!/^(teams|games|logs|sched)\/[A-Za-z0-9_\-.:@+~]{1,200}$/.test(path)) return out_({ ok: false, err: 'bad_path' });
  var who = tokAuth_(body.tok);
  if (!who) return out_({ ok: false, err: 'auth' });
  var col = path.split('/')[0];
  var needAdmin = col === 'teams' || col === 'sched' || body.op === 'del';
  if (needAdmin && who.r !== 'admin') return out_({ ok: false, err: 'forbidden' });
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
