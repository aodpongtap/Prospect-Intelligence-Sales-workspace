/**
 * Supabase.gs — ตัวเชื่อม Supabase (PostgREST) สำหรับ Prospect Intelligence AE workspace
 * ------------------------------------------------------------------------------------
 * หลักการ: Supabase เป็นฐานข้อมูลหลัก (Primary) · Google Sheets เป็น backup
 * เปิดใช้งานเมื่อตั้ง Script Properties: SUPABASE_URL + SUPABASE_SERVICE_KEY
 * (ยังไม่ตั้งค่า = ระบบทำงานผ่าน Sheets เหมือนเดิม ไม่กระทบอะไร)
 *
 * API (เฉพาะ Admin):
 *   ?api=1&action=sbStatus&token=…   → เช็คสถานะการเชื่อมต่อ + ข้อมูลครบไหม
 *   ?api=1&action=sbMigrate&token=…   → ย้ายข้อมูลจาก Sheets ไป Supabase (idempotent)
 * เรียกจาก editor:  sbStatus_() / migrateAllToSupabase_()
 */

/* ---------------- การแมปชื่อคอลัมน์: sheet header (camelCase) → DB (snake_case) ---------------- */
var SB_COL_OVERRIDE = {
  'by': 'by_email',        // หลีกเลี่ยง reserved word "by"
  'date': 'report_date',   // หลีกเลี่ยง reserved word "date"
  'time': 'report_time'    // หลีกเลี่ยงคำสงวนที่กำกวม
};
function sbCol_(camel) {
  if (SB_COL_OVERRIDE[camel]) return SB_COL_OVERRIDE[camel];
  return String(camel).replace(/([A-Z])/g, '_$1').toLowerCase();
}

/* ชนิดคอลัมน์ (ใช้ตอน normalize ค่าก่อนส่ง/อ่าน) — key เป็นชื่อ snake_case */
var SB_NUM  = { year: 1, month: 1, amount: 1, value: 1, status: 1, prob: 1, progress: 1, stage: 1, active: 1, deleted: 1 };
var SB_TS   = { created_at: 1, updated_at: 1, last_login: 1, ts: 1 };
var SB_DATE = { quote_date: 1, report_date: 1, next_date: 1, start_date: 1, due_date: 1, delivered_date: 1 };
var SB_TIME = { report_time: 1, next_time: 1 };

/* โครงสร้างตาราง: sheet = ชื่อแท็บ, cols = header ในชีต (camelCase), conflict = คอลัมน์ key สำหรับ upsert */
var SB_TABLES = {
  users: {
    sheet: 'Users', conflict: ['email'],
    cols: ['email', 'name', 'level', 'status', 'passHash', 'salt', 'createdAt', 'lastLogin',
      'parent', 'saleId', 'team', 'empCode', 'startDate', 'empStatus', 'nickname', 'phone',
      'lineId', 'gmail', 'updatedAt', 'deleted']
  },
  deals: {
    sheet: 'Deals', conflict: ['no'],
    cols: ['no', 'ownerEmail', 'saleId', 'team', 'customer', 'job', 'so', 'docNo',
      'quoteDate', 'year', 'month', 'product', 'amount', 'payment', 'status', 'prob',
      'drRef', 'note', 'createdAt', 'updatedAt', 'deleted']
  },
  daily_reports: {
    sheet: 'DailyReports', conflict: ['ref'],
    cols: ['ref', 'date', 'time', 'customer', 'qt', 'channel', 'value', 'summary',
      'nextDate', 'nextTime', 'nextNote', 'saleId', 'by', 'createdAt', 'updatedAt', 'deleted',
      'dmName', 'dmPhone', 'dmEmail']
  },
  targets: {
    sheet: 'Targets', conflict: ['team', 'sale_id', 'year', 'month'],
    cols: ['team', 'saleId', 'year', 'month', 'amount', 'updatedAt']
  },
  teams: {
    sheet: 'Teams', conflict: ['code'],
    cols: ['code', 'name', 'headEmail', 'active', 'updatedAt']
  },
  products: {
    sheet: 'Products', conflict: ['code'],
    cols: ['code', 'name', 'short', 'color', 'active', 'updatedAt']
  },
  projects: {
    sheet: 'Projects', conflict: ['no'],
    cols: ['no', 'customer', 'job', 'dealNo', 'stage', 'ownerEmail', 'startDate', 'dueDate',
      'deliveredDate', 'progress', 'blocker', 'createdAt', 'updatedAt', 'deleted',
      'ownerName', 'saleName', 'team', 'drRef', 'note', 'tasksJson']
  },
  logs: {
    sheet: 'Logs', conflict: null,
    cols: ['ts', 'action', 'ref', 'detail', 'by']
  }
};

