/**
 * Prospect Intelligence Sales workspace — Google Apps Script Web App
 *
 * ระบบล็อกอิน: อีเมล + รหัสผ่าน (เก็บ hash ใน Google Sheet)
 * - Admin 4 บัญชี (ดู ADMIN_EMAILS) จัดการผู้ใช้ได้
 * - รหัสผ่านสร้างอัตโนมัติจากหน้า User Management (แสดงครั้งเดียว)
 * - Session เก็บใน Script Properties (12 ชม.)
 */

var APP_TITLE = 'Prospect Intelligence Sales workspace';
var SHEET_FILE_NAME = 'Prospect Intelligence - Users';
var SHEET_TAB = 'Users';
var LEVELS = ['admin', 'bu', 'head', 'sup', 'sale', 'agent'];
var LEVEL_LABELS = {
  admin: 'L1 · Admin',
  bu: 'L2 · BU',
  head: 'L3 · Head Team',
  sup: 'L4 · Supervisor',
  sale: 'L5 · AE',
  agent: 'L6 · ตัวแทน / MCN'
};
function levelN_(level) {
  var i = LEVELS.indexOf(String(level || '').toLowerCase());
  return i < 0 ? LEVELS.length : i + 1;
}
var ADMIN_EMAILS = [
  'aodpongtaptsr@gmail.com'   /* Dev — บัญชี Admin หลักที่ล็อกไว้ (ห้ามลดระดับ/ปิด/ลบ) */
];
// บัญชีที่เป็น "Head Sale" (L3 · Head Team) — ไม่ใช่ Admin หลัก
var HEAD_SALES_EMAILS = [
  'sittharphon.1994@gmail.com',
  'chanphaphat.k@gmail.com'
];
var SEED_PASSWORD = 'Tsr@2026';          // รหัสเริ่มต้นของ admin (แนะนำให้รีเซ็ตทันที)
var SESSION_PROP = 'SESSIONS';
var SESSION_TTL_MS = 12 * 3600 * 1000;

/* ---------------- BI Dashboard: ข้อมูลกลางใน Google Sheet ----------------
   ใช้สิทธิ์ "spreadsheets" ที่ระบบมีอยู่แล้ว (ไม่ต้องขอสิทธิ์ Drive เพิ่ม) */
var BI_DATA_SHEET_NAME = 'BI Snapshot';
var BI_CHUNK = 50000;   /* ขนาดชิ้นข้อความต่อ 1 cell (จำกัด cell 50,000 ตัวอักษร) */

function biSheet_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('BI_SHEET_ID');
  var ss = null;
  if (id) { try { ss = SpreadsheetApp.openById(id); } catch (e) { ss = null; } }
  if (!ss) {
    ss = SpreadsheetApp.create(BI_DATA_SHEET_NAME);
    props.setProperty('BI_SHEET_ID', ss.getId());
  }
  return ss;
}

function readBiJson_() {
  var ss = biSheet_();
  var sh = ss.getSheetByName('Data');
  if (!sh) return null;
  var last = sh.getLastRow();
  if (!last) return null;
  var vals = sh.getRange(1, 1, last, 1).getValues();
  var s = '';
  for (var i = 0; i < vals.length; i++) s += String(vals[i][0] || '');
  return s || null;
}

/* อ่าน snapshot จาก Supabase Storage — null ถ้าไม่มี/ใช้ไม่ได้ */
function readBiFromStorage_() {
  try { return sbStorageGet_(SB_BI_BUCKET, SB_BI_OBJECT); } catch (e) { return null; }
}

/* เขียน snapshot ลง Supabase Storage — คืน true สำเร็จ */
function writeBiToStorage_(json) {
  try { return sbStoragePut_(SB_BI_BUCKET, SB_BI_OBJECT, json); } catch (e) { return false; }
}

/* เทียบ stamp ของ JSON snapshot — คืนตัวเลขสำหรับเลือกอันที่ใหม่กว่า */
function biStamp_(json) {
  try {
    var m = String(json || '').match(/"stamp":"([^"]*)"/);
    return m ? Number(String(m[1]).replace(/\D/g, '')) : 0;
  } catch (e) { return 0; }
}

/* GET: ส่งข้อมูลกลาง (JSON) กลับ — รองรับทั้ง fetch และ JSONP (callback)
   อ่านทั้ง Supabase Storage และ Google Sheet แล้วเลือกอันที่ใหม่กว่า
   (กันกรณี upload ไปลงแค่ที่ใดที่หนึ่งแล้วข้อมูลเก่ามาบังข้อมูลใหม่) */
