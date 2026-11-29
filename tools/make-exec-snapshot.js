/**
 * รวม 3 แหล่ง: ListBooking (snapshot ของหน้า BI) + Oracle + DB1
 * เฉพาะกลุ่มสินค้าหยอดเหรียญ → bi-dashboard/exec-snapshot.js
 * ใช้: node tools/make-exec-snapshot.js "<Oracle.xls>" "<DB1.xls>"
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

/* ---------- zip/xlsx ---------- */
function unzip(file) {
  const b = fs.readFileSync(file);
  const u16 = o => b.readUInt16LE(o), u32 = o => b.readUInt32LE(o);
  let eocd = -1;
  for (let i = b.length - 22; i >= 0; i--) { if (u32(i) === 0x06054b50) { eocd = i; break; } }
  const count = u16(eocd + 10);
  let p = u32(eocd + 16);
  const out = {};
  for (let i = 0; i < count; i++) {
    const method = u16(p + 10), csize = u32(p + 20), nl = u16(p + 28), el = u16(p + 30), cl = u16(p + 32);
    const lho = u32(p + 42);
    const name = b.slice(p + 46, p + 46 + nl).toString('utf8');
    const lnl = u16(lho + 26), lel = u16(lho + 28);
    const start = lho + 30 + lnl + lel;
    const raw = b.slice(start, start + csize);
    out[name] = method === 0 ? raw : zlib.inflateRawSync(raw);
    p += 46 + nl + el + cl;
  }
  return out;
}
const unesc = s => String(s).replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#(\d+);/g, (_, d) => String.fromCharCode(+d));
function sharedStrings(xml) {
  const list = [], re = /<si>([\s\S]*?)<\/si>/g;
  let m;
  while ((m = re.exec(xml))) list.push(unesc((m[1].match(/<t[^>]*>([\s\S]*?)<\/t>/g) || []).map(x => x.replace(/<[^>]+>/g, '')).join('')));
  return list;
}
const colIdx = s => { let n = 0; for (const ch of s) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1; };
function parse(file) {
  const z = unzip(file);
  const ss = z['xl/sharedStrings.xml'] ? sharedStrings(z['xl/sharedStrings.xml'].toString('utf8')) : [];
  const xml = z['xl/worksheets/sheet1.xml'].toString('utf8');
  const out = [];
  const rowRe = /<row[^>]*r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g;
  let m;
  while ((m = rowRe.exec(xml))) {
    const cells = [];
    const cRe = /<c([^>]*)>([\s\S]*?)<\/c>/g;
    let c;
    while ((c = cRe.exec(m[2]))) {
      const attrs = c[1], raw = c[2];
      const ref = (attrs.match(/r="([A-Z]+)\d+"/) || [])[1];
      const t = (attrs.match(/t="(\w+)"/) || [])[1] || '';
      const v = (raw.match(/<v>([\s\S]*?)<\/v>/) || [])[1];
      let val = '';
      if (t === 's' && v != null) val = ss[+v] || '';
      else if (t === 'inlineStr') val = unesc((raw.match(/<t[^>]*>([\s\S]*?)<\/t>/) || [])[1] || '');
      else val = v == null ? '' : v;
      cells[ref ? colIdx(ref) : cells.length] = val;
    }
    out.push(cells);
  }
  return out;
}

const num = (v, d) => { const x = parseFloat(v); return isFinite(x) ? +x.toFixed(d == null ? 2 : d) : 0; };
const str = v => String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
const mdOf = s => { const n = Number(s); if (!isFinite(n) || n <= 20000) return ''; const dt = new Date(Date.UTC(1899, 11, 30) + n * 86400000); return dt.getUTCFullYear() + '-' + String(dt.getUTCMonth() + 1).padStart(2, '0'); };
const normM = m => { const s = str(m); return /^\d{6}$/.test(s) ? s.slice(0, 4) + '-' + s.slice(4) : s; };

/* ---------- ListBooking (snapshot ของหน้า BI) ---------- */
function readLB() {
  const f = path.join(__dirname, '..', 'bi-dashboard', 'data-snapshot.js');
  const txt = fs.readFileSync(f, 'utf8');
  const payload = JSON.parse(txt.slice(txt.indexOf('{'), txt.lastIndexOf('}') + 1));
  const src = payload.data || [];
  const toSerial = iso => {
    if (!iso) return 0;
    const dt = new Date(iso);
    if (isNaN(dt)) return 0;
    return Math.round((dt.getTime() - Date.UTC(1899, 11, 30)) / 86400000) + 0;   /* UTC date → serial */
  };
  return src.map(d => {
    const iso = d.dateSO && d.dateSO.__d ? d.dateSO.__d : null;
    const dt = iso ? new Date(iso) : null;
    let dSerial = 0;
    if (dt && !isNaN(dt)) dSerial = Math.round((Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate()) - Date.UTC(1899, 11, 30)) / 86400000);
    const m = d.mth ? String(d.mth).slice(0, 4) + '-' + String(d.mth).slice(4) : mdOf(dSerial);
    return {
      src: 'LB',
      t: str(d.so), d: dSerial, m: m,
      cu: str(d.customer), it: str(d.product), grp: str(d.group),
      q: num(d.units, 0), a: num(d.revenue, 2),
      sp: str(d.salesperson), dv: str(d.team), ch: str(d.channel), st: str(d.status3),
      pv: str(d.province), pk: str(d.pkg)
    };
  });
}