/* ---------------- config / fetch ---------------- */

var SB_DEFAULT_URL = 'https://emyqwwexobepoikrlqwj.supabase.co';

function sbConfig_() {
  var props = PropertiesService.getScriptProperties();
  var url = String(props.getProperty('SUPABASE_URL') || SB_DEFAULT_URL).trim().replace(/\/+$/, '');
  var key = String(props.getProperty('SUPABASE_SERVICE_KEY') || '').trim();
  return { url: url, key: key, enabled: !!(url && key) };
}
function sbEnabled_() { return sbConfig_().enabled; }

/* ---------------- Supabase Storage (เก็บ snapshot BI) ---------------- */
var SB_BI_BUCKET = 'bi-data';
var SB_BI_OBJECT = 'snapshot.json';

/** สร้าง bucket ถ้ายังไม่มี (idempotent) — คืน true ถ้ามีอยู่แล้ว/สร้างได้ */
function sbEnsureBucket_(bucket) {
  var cfg = sbConfig_();
  if (!cfg.enabled) return false;
  bucket = bucket || SB_BI_BUCKET;
  try {
    var res = UrlFetchApp.fetch(cfg.url + '/storage/v1/bucket', {
      method: 'post',
      contentType: 'application/json',
      headers: { 'apikey': cfg.key, 'Authorization': 'Bearer ' + cfg.key },
      payload: JSON.stringify({ name: bucket, id: bucket, public: false }),
      muteHttpExceptions: true
    });
    var code = res.getResponseCode();
    return (code >= 200 && code < 300) || code === 409; /* 409 = มีแล้ว */
  } catch (e) { return false; }
}

/** อัปโหลด/เขียนทับ object (upsert) — คืน true สำเร็จ */
function sbStoragePut_(bucket, path, content) {
  var cfg = sbConfig_();
  if (!cfg.enabled) return false;
  try {
    sbEnsureBucket_(bucket);
    var res = UrlFetchApp.fetch(cfg.url + '/storage/v1/object/' + encodeURIComponent(bucket) + '/' + encodeURIComponent(path), {
      method: 'post',
      contentType: 'application/json',
      headers: { 'apikey': cfg.key, 'Authorization': 'Bearer ' + cfg.key, 'x-upsert': 'true' },
      payload: content,
      muteHttpExceptions: true
    });
    var code = res.getResponseCode();
    return code >= 200 && code < 300;
  } catch (e) { return false; }
}

/** อ่าน object — คืน string หรือ null */
function sbStorageGet_(bucket, path) {
  var cfg = sbConfig_();
  if (!cfg.enabled) return null;
  try {
    var res = UrlFetchApp.fetch(cfg.url + '/storage/v1/object/' + encodeURIComponent(bucket) + '/' + encodeURIComponent(path), {
      method: 'get',
      headers: { 'apikey': cfg.key, 'Authorization': 'Bearer ' + cfg.key },
      muteHttpExceptions: true
    });
    var code = res.getResponseCode();
    if (code < 200 || code >= 300) return null;
    return res.getContentText();
  } catch (e) { return null; }
}