function biData_(cb) {
  var supabaseJson = readBiFromStorage_();
  var sheetJson = readBiJson_();
  var json = null;
  if (supabaseJson && sheetJson) {
    json = biStamp_(supabaseJson) >= biStamp_(sheetJson) ? supabaseJson : sheetJson;
  } else {
    json = supabaseJson || sheetJson;
  }
  var body = json || JSON.stringify({ ok: false, error: 'ยังไม่มีข้อมูลกลาง (ยังไม่มีใครกด “อัปเดตกลาง”)' });
  if (cb) {
    return ContentService.createTextOutput(cb + '(' + body + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(body).setMimeType(ContentService.MimeType.JSON);
}

/* ---------------- BI upload log (วินิจฉัยปัญหาการอัปเดต) ---------------- */
function biUploadLog_(entry) {
  try {
    var props = PropertiesService.getScriptProperties();
    var arr = [];
    try { arr = JSON.parse(props.getProperty('BI_UPLOAD_LOG') || '[]'); } catch (e) { arr = []; }
    arr.push(entry);
    if (arr.length > 30) arr = arr.slice(-30);
    props.setProperty('BI_UPLOAD_LOG', JSON.stringify(arr));
  } catch (e) {}
}

function biUploadLogs_(cb) {
  var props = PropertiesService.getScriptProperties();
  var s = props.getProperty('BI_UPLOAD_LOG') || '[]';
  if (cb) return ContentService.createTextOutput(cb + '(' + s + ');').setMimeType(ContentService.MimeType.JAVASCRIPT);
  return ContentService.createTextOutput(s).setMimeType(ContentService.MimeType.JSON);
}

/* POST: บันทึกข้อมูลกลาง (Supabase Storage หลัก + Google Sheet backup)
   เรียกจากหน้า BI ตอนกด “อัปเดตกลาง” */
function biUpload_(p) {
  var json = String(p.json || '');
  if (!json) { biUploadLog_({ at: new Date().toISOString(), step: 'no-json' }); return { ok: false, error: 'ไม่มีข้อมูลที่จะอัปโหลด' }; }
  try { JSON.parse(json); } catch (e) { biUploadLog_({ at: new Date().toISOString(), step: 'bad-json', err: String(e && e.message || e) }); return { ok: false, error: 'JSON ไม่ถูกต้อง: ' + String(e && e.message || e) }; }
  if (json.length > 30 * 1024 * 1024) { biUploadLog_({ at: new Date().toISOString(), step: 'too-big', len: json.length }); return { ok: false, error: 'ข้อมูลใหญ่เกิน 30MB' }; }

  /* stamp ของชุดข้อมูลที่อัปโหลด (ใช้เช็กว่าอัปโหลดข้อมูลวันไหน) */
  var upStamp = '';
  try { var mm = json.match(/"stamp":"([^"]*)"/); upStamp = mm ? mm[1] : ''; } catch (e) {}

  /* 1) Supabase Storage (หลัก) */
  var sbOk = writeBiToStorage_(json);

  /* 2) Google Sheet (backup) */
  var sheetOk = false;
  try {
    var rows = [];
    for (var i = 0; i < json.length; i += BI_CHUNK) rows.push([json.substring(i, i + BI_CHUNK)]);
    var ss = biSheet_();
    var sh = ss.getSheetByName('Data');
    if (!sh) sh = ss.insertSheet('Data');
    sh.clearContents();
    sh.getRange(1, 1, rows.length, 1).setValues(rows);
    sheetOk = true;
  } catch (e) { sheetOk = false; }

  biUploadLog_({ at: new Date().toISOString(), step: 'done', bytes: json.length, stamp: upStamp, sbOk: sbOk, sheetOk: sheetOk });

  if (sbOk || sheetOk) {
    return { ok: true, at: new Date().toISOString(), bytes: json.length, storage: sbOk ? 'supabase' : 'sheet' };
  }
  return { ok: false, error: 'บันทึกข้อมูลกลางไม่สำเร็จ (Supabase และ Sheet ไม่พร้อม)' };
}

/* ---------------- routing ---------------- */

function doGet(e) {
  try {
    var p = (e && e.parameter) || {};
    if (String(p.api) === '1') return apiResponse_(p);
    return handleGet_(e);
  } catch (err) {
    return HtmlService.createHtmlOutput(errorPage_(err))
      .setTitle(APP_TITLE)
      .addMetaTag('viewport', 'width=device-width, initial-scale=1')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  }
}

/**
 * JSON / JSONP API สำหรับเว็บ HTML ภายนอก (ดึงผู้ใช้จาก Google Sheets)
 * เรียก: .../exec?api=1&action=login&email=..&password=..&callback=cb
 */
function apiResponse_(p) {
  var cb = String(p.callback || '');
  if (cb && !/^[A-Za-z0-9_$.]+$/.test(cb)) cb = '';   // กัน JS injection ผ่าน callback
  var out;
  try {
    var action = String(p.action || '');
    if (action === 'seed') { ensureSeed_(); out = { ok: true }; }
    else if (action === 'login') { out = login(p.email, p.password); if (out && out.ok) { try { maybeLazyBackup_(); } catch (e) { } } }
    else if (action === 'me') out = getMe(p.token);
    else if (action === 'users') out = getUsers(p.token);
    else if (action === 'add') out = addUser(p.token, p.email, p.name, p.level, p.parent, p.saleId, p.team, p.extra);
    else if (action === 'reset') out = resetPassword(p.token, p.email);
    else if (action === 'update') out = updateUser(p.token, p.email, p.level, p.status, p.parent, p.saleId, p.name, p.team, p.extra);
    else if (action === 'remove') out = deleteUser(p.token, p.email);
    else if (action === 'setupSchema') out = setupDataForAdmin_(p.token);
    else if (action === 'dealsV2') out = listDealsV2Api_(p.token);
    else if (action === 'saveDeal') out = saveDealV2(p.token, p.deal ? JSON.parse(p.deal) : {});
    else if (action === 'delDeal') out = deleteDealV2(p.token, p.no);
    else if (action === 'purgeTestDeals') out = purgeTestDealsApi_(p.token);
    else if (action === 'fixDupDealNos') out = fixDupDealNosApi_(p.token);
    else if (action === 'dedupeDeals') out = dedupeDealsApi_(p.token, p.mode);
    else if (action === 'dealLogs') out = dealLogsApi_(p.token, p.no);
    else if (action === 'targetsV2') out = listTargetsApi_(p.token);
    else if (action === 'saveTarget') out = saveTargetApi_(p.token, { team: p.team, saleId: p.saleId, year: p.year, month: p.month, amount: p.amount });
    else if (action === 'dailyV2') out = listDailyApi_(p.token);
    else if (action === 'saveDaily') out = saveDailyApi_(p.token, p.item ? JSON.parse(p.item) : {});
    else if (action === 'delDaily') out = delDailyApi_(p.token, p.ref);
    else if (action === 'logs') out = listLogsApi_(p.token, p.q, p.kind, p.by, p.limit);
    else if (action === 'logsClear') out = clearLogsApi_(p.token);
    else if (action === 'backupNow') out = backupNowApi_(p.token, p.mode);
    else if (action === 'backupCron') out = backupCronApi_(p.key, p.mode, p.k2);
    else if (action === 'backupDaily') out = backupDailyApi_(p.key);
    else if (action === 'projectsV2') out = listProjectsApi_(p.token);
    else if (action === 'saveProject') out = saveProjectApi_(p.token, p.project ? JSON.parse(p.project) : {});
    else if (action === 'delProject') out = deleteProjectApi_(p.token, p.no);
    else if (action === 'whoami') out = whoAmI_(p.token);
    else if (action === 'installBackup') out = installBackupApi_(p.token);
    else if (action === 'backupInfo') out = backupInfoApi_(p.token);
    else if (action === 'sbStatus') out = sbStatusApi_(p.token);
    else if (action === 'sbMigrate') out = sbMigrateApi_(p.token);
    else if (action === 'sbStatusPublic') out = sbStatus_();
    else if (action === 'sbMigratePublic') out = migrateAllToSupabase_();
    else if (action === 'gemini') out = generateGemini_(p.token, p.prompt);
    else if (action === 'deals') out = getDeals(p.token);
    else if (action === 'addDeal') out = addDeal(p.token, p.name, p.customer, p.value, p.stage, p.probability, p.close, p.nextAction, p.status);
    else if (action === 'deleteDeal') out = deleteDeal(p.token, p.id);
    else if (action === 'biData') return biData_(cb);
    else if (action === 'biUpload') out = biUpload_(p);
    else if (action === 'biUploadLogs') return biUploadLogs_(cb);
    else out = { ok: false, error: 'unknown action: ' + action };
  } catch (err) {
    out = { ok: false, error: (err && err.message) ? String(err.message) : String(err) };
  }
  var body = cb ? (cb + '(' + JSON.stringify(out) + ');') : JSON.stringify(out);
  return ContentService.createTextOutput(body)
    .setMimeType(cb ? ContentService.MimeType.JAVASCRIPT : ContentService.MimeType.JSON);
}

function doPost(e) {
  // รองรับทั้ง form-encoded และ JSON body โดยไม่ส่ง prompt ผ่าน URL
  var p = (e && e.parameter) || {};
  if (e && e.postData && e.postData.contents) {
    try {
      var body = JSON.parse(e.postData.contents);
      Object.keys(body || {}).forEach(function (key) { p[key] = body[key]; });
    } catch (err) {
      return ContentService.createTextOutput(JSON.stringify({ ok: false, error: 'รูปแบบคำขอไม่ถูกต้อง' }))
        .setMimeType(ContentService.MimeType.JSON);
    }
  }
  p.api = '1';
  return apiResponse_(p);
}

function generateGemini_(token, prompt) {
  var s = session_(token);
  if (!s) return { ok: false, error: 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่' };
  if (typeof prompt !== 'string' || !prompt.trim()) return { ok: false, error: 'ไม่พบ Prompt สำหรับวิเคราะห์' };
  if (prompt.length > 30000) return { ok: false, error: 'Prompt ยาวเกินกำหนด (สูงสุด 30,000 ตัวอักษร)' };

  var props = PropertiesService.getScriptProperties();
  var apiKey = props.getProperty('GEMINI_API_KEY');
  if (!apiKey) return { ok: false, error: 'ยังไม่ได้ตั้งค่า GEMINI_API_KEY ใน Apps Script Script Properties' };

  var minute = Math.floor(Date.now() / 60000);
  var userHash = Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(s.email || ''))).slice(0, 20);
  var cache = CacheService.getScriptCache();
  var rateKey = 'gemini_' + userHash + '_' + minute;
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return { ok: false, error: 'ระบบกำลังใช้งาน กรุณาลองใหม่อีกครั้ง' };
  try {
    var used = Number(cache.get(rateKey) || 0);
    if (used >= 5) return { ok: false, error: 'ใช้งาน Gemini ครบ 5 ครั้งต่อนาทีแล้ว กรุณารอสักครู่' };
    cache.put(rateKey, String(used + 1), 90);
  } finally {
    lock.releaseLock();
  }

  var model = props.getProperty('GEMINI_MODEL') || 'gemini-3.8-flash';
  if (!/^[A-Za-z0-9._-]{1,80}$/.test(model)) return { ok: false, error: 'ค่า GEMINI_MODEL ไม่ถูกต้อง' };
  var endpoint = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent';
  try {
    var response = UrlFetchApp.fetch(endpoint, {
      method: 'post',
      contentType: 'application/json',
      headers: { 'x-goog-api-key': apiKey },
      payload: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.3, maxOutputTokens: 4096 }
      }),
      muteHttpExceptions: true
    });
    var status = response.getResponseCode();
    var data = JSON.parse(response.getContentText() || '{}');
    if (status < 200 || status >= 300) {
      var detail = data.error && data.error.message ? String(data.error.message) : 'HTTP ' + status;
      return { ok: false, error: 'Gemini API: ' + detail.slice(0, 300) };
    }
    var parts = data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts || [];
    var text = parts.map(function (part) { return part.text || ''; }).join('').trim();
    if (!text) return { ok: false, error: 'Gemini ไม่ส่งข้อความกลับมา กรุณาลองใหม่' };
    return { ok: true, text: text };
  } catch (err) {
    return { ok: false, error: 'เชื่อมต่อ Gemini ไม่สำเร็จ: ' + String(err && err.message || err).slice(0, 240) };
  }
}

