/**
 * สร้าง snapshot สำหรับหน้ารายงาน “ปิดยอดจริง (Oracle)”
 * ใช้: node tools/make-closing-snapshot.js "<Source_Oracle*.xls>"
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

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
  while ((m = re.exec(xml))) {
    list.push(unesc((m[1].match(/<t[^>]*>([\s\S]*?)<\/t>/g) || []).map(x => x.replace(/<[^>]+>/g, '')).join('')));
  }
  return list;
}
const colIdx = s => { let n = 0; for (const ch of s) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1; };

function parse(file) {
  const z = unzip(file);
  const ss = sharedStrings(z['xl/sharedStrings.xml'].toString('utf8'));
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
    out.push({ n: +m[1], cells });
  }
  return out;
}

/* ---------- mapping คอลัมน์ ---------- */
const C = {
  trx: 0, date: 1, custNo: 2, cust: 3, itemCode: 4, item: 5, qty: 6, amount: 7,
  invType: 8, cc: 9, ccDesc: 10, orderType: 11, company: 12, prodGroup: 13,
  famCode: 14, fam: 15, channel: 16, dept: 17, sales: 18, empId: 19, mth: 20,
  reject: 21, source: 22, catCode: 23, cat: 24, approver: 25, approverMail: 26, desc: 27,
  compCode: 28, nameTh: 29, departId: 30, departName: 31, divisionId: 32, divisionName: 33
};
const num = (v, d) => { const x = parseFloat(v); return isFinite(x) ? +x.toFixed(d == null ? 2 : d) : 0; };
const str = v => String(v == null ? '' : v).replace(/\s+/g, ' ').trim();

const file = process.argv[2];
if (!file) { console.error('usage: node tools/make-closing-snapshot.js "<file.xls>"'); process.exit(1); }
const all = parse(file);
const head = all.shift();
const rows = [];
const months = new Set(), groups = new Set(), divisions = new Set(), sales = new Set(), invTypes = new Set(), orderTypes = new Set();
all.forEach(r => {
  const c = r.cells;
  if (!c || !c[C.trx]) return;
  const o = {
    t: str(c[C.trx]), d: num(c[C.date], 0), m: str(c[C.mth]),
    cn: str(c[C.custNo]), cu: str(c[C.cust]),
    ic: str(c[C.itemCode]), it: str(c[C.item]),
    q: num(c[C.qty], 2), a: num(c[C.amount], 2),
    iv: str(c[C.invType]), ot: str(c[C.orderType]),
    pg: str(c[C.prodGroup]), fam: str(c[C.fam]),
    ch: str(c[C.channel]), dp: str(c[C.dept]), sp: str(c[C.sales]),
    app: str(c[C.approver]), div: str(c[C.divisionName]), dep: str(c[C.departName])
  };
  if (!o.m) return;
  months.add(o.m); groups.add(o.pg); divisions.add(o.div); sales.add(o.sp);
  invTypes.add(o.iv); orderTypes.add(o.ot);
  rows.push(o);
});
const payload = {
  ver: 1,
  meta: {
    file: path.basename(file),
    rows: rows.length,
    built: new Date().toISOString(),
    months: [...months].sort(),
    groups: [...groups].filter(Boolean).sort(),
    divisions: [...divisions].filter(Boolean).sort(),
    invTypes: [...invTypes].filter(Boolean).sort(),
    orderTypes: [...orderTypes].filter(Boolean).sort(),
    salesCount: sales.size
  },
  rows
};
const out = path.join(__dirname, '..', 'bi-dashboard', 'closing-snapshot.js');
fs.writeFileSync(out, '/* snapshot ปิดยอดจริง (Oracle) — สร้างอัตโนมัติ */\nwindow.CLOSING_DATA = ' + JSON.stringify(payload) + ';\n', 'utf8');
console.log('rows=' + rows.length + ' months=' + payload.meta.months.join(',') + ' bytes=' + fs.statSync(out).size);
console.log('groups: ' + payload.meta.groups.join(' | '));
console.log('divisions: ' + payload.meta.divisions.join(' | '));
console.log('invTypes: ' + payload.meta.invTypes.join(' | '));
console.log('orderTypes: ' + payload.meta.orderTypes.slice(0, 12).join(' | '));