function sbFetch_(method, path, payload, extraHeaders) {
  var cfg = sbConfig_();
  if (!cfg.enabled) throw new Error('ยังไม่ได้ตั้งค่า SUPABASE_URL / SUPABASE_SERVICE_KEY (ดู docs/SUPABASE-SETUP.md)');
  var headers = {
    'apikey': cfg.key,
    'Authorization': 'Bearer ' + cfg.key
  };
  if (extraHeaders) Object.keys(extraHeaders).forEach(function (k) { headers[k] = extraHeaders[k]; });
  var opts = {
    method: method,
    contentType: 'application/json',
    headers: headers,
    muteHttpExceptions: true
  };
  if (payload !== undefined && payload !== null) opts.payload = JSON.stringify(payload);
  var res = UrlFetchApp.fetch(cfg.url + path, opts);
  var code = res.getResponseCode();
  var text = res.getContentText();
  var data = {};
  try { data = JSON.parse(text || '{}'); } catch (e) { data = { _raw: text }; }
  if (code < 200 || code >= 300) {
    var msg = (data && data.message) ? String(data.message) : (data && data._raw) ? String(data._raw) : ('HTTP ' + code);
    throw new Error('Supabase ' + method + ' ' + path + ' → ' + msg.slice(0, 300));
  }
  return data;
}

/** SELECT rows (PostgREST GET) — query เช่น 'select=code&limit=1' หรือ 'select=*' */
function sbSelect_(table, query) {
  var q = query || 'select=*';
  return sbFetch_('get', '/rest/v1/' + encodeURIComponent(table) + (q.indexOf('?') === 0 ? q : ('?' + q)));
}

/** UPSERT (merge by PK/on_conflict) — คืน rows ที่ถูกเขียนกลับมา */
function sbUpsert_(table, rows, conflictCols) {
  if (!rows || !rows.length) return [];
  var path = '/rest/v1/' + encodeURIComponent(table);
  if (conflictCols && conflictCols.length) path += '?on_conflict=' + conflictCols.join(',');
  return sbFetch_('post', path, rows, { 'Prefer': 'resolution=merge-duplicates,return=representation' });
}

/* ---------------- normalize / build row ---------------- */

function sbNormCell_(col, v) {
  if (v === null || v === undefined) return SB_TS[col] ? null : (SB_NUM[col] ? 0 : '');
  if (SB_NUM[col]) { var n = Number(v); return isNaN(n) ? 0 : n; }
  if (SB_TS[col]) {
    if (Object.prototype.toString.call(v) === '[object Date]') return v.toISOString();
    var s = String(v).trim();
    return s ? s : null;
  }
  if (SB_DATE[col]) return normDate_(v);
  if (SB_TIME[col]) return normTime_(v);
  return String(v);
}

/** แปลง object (key = camelCase header) → row ของ Supabase (key = snake_case)
 *  ข้ามคีย์ที่ไม่ได้ส่งมา (undefined) — ให้ใช้ upsert แบบ partial ได้ */
function sbBuildRow_(table, obj) {
  var conf = SB_TABLES[table];
  if (!conf) return null;
  var row = {};
  conf.cols.forEach(function (camel) {
    if (obj[camel] === undefined) return;
    var snake = sbCol_(camel);
    row[snake] = sbNormCell_(snake, obj[camel]);
  });
  return row;
}

/** แผนผัง reverse: snake_case → camelCase header (ใช้ตอนอ่านจาก Supabase) */
function sbCamel_(snake) {
  if (snake === 'by_email') return 'by';
  if (snake === 'report_date') return 'date';
  if (snake === 'report_time') return 'time';
  return String(snake).replace(/_([a-z])/g, function (m, c) { return c.toUpperCase(); });
}

/** สถานะ "อ่านจาก Supabase ได้ไหม": ตั้งค่าแล้ว + ย้ายข้อมูลแล้ว + ไม่ได้กดปิด */
function sbReadEnabled_() {
  if (!sbEnabled_()) return false;
  var props = PropertiesService.getScriptProperties();
  if (String(props.getProperty('SUPABASE_DISABLED') || '') === '1') return false;
  return !!props.getProperty('SUPABASE_MIGRATED');
}

/** GET rows (select=*) พร้อม filter เช่น 'deleted=neq.1' — คืน array ของ object (snake_case) */
function sbGetRows_(table, filter) {
  var path = '/rest/v1/' + encodeURIComponent(table) + '?select=*';
  if (filter) path += '&' + filter;
  var data = sbFetch_('get', path);
  return (data && data.map) ? data : [];
}