function authorizeGemini() {
  var response = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/', { muteHttpExceptions: true });
  Logger.log('External request permission granted; HTTP ' + response.getResponseCode());
}

function handleGet_(e) {
  var page = String((e && e.parameter && e.parameter.page) || 'index').toLowerCase();
  if (page === 'login') return renderPage_('Login', 'เข้าสู่ระบบ · ' + APP_TITLE);
  if (page === 'users') return renderPage_('Users', 'User Management · ' + APP_TITLE);
  return renderPage_('Index', APP_TITLE);
}

function renderPage_(file, title) {
  var t = HtmlService.createTemplateFromFile(file);
  t.webAppUrl = getWebAppUrl();
  return t.evaluate()
    .setTitle(title)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/**
 * ใช้ฝังไฟล์ HTML อื่นใน template เช่น <?!= include('AuthSheets'); ?>
 */
function include(name) {
  return HtmlService.createHtmlOutputFromFile(name).getContent();
}

function errorPage_(err) {
  var msg = (err && err.message) ? String(err.message) : String(err);
  var safe = msg.replace(/[&<>"]/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
  });
  return '<!DOCTYPE html><html lang="th"><head><meta charset="UTF-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<style>body{font-family:Segoe UI,sans-serif;background:#F8FAFC;color:#182230;padding:30px}' +
    '.card{max-width:640px;margin:auto;background:#fff;border:1px solid #E5EAF0;border-radius:12px;padding:24px}' +
    'pre{background:#fff1f2;border:1px solid #ffe4e6;color:#b91c1c;padding:12px;border-radius:8px;white-space:pre-wrap}</style>' +
    '</head><body><div class="card"><h2>เกิดข้อผิดพลาด</h2><pre>' + safe + '</pre>' +
    '<p><a href="' + getWebAppUrl() + '">กลับหน้าแรก</a></p></div></body></html>';
}

function getWebAppUrl() {
  try { return ScriptApp.getService().getUrl() || ''; } catch (err) { return ''; }
}

/* ---------------- sheet store ---------------- */

function getSheet_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('USERS_SHEET_ID');
  var ss = null;
  if (id) { try { ss = SpreadsheetApp.openById(id); } catch (err) { ss = null; } }
  if (!ss) {
    ss = SpreadsheetApp.create(SHEET_FILE_NAME);
    props.setProperty('USERS_SHEET_ID', ss.getId());
  }
  var sh = ss.getSheetByName(SHEET_TAB);
  if (!sh) sh = ss.insertSheet(SHEET_TAB);
  if (sh.getLastRow() === 0) {
    sh.appendRow(['email', 'name', 'level', 'status', 'passHash', 'salt', 'createdAt', 'lastLogin', 'parent', 'saleId', 'team',
      'empCode', 'startDate', 'empStatus', 'nickname', 'phone', 'lineId', 'gmail']);
    sh.getRange('A1:R1').setFontWeight('bold');
    sh.setFrozenRows(1);
  } else if (String(sh.getRange('I1').getValue() || '') === '') {
    // อพยพข้อมูลเดิม: เพิ่มคอลัมน์ parent (ผู้ดูแลต้นสาย)
    sh.getRange('I1').setValue('parent');
    sh.getRange('A1:I1').setFontWeight('bold');
  }
  if (String(sh.getRange('J1').getValue() || '') === '') {
    // อพยพข้อมูลเดิม: เพิ่มคอลัมน์ saleId (รหัสเซลส์ S01–S05 ที่ผูกกับบัญชีนี้)
    sh.getRange('J1').setValue('saleId');
    sh.getRange('A1:J1').setFontWeight('bold');
  }
  if (String(sh.getRange('K1').getValue() || '') === '') {
    // อพยพข้อมูลเดิม: เพิ่มคอลัมน์ team (ทีม/BU ที่สังกัด)
    sh.getRange('K1').setValue('team');
    sh.getRange('A1:K1').setFontWeight('bold');
  }
  /* คอลัมน์ข้อมูลพนักงาน L–R */
  var extraCols = ['empCode', 'startDate', 'empStatus', 'nickname', 'phone', 'lineId', 'gmail'];
  extraCols.forEach(function (h, i) {
    var col = String.fromCharCode(76 + i);   // L, M, N, ...
    if (String(sh.getRange(col + '1').getValue() || '') === '') {
      sh.getRange(col + '1').setValue(h);
      sh.getRange('L1:R1').setFontWeight('bold');
    }
  });
  return sh;
}