/* ---------- Oracle ---------- */
const O = { t: 0, date: 1, custNo: 2, cust: 3, item: 5, qty: 6, amount: 7, invType: 8, group: 13, channel: 16, sales: 18, mth: 20, departName: 31, divisionName: 33 };
function readOracle(file) {
  const all = parse(file); all.shift();
  return all.filter(c => c && c[O.t]).map(c => ({
    src: 'Oracle',
    t: str(c[O.t]), d: num(c[O.date], 0), m: normM(c[O.mth]) || mdOf(c[O.date]),
    cu: str(c[O.cust]), it: str(c[O.item]), grp: str(c[O.group]),
    q: num(c[O.qty], 0), a: num(c[O.amount], 2),
    sp: str(c[O.sales]), dv: str(c[O.divisionName]), ch: str(c[O.channel]), st: str(c[O.invType])
  }));
}

/* ---------- DB1 ---------- */
const D1 = { contract: 0, cust: 3, sales: 37, dept: 39, front: 40, install: 56, item: 62, group: 63, net: 69, saleStatus: 83, channel: 114, so: 119, soDate: 120 };
function readDB1(file) {
  const all = parse(file); all.shift();
  return all.filter(c => c && (c[D1.contract] || c[D1.so])).map(c => ({
    src: 'DB1',
    t: str(c[D1.contract] || c[D1.so]),
    d: num(c[D1.soDate], 0) || num(c[D1.install], 0),
    m: mdOf(num(c[D1.soDate], 0) || num(c[D1.install], 0)),
    cu: str(c[D1.cust]), it: str(c[D1.item]), grp: str(c[D1.group]),
    q: 1, a: num(c[D1.net], 2),
    sp: str(c[D1.sales]), dv: str(c[D1.dept] || c[D1.front]), ch: str(c[D1.channel]), st: str(c[D1.saleStatus]),
    pv: str(c[14]), pk: ''
  }));
}

/* ---------- ตัวกรองหยอดเหรียญ ---------- */
const COIN = /หยอดเหรียญ|vending/i;
const isCoin = r => COIN.test(r.it) || COIN.test(r.grp);

/* ---------- main ---------- */
const args = process.argv.slice(2);
const rows = [];
const rawCount = {};
const push = (list, tag) => {
  rawCount[tag] = list.length;
  list.filter(isCoin).forEach(r => rows.push(r));
};
push(readLB(), 'LB');
args.forEach(f => {
  const base = path.basename(f);
  push(/DB1/i.test(base) ? readDB1(f) : readOracle(f), /DB1/i.test(base) ? 'DB1' : 'Oracle');
});
rows.sort((a, b) => b.d - a.d);
const uniq = k => [...new Set(rows.map(r => r[k]).filter(Boolean))].sort();
const bySrc = {};
rows.forEach(r => { const o = bySrc[r.src] = bySrc[r.src] || { n: 0, a: 0 }; o.n++; o.a += r.a; });
Object.keys(bySrc).forEach(k => { bySrc[k].a = Math.round(bySrc[k].a); });

const payload = {
  ver: 1,
  meta: {
    files: ['ListBooking (BI snapshot)'].concat(args.map(f => path.basename(f))),
    built: new Date().toISOString(),
    raw: rawCount,
    rows: rows.length,
    bySrc,
    months: uniq('m'),
    groups: uniq('grp'),
    rule: 'กลุ่ม/ชื่อสินค้าที่มีคำว่า “หยอดเหรียญ” หรือ Vending'
  },
  rows
};
const out = path.join(__dirname, '..', 'bi-dashboard', 'exec-snapshot.js');
fs.writeFileSync(out, '/* snapshot รวม 3 แหล่ง (ListBooking + Oracle + DB1) — สร้างอัตโนมัติ */\nwindow.EXEC_DATA = ' + JSON.stringify(payload) + ';\n', 'utf8');
console.log('rows=' + rows.length + ' bytes=' + (fs.statSync(out).size / 1048576).toFixed(2) + 'MB');
console.log('raw: ' + JSON.stringify(rawCount));
console.log('bySrc: ' + JSON.stringify(bySrc));
console.log('months: ' + payload.meta.months.join(','));
