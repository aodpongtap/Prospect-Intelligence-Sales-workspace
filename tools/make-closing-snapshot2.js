/**
 * รวม 2 ไฟล์ปิดยอด (Oracle + DB1) → เฉพาะกลุ่มสินค้าหยอดเหรียญ
 * ใช้: node tools/make-closing-snapshot2.js "<Source_Oracle*.xls>" "<DataSource_DB1*.xls>"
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
const mdOf = serial => {
  const n = Number(serial);
  if (!isFinite(n) || n <= 20000) return '';
  const dt = new Date(Date.UTC(1899, 11, 30) + n * 86400000);
  return dt.getUTCFullYear() + '-' + String(dt.getUTCMonth() + 1).padStart(2, '0');
};
const normM = m => { const s = str(m); return /^\d{6}$/.test(s) ? s.slice(0, 4) + '-' + s.slice(4) : s; };

/* ---------- Oracle ---------- */
const O = { t: 0, date: 1, custNo: 2, cust: 3, itemCode: 4, item: 5, qty: 6, amount: 7, invType: 8, orderType: 11, group: 13, channel: 16, sales: 18, mth: 20, approver: 25, departName: 31, divisionName: 33 };
function readOracle(file) {
  const all = parse(file); all.shift();
  return all.filter(c => c && c[O.t]).map(c => ({
    src: 'Oracle',
    t: str(c[O.t]), d: num(c[O.date], 0), m: normM(c[O.mth]) || mdOf(c[O.date]),
    cu: str(c[O.cust]), cn: str(c[O.custNo]),
    it: str(c[O.item]), grp: str(c[O.group]),
    q: num(c[O.qty], 0), a: num(c[O.amount], 2),
    iv: str(c[O.invType]), ch: str(c[O.channel]), sp: str(c[O.sales]),
    dv: str(c[O.divisionName]), dp: str(c[O.departName])
  }));
}

/* ---------- DB1 ---------- */
const D1 = { contract: 0, cust: 3, province: 14, sales: 37, dept: 39, front: 40, status: 55, install: 56, itemCode: 60, itemDesc: 61, item: 62, group: 63, type: 64, net: 69, cash: 70, price: 71, disc: 72, saleStatus: 83, channel: 114, so: 119, soDate: 120, src: 110 };
function readDB1(file) {
  const all = parse(file); all.shift();
  return all.filter(c => c && (c[D1.contract] || c[D1.so])).map(c => ({
    src: 'DB1',
    t: str(c[D1.contract] || c[D1.so]),
    d: num(c[D1.soDate], 0) || num(c[D1.install], 0),
    m: mdOf(num(c[D1.soDate], 0) || num(c[D1.install], 0)),
    cu: str(c[D1.cust]), cn: str(c[D1.so]),
    it: str(c[D1.item] || c[D1.itemDesc]), grp: str(c[D1.group]),
    q: 1, a: num(c[D1.net], 2),
    iv: str(c[D1.saleStatus]), ch: str(c[D1.channel]), sp: str(c[D1.sales]),
    dv: str(c[D1.dept]), dp: str(c[D1.front])
  }));
}

/* ---------- ตัวกรอง “กลุ่มสินค้าหยอดเหรียญ” ---------- */
const COIN = /หยอดเหรียญ/;
const COIN_GROUP = /^(ตู้กดน้ำหยอดเหรียญ|เครื่องชงกาแฟหยอดเหรียญ|เครื่องซักผ้าหยอดเหรียญ|เครื่องทำน้ำแข็งหยอดเหรียญ)$/;
const isCoin = r => COIN.test(r.it) || COIN_GROUP.test(r.grp) || COIN.test(r.grp);

/* ---------- main ---------- */
const args = process.argv.slice(2);
if (!args.length) { console.error('usage: node tools/make-closing-snapshot2.js "<Oracle.xls>" ["<DB1.xls>"]'); process.exit(1); }
const rows = [];
let rawAll = 0;
args.forEach(f => {
  const name = path.basename(f);
  const list = /DB1/i.test(name) ? readDB1(f) : readOracle(f);
  rawAll += list.length;
  list.filter(isCoin).forEach(r => rows.push(r));
});
rows.sort((a, b) => (b.d - a.d));
const uniq = k => [...new Set(rows.map(r => r[k]).filter(Boolean))].sort();
const payload = {
  ver: 2,
  meta: {
    files: args.map(f => path.basename(f)),
    built: new Date().toISOString(),
    rowsAll: rawAll,
    rows: rows.length,
    months: uniq('m'),
    groups: uniq('grp'),
    divisions: uniq('dv'),
    channels: uniq('ch'),
    rule: 'สินค้า/กลุ่ม ที่มีคำว่า “หยอดเหรียญ” (ทั้ง 2 แหล่ง)'
  },
  rows
};
const out = path.join(__dirname, '..', 'bi-dashboard', 'closing-snapshot.js');
fs.writeFileSync(out, '/* snapshot ปิดยอดจริง (Oracle + DB1 · เฉพาะกลุ่มหยอดเหรียญ) — สร้างอัตโนมัติ */\nwindow.CLOSING_DATA = ' + JSON.stringify(payload) + ';\n', 'utf8');
console.log('raw=' + rawAll + ' → coin-op=' + rows.length + ' bytes=' + fs.statSync(out).size);
console.log('months: ' + payload.meta.months.join(','));
console.log('groups: ' + payload.meta.groups.join(' | '));
const bySrc = {};
rows.forEach(r => { const o = bySrc[r.src] = bySrc[r.src] || { n: 0, a: 0 }; o.n++; o.a += r.a; });
console.log('bySource: ' + JSON.stringify(bySrc));