/** mirror (best-effort): เขียน 1 แถวไป Supabase — ไม่ throw, ล้มเหลวไม่กระทบการทำงานหลัก */
function sbMirrorRow_(table, camelObj) {
  if (!sbEnabled_() || !table || !SB_TABLES[table]) return { ok: false, skipped: true };
  try {
    var row = sbBuildRow_(table, camelObj);
    sbUpsert_(table, [row], SB_TABLES[table].conflict);
    return { ok: true };
  } catch (e) {
    Logger.log('Supabase mirror failed (' + table + '): ' + String(e && e.message || e));
    return { ok: false, error: String(e && e.message || e) };
  }
}

/** ลบแถวออกจาก Supabase (ใช้กับ Users ที่ hard-delete) — best-effort */
function sbMirrorDelete_(table, keyCol, keyVal) {
  if (!sbEnabled_() || !table || !SB_TABLES[table]) return { ok: false, skipped: true };
  try {
    sbFetch_('delete', '/rest/v1/' + encodeURIComponent(table) + '?' + encodeURIComponent(keyCol) + '=eq.' + encodeURIComponent(String(keyVal)));
    return { ok: true };
  } catch (e) {
    Logger.log('Supabase delete failed (' + table + '): ' + String(e && e.message || e));
    return { ok: false, error: String(e && e.message || e) };
  }
}

/** แมปชื่อแท็บชีต → key ใน SB_TABLES */
function sbTableForSheet_(sheetName) {
  var found = null;
  Object.keys(SB_TABLES).forEach(function (t) { if (SB_TABLES[t].sheet === sheetName) found = t; });
  return found;
}

/** mirror ผู้ใช้ 1 คน (อ่านสถานะล่าสุดจาก Sheets) */
function sbMirrorUser_(email) {
  try {
    var u = readRowsFromSheet_().filter(function (r) { return r.email === String(email).toLowerCase(); })[0];
    if (u) sbMirrorRow_('users', u);
  } catch (e) { /* ignore */ }
}

/* ---------------- readers (คืน null = fallback ไป Sheets) ---------------- */

function sbReadUsers_() {
  if (!sbReadEnabled_()) return null;
  try {
    return sbGetRows_('users', 'deleted=neq.1').map(function (r) {
      return {
        email: String(r.email || '').toLowerCase(),
        name: String(r.name || ''),
        level: String(r.level || 'agent').toLowerCase(),
        status: String(r.status || 'active').toLowerCase(),
        passHash: String(r.pass_hash || ''),
        salt: String(r.salt || ''),
        createdAt: r.created_at ? String(r.created_at) : '',
        lastLogin: r.last_login ? String(r.last_login) : '',
        parent: String(r.parent || '').toLowerCase(),
        saleId: String(r.sale_id || '').toUpperCase(),
        team: String(r.team || '').toUpperCase(),
        empCode: String(r.emp_code || ''),
        startDate: normDate_(r.start_date),
        empStatus: String(r.emp_status || '').toLowerCase(),
        nickname: String(r.nickname || ''),
        phone: String(r.phone || ''),
        lineId: String(r.line_id || ''),
        gmail: String(r.gmail || '').toLowerCase(),
        row: null
      };
    });
  } catch (e) { return null; }
}

function sbReadDeals_() {
  if (!sbReadEnabled_()) return null;
  try {
    var out = sbGetRows_('deals', 'deleted=neq.1').map(function (r) {
      return {
        no: String(r.no || ''),
        ownerEmail: String(r.owner_email || '').toLowerCase(),
        saleId: String(r.sale_id || '').toUpperCase(),
        team: String(r.team || '').toUpperCase(),
        customer: String(r.customer || ''),
        job: String(r.job || ''),
        so: String(r.so || ''),
        docNo: String(r.doc_no || ''),
        quoteDate: normDate_(r.quote_date),
        year: Number(r.year || 0),
        month: Number(r.month || 0),
        product: String(r.product || ''),
        amount: Number(r.amount || 0),
        payment: String(r.payment || ''),
        status: Number(r.status || 0),
        prob: Number(r.prob || 0),
        drRef: String(r.dr_ref || '').toUpperCase(),
        note: String(r.note || ''),
        createdAt: String(r.created_at || ''),
        updatedAt: String(r.updated_at || '')
      };
    });
    return out.filter(function (d) { return String(d.no || '').trim() !== ''; });
  } catch (e) { return null; }
}