function readRows_() {
  if (sbReadEnabled_()) {
    var sbRows = sbReadUsers_();
    if (sbRows && sbRows.length) return sbRows;
  }
  return readRowsFromSheet_();
}

function readRowsFromSheet_() {
  var sh = getSheet_();
  var last = sh.getLastRow();
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, 18).getValues()
    .filter(function (r) { return String(r[0]).trim() !== ''; })
    .map(function (r) {
      return {
        email: String(r[0]).trim().toLowerCase(),
        name: String(r[1] || ''),
        level: String(r[2] || 'agent').toLowerCase(),
        status: String(r[3] || 'active').toLowerCase(),
        passHash: String(r[4] || ''),
        salt: String(r[5] || ''),
        createdAt: r[6] ? String(r[6]) : '',
        lastLogin: r[7] ? String(r[7]) : '',
        parent: String(r[8] || '').trim().toLowerCase(),
        saleId: String(r[9] || '').trim().toUpperCase(),
        team: String(r[10] || '').trim().toUpperCase(),
        empCode: String(r[11] || '').trim(),
        startDate: normDate_(r[12]),
        empStatus: String(r[13] || '').trim().toLowerCase(),
        nickname: String(r[14] || '').trim(),
        phone: String(r[15] || '').trim(),
        lineId: String(r[16] || '').trim(),
        gmail: String(r[17] || '').trim().toLowerCase(),
        row: null
      };
    });
}

function findRow_(email) {
  var sh = getSheet_();
  var last = sh.getLastRow();
  if (last < 2) return 0;
  var vals = sh.getRange(2, 1, last - 1, 1).getValues();
  var t = String(email || '').trim().toLowerCase();
  for (var i = 0; i < vals.length; i++) {
    if (String(vals[i][0]).trim().toLowerCase() === t) return i + 2;
  }
  return 0;
}

/* ---------------- password ---------------- */

function hash_(pw, salt) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(pw) + '|' + String(salt), Utilities.Charset.UTF_8);
  return bytes.map(function (b) { return ('0' + ((b < 0 ? b + 256 : b)).toString(16)).slice(-2); }).join('');
}

function newSalt_() { return Utilities.getUuid(); }

function randPassword_() {
  var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789@#';
  var out = '';
  for (var i = 0; i < 10; i++) out += chars.charAt(Math.floor(Math.random() * chars.length));
  return out;
}

/* ---------------- seed & auth ---------------- */

function ensureSeed_() {
  var existing = readRows_().map(function (r) { return r.email; });
  var sh = getSheet_();
  ADMIN_EMAILS.forEach(function (em) {
    var e = String(em).toLowerCase();
    if (existing.indexOf(e) < 0) {
      var salt = newSalt_();
      sh.appendRow([e, '', 'admin', 'active', hash_(SEED_PASSWORD, salt), salt, new Date().toISOString(), '', '', '', '']);
      return;
    }
    /* L1 Admin: ต้องเป็นระดับ admin และไม่มีผู้ดูแลต้นสาย */
    var row = findRow_(e);
    if (!row) return;
    if (String(sh.getRange(row, 3).getValue() || '').toLowerCase() !== 'admin') {
      sh.getRange(row, 3).setValue('admin');
      syncSessionLevel_(e, 'admin');
    }
    if (String(sh.getRange(row, 9).getValue() || '') !== '') sh.getRange(row, 9).setValue('');
  });
  // Head Sale (L3) — ปรับระดับอัตโนมัติถ้ายังเป็น admin อยู่
  HEAD_SALES_EMAILS.forEach(function (em) {
    var e = String(em).toLowerCase();
    var row = findRow_(e);
    if (!row) return;
    var lv = String(sh.getRange(row, 3).getValue() || '').toLowerCase();
    if (lv !== 'head') sh.getRange(row, 3).setValue('head');
  });
}

function session_(token) {
  if (!token) return null;
  var all = {};
  try { all = JSON.parse(PropertiesService.getScriptProperties().getProperty(SESSION_PROP) || '{}'); } catch (e) { all = {}; }
  var s = all[String(token)];
  if (!s) return null;
  if (Number(s.exp) < Date.now()) return null;
  return s;
}

function saveSession_(token, data) {
  var props = PropertiesService.getScriptProperties();
  var all = {};
  try { all = JSON.parse(props.getProperty(SESSION_PROP) || '{}'); } catch (e) { all = {}; }
  // ล้าง session หมดอายุ
  var now = Date.now();
  Object.keys(all).forEach(function (k) { if (Number(all[k].exp) < now) delete all[k]; });
  all[token] = data;
  props.setProperty(SESSION_PROP, JSON.stringify(all));
}

function isAdminLevel_(level) { return String(level).toLowerCase() === 'admin'; }

