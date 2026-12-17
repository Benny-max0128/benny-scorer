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
 *   也可以在網站上管理：用管理者登入後，點右上角「管理者 ✓」→「帳號權限」，就能加人、改身分、移除。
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
  if (body.op === 'users' || body.op === 'setuser' || body.op === 'deluser') return usersOp_(body, email);
  if (body.op === 'logout') {
    if (/^[A-Za-z0-9\-]{20,80}$/.test(String(body.tok || ''))) PropertiesService.getScriptProperties().deleteProperty('tok_' + body.tok);
    return out_({ ok: true });
  }
  return out_({ ok: false, err: 'bad_op' });
}

/** 帳號權限（只有管理者）：users 列出名單；setuser 新增或改身分；deluser 移除。
 *  擁有者（部署這份程式的帳號）一定是管理者，不能改；也不能改自己，避免把自己鎖在外面。 */
function usersOp_(body, email) {
  var me = tokAuth_(body.tok);
  if (!me || me.r !== 'admin') return out_({ ok: false, err: 'forbidden' });
  var owner = ownerEmail_();
  var sh = allowSheet_();
  if (body.op !== 'users') {
    if (!/^[^@\s=+]+@[^@\s]+\.[^@\s]+$/.test(email)) return out_({ ok: false, err: 'bad_email' });
    if (email === owner) return out_({ ok: false, err: 'owner' });
    if (email === me.e) return out_({ ok: false, err: 'self' });
    var lock = LockService.getScriptLock();
    if (!lock.tryLock(20000)) return out_({ ok: false, err: 'busy' });
    try {
      var n0 = sh.getLastRow() - 1, row = -1;
      if (n0 > 0) {
        var ks = sh.getRange(2, 1, n0, 1).getValues();
        for (var i = 0; i < ks.length; i++) if (String(ks[i][0]).trim().toLowerCase() === email) { row = i + 2; break; }
      }
      if (body.op === 'setuser') {
        var lab = body.role === 'admin' ? '管理者' : '記錄員';
        var note = String(body.note == null ? '' : body.note).replace(/[\r\n]+/g, ' ').slice(0, 100);
        if (row < 0) row = sh.getLastRow() + 1;
        else if (body.note == null) note = String(sh.getRange(row, 3).getValue() || '');
        sh.getRange(row, 1, 1, 3).setNumberFormat('@').setValues([[email, lab, note]]);
      } else if (row > 0) {
        sh.deleteRow(row);
      }
    } finally { lock.releaseLock(); }
    CacheService.getScriptCache().remove('allowmap');
  }
  var n = sh.getLastRow() - 1, list = [];
  if (n > 0) {
    var vals = sh.getRange(2, 1, n, 3).getValues();
    for (var j = 0; j < vals.length; j++) {
      var em = String(vals[j][0]).trim().toLowerCase();
      if (!em || em === owner) continue;
      list.push({ email: em, role: /管理|admin/i.test(String(vals[j][1])) ? 'admin' : 'rec', note: String(vals[j][2] || '') });
    }
  }
  return out_({ ok: true, owner: owner, me: me.e, users: list });
}

/** 記錄員可以取消「還沒有任何數據」的比賽（只有先發名單、換人，沒有得分、犯規等紀錄） */
function emptyDel_(sh, path) {
  var n = sh.getLastRow() - 1;
  if (n < 1) return false;
  var col = path.split('/')[0], id = path.slice(col.length + 1);
  var gid = col === 'logs' ? id.split('__')[0] : id;
  var rows = readAll_(sh);
  for (var i = 0; i < rows.length; i++) {
    var p = String(rows[i][0]);
    if (p !== 'games/' + gid && p.indexOf('logs/' + gid + '__') !== 0) continue;
    if (rows[i][2] === true || String(rows[i][2]).toUpperCase() === 'TRUE') continue;
    try {
      var d = JSON.parse(rowJson_(rows[i]));
      var ev = p.indexOf('games/') === 0 ? (d.events || []) : (d.ev || []);
      for (var k = 0; k < ev.length; k++) if (ev[k] && ev[k].k !== 'start' && ev[k].k !== 'sub') return false;
    } catch (err) { return false; }
  }
  return true;
}

/* ---------- 讀取加速（快取） ----------
 * 很多人同時看的時候，每次都重讀整張試算表會很慢，也容易卡住。
 * 改成：先把「每一列的路徑、更新時間」記在快取（10 秒），每一筆資料內容也記在快取（6 小時）。
 * 沒有新變動就直接回空的；有變動也只讀變動的那幾列。手動改試算表最多 10 秒後就看得到。 */
var MX_TTL = 10;
var DOC_TTL = 21600;
var CACHE_MAX = 95000;

function bytes_(s) {
  return s.length + (s.length - s.replace(/[^\x00-\x7f]/g, '').length) * 2;
}

function dkey_(path, up) { return 'd|' + path + '|' + up; }

function isDel_(v) { return v === true || String(v).toUpperCase() === 'TRUE'; }