function sbReadProjects_() {
  if (!sbReadEnabled_()) return null;
  try {
    var out = sbGetRows_('projects', 'deleted=neq.1').map(function (r) {
      var tasks = [];
      try { tasks = JSON.parse(String(r.tasks_json || '[]')) || []; } catch (e) { tasks = []; }
      return {
        id: String(r.no || ''),
        customer: String(r.customer || ''),
        name: String(r.job || ''),
        stage: Number(r.stage || 0),
        owner: String(r.owner_name || ''),
        ownerEmail: String(r.owner_email || '').toLowerCase(),
        sale: String(r.sale_name || ''),
        team: String(r.team || '').toUpperCase(),
        startDate: normDate_(r.start_date),
        deadline: normDate_(r.due_date),
        blocker: String(r.blocker || ''),
        note: String(r.note || ''),
        drRef: String(r.dr_ref || '').toUpperCase(),
        progress: Number(r.progress || 0),
        tasks: Array.isArray(tasks) ? tasks : [],
        createdAt: String(r.created_at || ''),
        updatedAt: String(r.updated_at || '')
      };
    });
    out = out.filter(function (p) { return String(p.id || '').trim() !== ''; });
    out.sort(function (a, b) { return String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')); });
    return out;
  } catch (e) { return null; }
}

function sbReadTargets_() {
  if (!sbReadEnabled_()) return null;
  try {
    return sbGetRows_('targets', null).map(function (r) {
      return {
        team: String(r.team || '').toUpperCase(),
        saleId: String(r.sale_id || '').toUpperCase(),
        year: Number(r.year || 0),
        month: Number(r.month || 0),
        amount: Number(r.amount || 0),
        updatedAt: String(r.updated_at || '')
      };
    }).filter(function (t) { return t.team && t.year && t.month; });
  } catch (e) { return null; }
}

function sbReadDaily_() {
  if (!sbReadEnabled_()) return null;
  try {
    var items = [], deletedRefs = [];
    sbGetRows_('daily_reports', null).forEach(function (r) {
      var d = {
        ref: String(r.ref || '').toUpperCase(),
        date: normDate_(r.report_date),
        time: normTime_(r.report_time),
        customer: String(r.customer || ''),
        qt: String(r.qt || ''),
        channel: String(r.channel || 'visit'),
        value: Number(r.value || 0),
        summary: String(r.summary || ''),
        nextDate: normDate_(r.next_date),
        nextTime: normTime_(r.next_time),
        nextNote: String(r.next_note || ''),
        saleId: String(r.sale_id || '').toUpperCase(),
        by: String(r.by_email || '').toLowerCase(),
        dmName: String(r.dm_name || ''),
        dmPhone: String(r.dm_phone || ''),
        dmEmail: String(r.dm_email || ''),
        updatedAt: String(r.updated_at || '')
      };
      if (Number(r.deleted || 0) === 1) { if (d.ref) deletedRefs.push(d.ref); }
      else if (d.ref) items.push(d);
    });
    return { items: items, deletedRefs: deletedRefs };
  } catch (e) { return null; }
}

/* ---------------- status ---------------- */

function sbStatus_() {
  var cfg = sbConfig_();
  if (!cfg.enabled) {
    return { ok: true, enabled: false, hint: 'ยังไม่ได้ตั้งค่า SUPABASE_URL / SUPABASE_SERVICE_KEY ใน Script Properties' };
  }
  var out = { ok: false, enabled: true, url: cfg.url, tables: {} };
  try {
    /* ทดสอบเชื่อมต่อจริง */
    var ping = sbSelect_('teams', 'select=code&limit=1');
    out.ping = 'ok';
    /* เช็คว่าตารางไหนมีข้อมูลแล้วบ้าง (นับ row) */
    var ORDER = ['teams', 'products', 'users', 'daily_reports', 'deals', 'targets', 'projects', 'logs'];
    var failed = [];
    ORDER.forEach(function (t) {
      try {
        var r = sbSelect_(t, 'select=count');
        out.tables[t] = (r && r.length && r[0].count !== undefined) ? Number(r[0].count) : '?';
      } catch (e) { out.tables[t] = 'ERR: ' + String(e.message || e).slice(0, 120); failed.push(t); }
    });
    out.ok = true;
    out.missingTables = failed;
  } catch (e) {
    out.ok = false;
    out.error = String(e && e.message || e).slice(0, 300);
  }
  return out;
}

function sbStatusApi_(token) {
  var s = session_(token);
  if (!s) return { ok: false, error: 'กรุณาเข้าสู่ระบบใหม่' };
  if (!isAdminLevel_(s.level)) return { ok: false, error: 'เฉพาะ Admin เท่านั้น' };
  return sbStatus_();
}

/** public wrapper (ไม่มี _ ต่อท้าย) — สำหรับรันตรวจผ่าน clasp run / editor โดยตรง */
function sbCheck() {
  return sbStatus_();
}

/* ---------------- migration ---------------- */

/**
 * ย้ายข้อมูลทุกแท็บจาก Google Sheets → Supabase (idempotent — รันซ้ำได้)
 * คืนรายงานจำนวน row ต่อตาราง
 */
function migrateAllToSupabase_() {
  var cfg = sbConfig_();
  if (!cfg.enabled) throw new Error('ยังไม่ได้ตั้งค่า SUPABASE_URL / SUPABASE_SERVICE_KEY (ดู docs/SUPABASE-SETUP.md)');

  var BATCH = 500;
  var report = { ok: true, startedAt: new Date().toISOString(), tables: {}, skipped: {} };

  /* master data ก่อน (teams/products) → users → transactions → logs */
  var ORDER = ['teams', 'products', 'users', 'daily_reports', 'deals', 'targets', 'projects', 'logs'];

  ORDER.forEach(function (table) {
    var conf = SB_TABLES[table];
    var raw = [];
    try { raw = readTab_(conf.sheet); } catch (e) { raw = []; }

    if (!raw.length) { report.tables[table] = 0; return; }

    if (table === 'logs') {
      /* logs ไม่มี key ซ้ำกันได้ → กันการใส่ซ้ำเมื่อรัน migration หลายรอบ */
      var existing = null;
      try { existing = sbSelect_('logs', 'select=id&limit=1'); } catch (e) { existing = null; }
      if (existing && existing.length) {
        report.skipped.logs = 'Logs มีข้อมูลใน Supabase อยู่แล้ว ข้ามการย้าย (กันข้อมูลซ้ำ)';
        return;
      }
    }

    var rows = raw.map(function (r) { return sbBuildRow_(table, r); });

    /* ยุบแถวที่มีคีย์ซ้ำกัน (เช่น เลขดีล no ซ้ำ) — เก็บแถวหลังสุดไว้
       กัน Postgres ฟ้อง "ON CONFLICT DO UPDATE command cannot affect row a second time" */
    if (conf.conflict) {
      var seen = {};
      var deduped = [];
      for (var di = 0; di < rows.length; di++) {
        var k = conf.conflict.map(function (c) {
          return String(rows[di][c] === undefined ? '' : rows[di][c]);
        }).join('|||');
        if (seen[k] !== undefined) {
          deduped[seen[k]] = rows[di];   /* แถวหลังทับแถวก่อน */
        } else {
          seen[k] = deduped.length;
          deduped.push(rows[di]);
        }
      }
      if (deduped.length < rows.length) report.deduped = (report.deduped || {});
      if (deduped.length < rows.length) report.deduped[table] = rows.length - deduped.length;
      rows = deduped;
    }

    var written = 0;
    for (var i = 0; i < rows.length; i += BATCH) {
      sbUpsert_(table, rows.slice(i, i + BATCH), conf.conflict);
      written += Math.min(BATCH, rows.length - i);
    }
    report.tables[table] = rows.length;
  });

  try {
    PropertiesService.getScriptProperties().setProperty('SUPABASE_MIGRATED', new Date().toISOString());
    report.migrated = true;
  } catch (e) { report.migrated = false; }

  return report;
}

function sbMigrateApi_(token) {
  var s = session_(token);
  if (!s) throw new Error('กรุณาเข้าสู่ระบบใหม่');
  if (!isAdminLevel_(s.level)) throw new Error('เฉพาะ Admin เท่านั้น');
  return migrateAllToSupabase_();
}