/** บัญชีที่ได้สิทธิ์กำหนดระดับสิทธิ์ได้ทุกระดับ (แม้ไม่ใช่ Admin) — ตั้งค่าได้ที่นี้ */
var LEVEL_MANAGER_EMAILS = ['aodputta@gmail.com'];
function canManageLevels_(s) {
  if (!s) return false;
  if (isAdminLevel_(s.level)) return true;
  return LEVEL_MANAGER_EMAILS.indexOf(String(s.email || '').toLowerCase()) >= 0;
}
/** ปรับระดับสิทธิ์ใน session ที่ค้างอยู่ของผู้ใช้คนนั้น (ไม่ต้อง logout) */
function syncSessionLevel_(email, level) {
  var props = PropertiesService.getScriptProperties();
  var all = {};
  try { all = JSON.parse(props.getProperty(SESSION_PROP) || '{}'); } catch (e) { return; }
  var changed = false;
  Object.keys(all).forEach(function (k) {
    if (String(all[k].email || '').toLowerCase() === String(email).toLowerCase()) { all[k].level = level; changed = true; }
  });
  if (changed) props.setProperty(SESSION_PROP, JSON.stringify(all));
}

/** อัปเดต saleId ใน session ที่ค้างอยู่ (เมื่อแอดมินผูก AE ให้บัญชี) */
function syncSessionSale_(email, saleId) {
  var props = PropertiesService.getScriptProperties();
  var all = {};
  try { all = JSON.parse(props.getProperty(SESSION_PROP) || '{}'); } catch (e) { return; }
  var changed = false;
  Object.keys(all).forEach(function (k) {
    if (String(all[k].email || '').toLowerCase() === String(email).toLowerCase()) {
      all[k].saleId = String(saleId || '').toUpperCase();
      changed = true;
    }
  });
  if (changed) props.setProperty(SESSION_PROP, JSON.stringify(all));
}

/** นับจำนวน Admin ที่ยังใช้งานอยู่ในระบบ */
function adminCount_() {
  return readRows_().filter(function (r) {
    return String(r.level).toLowerCase() === 'admin' && String(r.status).toLowerCase() !== 'disabled';
  }).length;
}

/** ระดับที่เห็นข้อมูลทั้งหมด (L1 Admin + L2 BU) */
function seesAllLevel_(level) {
  var l = String(level).toLowerCase();
  return l === 'admin' || l === 'bu';
}

/** ชื่อลูกค้าที่ใช้งานได้จริง — กัน n/a, -, test, ทดสอบ ฯลฯ หลุดเข้าข้อมูลจริง */
function validCustomer_(name) {
  var t = String(name || '').trim();
  if (t.length < 2) return false;
  if (/^(n\/?a|na|none|null|-+|\.+|xx+|ทดสอบ|ทดลอง|เทส|test|testing|tes|demo|sample|ตัวอย่าง|asdf|qwerty|\d+)$/i.test(t)) return false;
  return true;
}

/** saleId ที่บัญชีนี้มีสิทธิ์บันทึกในนาม: ของตัวเอง + ลูกข่าย (Admin/BU = ทุกคน) */
function allowedSaleIds_(s) {
  var out = [];
  var my = String((s && s.saleId) || '').trim().toUpperCase();
  if (my) out.push(my);
  if (!s) return out;
  if (levelN_(s.level) <= 2) {
    readRows_().forEach(function (r) {
      var x = String(r.saleId || '').trim().toUpperCase();
      if (x && out.indexOf(x) < 0) out.push(x);
    });
    return out;
  }
  var myMail = String(s.email || '').toLowerCase();
  descendantsOf_(myMail).forEach(function (r) {
    var x = String(r.saleId || '').trim().toUpperCase();
    if (x && out.indexOf(x) < 0) out.push(x);
  });
  return out;
}

/** ตรวจสิทธิ์บันทึกในนาม saleId ที่ส่งมา (คืน saleId ที่อนุญาต หรือ throw) */
function assertSaleId_(s, wantSale) {
  var want = String(wantSale || '').trim().toUpperCase();
  var my = String((s && s.saleId) || '').trim().toUpperCase();
  var finalSale = want || my;
  if (!finalSale) return '';
  var allow = allowedSaleIds_(s);
  if (allow.length && allow.indexOf(finalSale) < 0) {
    throw new Error('ไม่มีสิทธิ์บันทึกในนาม AE คนนี้ (' + finalSale + ')');
  }
  return finalSale;
}
/** ใครบันทึกดีลได้: Admin / BU / Head Team / Supervisor / เซลล์ (L1–L5) */
function canSell_(level) {
  var l = String(level).toLowerCase();
  return ['admin', 'bu', 'head', 'sup', 'sale', 'editor'].indexOf(l) >= 0;
}

/* ---------------- deals (Google Sheet tab "Deals") ---------------- */

var DEALS_TAB = 'Deals';