/** 每一列的 [路徑, 更新時間, 是否刪除, 列號]，快取 10 秒 */
function meta_(sh) {
  var cache = CacheService.getScriptCache();
  var raw = cache.get('mx');
  if (raw) { try { return JSON.parse(raw); } catch (err) {} }
  var n = sh.getLastRow() - 1;
  var m = [];
  if (n > 0) {
    var v = sh.getRange(2, 1, n, 3).getValues();
    for (var i = 0; i < v.length; i++) {
      if (!v[i][0]) continue;
      m.push([String(v[i][0]), Number(v[i][1]), isDel_(v[i][2]) ? 1 : 0, i + 2]);
    }
  }
  var s = JSON.stringify(m);
  if (bytes_(s) < CACHE_MAX) { try { cache.put('mx', s, MX_TTL); } catch (err) {} }
  return m;
}

/** 把一列試算表資料變成回傳格式，順便記進快取 */
function rowDoc_(r, put) {
  var path = String(r[0]), up = Number(r[1]);
  if (isDel_(r[2])) return { path: path, updated: up, deleted: true };
  var json = rowJson_(r);
  try {
    var doc = { path: path, updated: up, data: JSON.parse(json) };
    if (bytes_(json) < CACHE_MAX) put[dkey_(path, up)] = json;
    return doc;
  } catch (err) { return null; }
}

/** GET ?op=list&since=<毫秒>  → 回傳 since 之後有變動的資料（任何人都能讀） */
function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.op === 'ping') return out_({ ok: true, now: Date.now(), pin: false });
  var since = Number(p.since || 0);
  if (!isFinite(since)) since = 0;
  var now = Date.now();
  var sh = sheet_();
  var cache = CacheService.getScriptCache();
  var hit = meta_(sh).filter(function (r) { return r[1] > since; });
  if (!hit.length) return out_({ ok: true, now: now, docs: [], pin: false });
  var keys = [];
  for (var i = 0; i < hit.length; i++) if (!hit[i][2]) keys.push(dkey_(hit[i][0], hit[i][1]));
  var got = {};
  try { if (keys.length) got = cache.getAll(keys) || {}; } catch (err) { got = {}; }
  var out = [], miss = [], put = {};
  for (var j = 0; j < hit.length; j++) {
    var h = hit[j];
    if (h[2]) { out[j] = { path: h[0], updated: h[1], deleted: true }; continue; }
    var js = got[dkey_(h[0], h[1])];
    if (js) { try { out[j] = { path: h[0], updated: h[1], data: JSON.parse(js) }; continue; } catch (err) {} }
    miss.push(j);
  }
  if (miss.length) {
    var w = Math.min(sh.getLastColumn(), 3 + MAX_CHUNKS);
    var full = null;
    if (miss.length <= 6) {
      for (var k = 0; k < miss.length; k++) {
        var m = hit[miss[k]];
        var row = sh.getRange(m[3], 1, 1, w).getValues()[0];
        if (String(row[0]) !== m[0]) { full = true; break; }
        out[miss[k]] = rowDoc_(row, put);
      }
    } else full = true;
    if (full) {
      var rows = readAll_(sh), byPath = {};
      for (var a = 0; a < rows.length; a++) if (rows[a][0]) byPath[String(rows[a][0])] = rows[a];
      for (var b = 0; b < miss.length; b++) {
        var r2 = byPath[hit[miss[b]][0]];
        out[miss[b]] = r2 ? rowDoc_(r2, put) : null;
      }
    }
  }
  try { if (Object.keys(put).length) cache.putAll(put, DOC_TTL); } catch (err) {}
  var docs = [];
  for (var c = 0; c < out.length; c++) if (out[c]) docs.push(out[c]);
  return out_({ ok: true, now: now, docs: docs, pin: false });
}

/** POST {op:'set'|'del', path, data, tok}
 *  games/、logs/ 的寫入：記錄員或管理者
 *  teams/（球隊、聯盟）、sched/（賽程）的寫入，以及所有刪除：只有管理者 */
function doPost(e) {
  var body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return out_({ ok: false, err: 'bad_json' }); }
  if (/^(code|verify|whoami|logout|users|setuser|deluser)$/.test(String(body.op))) return authOp_(body);
  var path = String(body.path || '');
  if (!/^(teams|games|logs|sched)\/[A-Za-z0-9_\-.:@+~]{1,200}$/.test(path)) return out_({ ok: false, err: 'bad_path' });
  var who = tokAuth_(body.tok);
  if (!who) return out_({ ok: false, err: 'auth' });
  var col = path.split('/')[0];
  var needAdmin = col === 'teams' || col === 'sched' || body.op === 'del';
  if (needAdmin && who.r !== 'admin') {
    var okEmpty = body.op === 'del' && (col === 'games' || col === 'logs') && emptyDel_(sheet_(), path);
    if (!okEmpty) return out_({ ok: false, err: 'forbidden' });
  }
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
    try {
      var cache = CacheService.getScriptCache();
      cache.remove('mx');
      if (body.op === 'set' && bytes_(json) < CACHE_MAX) cache.put(dkey_(path, now), json, DOC_TTL);
    } catch (err) {}
    return out_({ ok: true, now: now });
  } finally {
    lock.releaseLock();
  }
}