function getDealsSheet_() {
  var ss = getSheet_().getParent();
  var sh = ss.getSheetByName(DEALS_TAB);
  if (!sh) {
    sh = ss.insertSheet(DEALS_TAB);
    sh.appendRow(['id', 'ownerEmail', 'ownerName', 'name', 'customer', 'value', 'stage', 'probability', 'close', 'nextAction', 'status', 'createdAt', 'updatedAt']);
    sh.getRange('A1:M1').setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

function readDeals_() {
  var sh = getDealsSheet_();
  var last = sh.getLastRow();
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, 13).getValues()
    .filter(function (r) { return String(r[0]).trim() !== ''; })
    .map(function (r) {
      return {
        id: String(r[0]), ownerEmail: String(r[1] || '').toLowerCase(), ownerName: String(r[2] || ''),
        name: String(r[3] || ''), customer: String(r[4] || ''), value: Number(r[5] || 0),
        stage: String(r[6] || 'Prospect'), probability: Number(r[7] || 0), close: String(r[8] || ''),
        nextAction: String(r[9] || ''), status: String(r[10] || 'Healthy'),
        createdAt: r[11] ? String(r[11]) : '', updatedAt: r[12] ? String(r[12]) : '', row: null
      };
    });
}

function findDealRow_(id) {
  var sh = getDealsSheet_();
  var last = sh.getLastRow();
  if (last < 2) return 0;
  var vals = sh.getRange(2, 1, last - 1, 1).getValues();
  for (var i = 0; i < vals.length; i++) {
    if (String(vals[i][0]) === String(id)) return i + 2;
  }
  return 0;
}

function listDeals_(s) {
  var all = readDeals_();
  if (seesAllLevel_(s.level)) return all;
  var me = String(s.email).toLowerCase();

  // Supervisor ขึ้นไป (L2–L4) เห็นดีลรวมของลูกข่ายใต้สายงานตัวเอง
  if (levelN_(s.level) <= 4) {
    var team = descendantsOf_(me).map(function (r) { return String(r.email).toLowerCase(); });
    return all.filter(function (d) {
      var o = String(d.ownerEmail || '').toLowerCase();
      return o === me || team.indexOf(o) >= 0;
    });
  }
  return all.filter(function (d) { return d.ownerEmail === me; });
}

function getDeals(key) {
  var s = session_(key);
  if (!s) return { ok: false, error: 'กรุณาเข้าสู่ระบบใหม่' };
  return { ok: true, level: s.level, deals: listDeals_(s) };
}

function addDeal(key, name, customer, value, stage, probability, close, nextAction, status) {
  var s = session_(key);
  if (!s) throw new Error('กรุณาเข้าสู่ระบบใหม่');
  if (!canSell_(s.level)) throw new Error('บัญชีนี้ไม่มีสิทธิ์บันทึกดีล');

  var n = String(name || '').trim();
  var c = String(customer || '').trim();
  if (!n) throw new Error('กรุณากรอกชื่องาน/ดีล');
  if (!c) throw new Error('กรุณากรอกชื่อลูกค้า');

  var id = 'D-' + Date.now();
  var sh = getDealsSheet_();
  sh.appendRow([
    id,
    String(s.email).toLowerCase(),
    String(s.name || ''),
    n, c,
    Number(value || 0),
    String(stage || 'Prospect'),
    Number(probability || 0),
    String(close || ''),
    String(nextAction || ''),
    String(status || 'Healthy'),
    new Date().toISOString(),
    new Date().toISOString()
  ]);
  return { ok: true, id: id, deals: listDeals_(s) };
}

function deleteDeal(key, id) {
  var s = session_(key);
  if (!s) throw new Error('กรุณาเข้าสู่ระบบใหม่');
  var row = findDealRow_(id);
  if (!row) throw new Error('ไม่พบดีลนี้');
  var sh = getDealsSheet_();
  var owner = String(sh.getRange(row, 2).getValue() || '').toLowerCase();
  if (!seesAllLevel_(s.level) && owner !== String(s.email).toLowerCase()) {
    throw new Error('ลบได้เฉพาะดีลของตนเอง');
  }
  sh.deleteRow(row);
  return { ok: true, deals: listDeals_(s) };
}

function login(email, password) {
  ensureSeed_();
  var e = String(email || '').trim().toLowerCase();
  if (!e || !password) return { ok: false, error: 'กรอกอีเมลและรหัสผ่าน' };

  var row = findRow_(e);
  if (!row) return { ok: false, error: 'ไม่พบอีเมลนี้ในระบบ กรุณาติดต่อผู้ดูแล' };

  var sh = getSheet_();
  var v = sh.getRange(row, 1, 1, 8).getValues()[0];
  if (String(v[3]).toLowerCase() === 'disabled') return { ok: false, error: 'บัญชีนี้ถูกปิดการใช้งาน' };

  if (hash_(password, String(v[5])) !== String(v[4])) return { ok: false, error: 'รหัสผ่านไม่ถูกต้อง' };

  var nowLogin = new Date().toISOString();
  sh.getRange(row, 8).setValue(nowLogin);
  sbMirrorRow_('users', { email: e, lastLogin: nowLogin });
  var token = Utilities.getUuid().replace(/-/g, '');
  var saleId = String(sh.getRange(row, 10).getValue() || '').trim().toUpperCase();
  var team = String(sh.getRange(row, 11).getValue() || '').trim().toUpperCase();
  var data = { email: e, name: String(v[1] || ''), level: String(v[2] || 'viewer').toLowerCase(), saleId: saleId, team: team, exp: Date.now() + SESSION_TTL_MS };
  saveSession_(token, data);
  return { ok: true, token: token, email: e, name: data.name, level: data.level, saleId: saleId, team: team };
}

function getMe(token) {
  var s = session_(token);
  if (!s) return { ok: false };
  return { ok: true, email: s.email, name: s.name, level: s.level, saleId: s.saleId || '', team: s.team || '', isAdmin: seesAllLevel_(s.level) };
}

function logout(token) {
  var props = PropertiesService.getScriptProperties();
  var all = {};
  try { all = JSON.parse(props.getProperty(SESSION_PROP) || '{}'); } catch (e) { all = {}; }
  if (token) delete all[String(token)];
  props.setProperty(SESSION_PROP, JSON.stringify(all));
  return { ok: true };
}

/* ---------------- user management API ---------------- */

function publicUser_(r) {
  return {
    email: r.email, name: r.name, level: r.level, status: r.status,
    createdAt: r.createdAt, lastLogin: r.lastLogin, parent: r.parent || '',
    saleId: r.saleId || '',
    team: r.team || '',
    empCode: r.empCode || '',
    startDate: r.startDate || '',
    empStatus: r.empStatus || '',
    nickname: r.nickname || '',
    phone: r.phone || '',
    lineId: r.lineId || '',
    gmail: r.gmail || '',
    levelLabel: LEVEL_LABELS[r.level] || r.level
  };
}

/** ลูกข่ายทั้งหมดใต้สายงาน (ไม่รวมตัวเอง) */
function descendantsOf_(email) {
  var all = readRows_();
  var out = [], queue = [String(email || '').toLowerCase()], guard = 0;
  while (queue.length && guard++ < 5000) {
    var cur = queue.shift();
    all.forEach(function (r) {
      if (r.parent === cur) { out.push(r); queue.push(r.email); }
    });
  }
  return out;
}

/** ผู้ใช้ที่มองเห็นได้: admin/BU = ทั้งหมด, อื่น ๆ = ตัวเอง + ลูกข่ายใต้สายงาน */
function visibleUsers_(me) {
  var all = readRows_();
  var myEmail = String(me.email || '').toLowerCase();
  if (seesAllLevel_(me.level)) return all;
  var ids = descendantsOf_(myEmail).map(function (r) { return r.email; });
  return all.filter(function (r) { return r.email === myEmail || ids.indexOf(r.email) >= 0; });
}

function getUsers(token) {
  var s = session_(token);
  if (!s) return { ok: false, error: 'กรุณาเข้าสู่ระบบใหม่', canManage: false, users: [], levels: LEVELS, labels: LEVEL_LABELS };
  ensureSeed_();
  var canManage = levelN_(s.level) <= 4;   // Admin / BU / Head Team / Supervisor
  return {
    ok: true, canManage: canManage, isAdmin: seesAllLevel_(s.level), me: s.email, myLevel: s.level,
    users: visibleUsers_(s).map(publicUser_), levels: LEVELS, labels: LEVEL_LABELS, admins: ADMIN_EMAILS
  };
}

/** อ่าน/ตรวจสอบข้อมูลพนักงานเพิ่มเติม (JSON string จากฝั่งเว็บ) */
var EMP_STATUSES = ['probation', 'regular', 'review'];
/** แปลงวันที่จากชีตให้เป็น YYYY-MM-DD เสมอ (กัน Sheets แปลงเป็น Date) */
function normDate_(v) {
  if (!v) return '';
  if (Object.prototype.toString.call(v) === '[object Date]') {
    try { return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd'); } catch (e) { return ''; }
  }
  var s = String(v).trim();
  var m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? m[0] : s;
}
function parseExtra_(raw) {
  if (!raw) return null;
  var o = raw;
  if (typeof raw === 'string') {
    try { o = JSON.parse(raw); } catch (e) { return null; }
  }
  if (!o || typeof o !== 'object') return null;
  var out = {};
  function s(v, max) { return String(v == null ? '' : v).trim().slice(0, max); }
  if (o.empCode !== undefined) out.empCode = s(o.empCode, 20);
  if (o.startDate !== undefined) {
    var d = s(o.startDate, 10);
    if (d && !/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error('วันที่เริ่มงานต้องอยู่ในรูป YYYY-MM-DD');
    out.startDate = d;
  }
  if (o.empStatus !== undefined) {
    var es = s(o.empStatus, 20).toLowerCase();
    if (es && EMP_STATUSES.indexOf(es) < 0) throw new Error('สถานะพนักงานไม่ถูกต้อง');
    out.empStatus = es;
  }
  if (o.nickname !== undefined) out.nickname = s(o.nickname, 40);
  if (o.phone !== undefined) {
    var ph = s(o.phone, 24);
    if (ph && !/^[0-9+\-\s()]{6,24}$/.test(ph)) throw new Error('เบอร์โทรไม่ถูกต้อง');
    out.phone = ph;
  }
  if (o.lineId !== undefined) out.lineId = s(o.lineId, 40);
  if (o.gmail !== undefined) {
    var gm = s(o.gmail, 80).toLowerCase();
    if (gm && gm.indexOf('@') < 0) throw new Error('Gmail ไม่ถูกต้อง');
    out.gmail = gm;
  }
  return out;
}
/** เขียนค่าลงคอลัมน์ L–R ตาม keys ที่ส่งมา */
function writeEmpFields_(sh, row, ex) {
  if (!ex) return;
  var map = { empCode: 12, startDate: 13, empStatus: 14, nickname: 15, phone: 16, lineId: 17, gmail: 18 };
  Object.keys(map).forEach(function (k) {
    if (ex[k] === undefined) return;
    var cell = sh.getRange(row, map[k]);
    if (k === 'startDate' || k === 'phone' || k === 'empCode' || k === 'lineId') cell.setNumberFormat('@');   // เก็บเป็นข้อความ ไม่ให้ Sheets แปลง/ตัดศูนย์นำหน้า
    cell.setValue(ex[k]);
  });
}

function addUser(token, email, name, level, parent, saleId, team, extra) {
  var s = session_(token);
  if (!s) throw new Error('กรุณาเข้าสู่ระบบใหม่');
  if (levelN_(s.level) > 4) throw new Error('เฉพาะ Admin / BU / Head Team / Supervisor เท่านั้นที่สร้าง ID ได้');

  var e = String(email || '').trim().toLowerCase();
  if (!e || e.indexOf('@') < 0) throw new Error('อีเมลไม่ถูกต้อง');
  if (findRow_(e)) throw new Error('มีอีเมลนี้ในระบบแล้ว');

  var lv = String(level || 'agent').toLowerCase();
  if (LEVELS.indexOf(lv) < 0) throw new Error('ระดับสิทธิ์ไม่ถูกต้อง');

  // ต้องเลือกระดับที่ต่ำกว่าตัวเอง (ยกเว้น admin สร้างได้ทุก nível)
  if (!isAdminLevel_(s.level) && levelN_(lv) <= levelN_(s.level)) {
    throw new Error('สร้างได้เฉพาะระดับที่ต่ำกว่าตัวเอง');
  }

  var p = String(parent || '').trim().toLowerCase();
  var isAdminNew = (lv === 'admin');
  if (!p && !isAdminNew) throw new Error('ต้องเลือกผู้ดูแลต้นสาย');
  var pr = null, all = readRows_();
  for (var i = 0; i < all.length; i++) if (all[i].email === p) { pr = all[i]; break; }
  if (p && !pr) throw new Error('ไม่พบผู้ดูแลต้นสายในระบบ');
  if (pr) {
    if (isAdminNew) {
      if (!isAdminLevel_(pr.level)) throw new Error('ผู้ดูแลของ L1 · Admin ต้องเป็น Admin');
    } else if (levelN_(pr.level) >= levelN_(lv)) {
      throw new Error('ผู้ดูแลต้นสายต้องอยู่ระดับสูงกว่า');
    }
  }
  if (p && !isAdminLevel_(s.level)) {
    var myEmail = String(s.email).toLowerCase();
    var allowed = descendantsOf_(myEmail).map(function (r) { return r.email; }).concat([myEmail]);
    if (allowed.indexOf(p) < 0) throw new Error('เลือกผู้ดูแลต้นสายได้เฉพาะในสายงานของตัวเอง');
  }

  var pw = randPassword_();
  var salt = newSalt_();
  var sid = String(saleId || '').trim().toUpperCase();
  if (sid && !/^S\d{2}$/.test(sid)) throw new Error('รหัสเซลส์ต้องอยู่ในรูป S01–S99');
  var tm = String(team || '').trim().toUpperCase();
  if (tm.length > 30) throw new Error('ชื่อทีมยาวเกิน 30 ตัวอักษร');
  var ex = parseExtra_(extra) || {};
  var sh0 = getSheet_();
  sh0.appendRow([e, String(name || ''), lv, 'active', hash_(pw, salt), salt, new Date().toISOString(), '', p, sid, tm,
    '', '', '', '', '', '', '']);
  writeEmpFields_(sh0, sh0.getLastRow(), ex);
  sbMirrorUser_(e);

  return { ok: true, email: e, password: pw, users: visibleUsers_(session_(token)).map(publicUser_) };
}

function resetPassword(token, email) {
  var s = session_(token);
  if (!s || levelN_(s.level) > 4) throw new Error('เฉพาะ Admin / BU / Head Team / Supervisor เท่านั้น');

  var e = String(email || '').trim().toLowerCase();
  if (!canManageTarget_(s, e)) throw new Error('ไม่มีสิทธิ์จัดการผู้ใช้นี้ (นอกสายงาน)');
  var row = findRow_(e);
  if (!row) throw new Error('ไม่พบผู้ใช้นี้');

  var pw = randPassword_();
  var salt = newSalt_();
  var sh = getSheet_();
  sh.getRange(row, 5).setValue(hash_(pw, salt));
  sh.getRange(row, 6).setValue(salt);
  sbMirrorUser_(e);

  return { ok: true, email: e, password: pw };
}

/** จัดการได้เฉพาะลูกข่ายใต้สายงานของตัวเอง (admin จัดการได้ทุกคน) */
function canManageTarget_(s, targetEmail) {
  if (isAdminLevel_(s.level)) return true;
  var myEmail = String(s.email || '').toLowerCase();
  if (targetEmail === myEmail) return false;
  return descendantsOf_(myEmail).some(function (r) { return r.email === targetEmail; });
}

function updateUser(token, email, level, status, parent, saleId, name, team, extra) {
  var s = session_(token);
  if (!s || levelN_(s.level) > 4) throw new Error('เฉพาะ Admin / BU / Head Team / Supervisor เท่านั้น');

  var e = String(email || '').trim().toLowerCase();
  /* บัญชีที่ได้สิทธิ์กำหนดระดับ (LEVEL_MANAGER_EMAILS) แก้ "ระดับสิทธิ์" ของใครก็ได้ แม้อยู่นอกสายงาน */
  var levelOnly = canManageLevels_(s) && String(level || '') !== ''
    && [status, parent, saleId, name, extra].every(function (v) { return v === undefined || v === null || String(v) === ''; });
  if (!canManageTarget_(s, e) && !levelOnly) throw new Error('ไม่มีสิทธิ์จัดการผู้ใช้นี้ (นอกสายงาน)');
  var row = findRow_(e);
  if (!row) throw new Error('ไม่พบผู้ใช้นี้');

  var isProtected = ADMIN_EMAILS.indexOf(e) >= 0;
  var sh = getSheet_();

  if (level !== undefined && level !== null && String(level) !== '') {
    if (isProtected && !isAdminLevel_(s.level)) throw new Error('แก้ไขระดับของ Admin หลักไม่ได้');
    if (isProtected && isAdminLevel_(String(sh.getRange(row, 3).getValue() || '')) && adminCount_() <= 1) {
      throw new Error('ต้องเหลือ Admin อย่างน้อย 1 คนในระบบ');
    }
    var lv = String(level).toLowerCase();
    if (LEVELS.indexOf(lv) < 0) throw new Error('ระดับสิทธิ์ไม่ถูกต้อง');
    if (!canManageLevels_(s) && levelN_(lv) <= levelN_(s.level)) throw new Error('กำหนดได้เฉพาะระดับที่ต่ำกว่าตัวเอง');
    sh.getRange(row, 3).setValue(lv);
    syncSessionLevel_(e, lv);   // ให้ session ที่เปิดค้างอยู่เห็นสิทธิ์ใหม่ทันที
  }
  if (status !== undefined && status !== null && String(status) !== '') {
    if (isProtected) throw new Error('ปิดการใช้งาน Admin หลักไม่ได้');
    var st = String(status).toLowerCase();
    if (['active', 'disabled'].indexOf(st) < 0) throw new Error('สถานะไม่ถูกต้อง');
    sh.getRange(row, 4).setValue(st);
  }
  if (parent !== undefined && parent !== null && String(parent) !== '') {
    var p = String(parent).toLowerCase();
    if (p === '__none__') {
      /* ล้างผู้ดูแลต้นสาย (ใช้กับระดับ L1 ที่ไม่มีผู้ดูแล) */
      sh.getRange(row, 9).setValue('');
    } else {
      var all = readRows_();
      var pr = null;
      for (var i = 0; i < all.length; i++) if (all[i].email === p) { pr = all[i]; break; }
      if (!pr) throw new Error('ไม่พบผู้ดูแลต้นสาย');
      if (!canManageTarget_(s, p)) throw new Error('เลือกผู้ดูแลต้นสายได้เฉพาะในสายงานของตัวเอง');
      var curLevel = String(sh.getRange(row, 3).getValue() || '').toLowerCase();
      if (levelN_(pr.level) >= levelN_(curLevel)) throw new Error('ผู้ดูแลต้นสายต้องอยู่ระดับสูงกว่า');
      sh.getRange(row, 9).setValue(p);
    }
  }
  if (saleId !== undefined && saleId !== null) {
    var sid = String(saleId).trim().toUpperCase();
    if (sid && !/^S\d{2}$/.test(sid)) throw new Error('รหัสเซลส์ต้องอยู่ในรูป S01–S99');
    sh.getRange(row, 10).setValue(sid);    syncSessionSale_(e, sid);  }
  if (name !== undefined && name !== null) {
    var nm = String(name).trim();
    if (!nm) throw new Error('ชื่อต้องไม่ว่าง');
    if (nm.length > 60) throw new Error('ชื่อยาวเกิน 60 ตัวอักษร');
    sh.getRange(row, 2).setValue(nm);
  }
  if (team !== undefined && team !== null) {
    var tm2 = String(team).trim().toUpperCase();
    if (tm2.length > 30) throw new Error('ชื่อทีมยาวเกิน 30 ตัวอักษร');
    sh.getRange(row, 11).setValue(tm2);
  }
  var ex2 = parseExtra_(extra);
  if (ex2) writeEmpFields_(sh, row, ex2);
  sbMirrorUser_(e);
  return { ok: true, users: visibleUsers_(s).map(publicUser_) };
}

function deleteUser(token, email) {
  var s = session_(token);
  if (!s || levelN_(s.level) > 4) throw new Error('เฉพาะ Admin / BU / Head Team / Supervisor เท่านั้น');

  var e = String(email || '').trim().toLowerCase();
  if (ADMIN_EMAILS.indexOf(e) >= 0) throw new Error('ลบ Admin หลักไม่ได้');
  if (!canManageTarget_(s, e)) throw new Error('ไม่มีสิทธิ์ลบผู้ใช้นี้ (นอกสายงาน)');
  if (descendantsOf_(e).length) throw new Error('ลบไม่ได้: ยังมีลูกข่ายใต้สังกัด');

  var row = findRow_(e);
  if (!row) throw new Error('ไม่พบผู้ใช้นี้');
  getSheet_().deleteRow(row);
  sbMirrorDelete_('users', 'email', e);
  return { ok: true, users: visibleUsers_(s).map(publicUser_) };
}

/* ---------------- helpers (รันมือใน editor ถ้าจำเป็น) ---------------- */

function resetUserSheet() {
  var props = PropertiesService.getScriptProperties();
  props.deleteProperty('USERS_SHEET_ID');
  var sh = getSheet_();
  var url = sh.getParent().getUrl();
  Logger.log('User sheet ready: ' + url);
  return url;
}

function seedAdminAccounts() {
  ensureSeed_();
  Logger.log('Seeded admins: ' + ADMIN_EMAILS.join(', ') + ' (password: ' + SEED_PASSWORD + ')');
  Logger.log('Head Sale (L3): ' + HEAD_SALES_EMAILS.join(', '));
  return ADMIN_EMAILS;
}
