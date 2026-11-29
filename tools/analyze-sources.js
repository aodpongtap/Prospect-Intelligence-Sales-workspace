/** วิเคราะห์กลุ่มสินค้า/คำว่า 'หยอดเหรียญ' ใน 2 ไฟล์ Oracle + DB1 */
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
    out.push(cells);
  }
  return out;
}

const DIR = 'C:/Users/pongtap.p/Desktop/BU Master_Vault/(พี่แหม่ม) Target DataSource_DB1 & Oracle/891011 ยอดขาย/';
const orc = parse(DIR + 'Source_Oracle25_11_2026.xls');
const db1 = parse(DIR + 'DataSource_DB125_11_2026.xls');
orc.shift(); db1.shift();

const cnt = (arr, f) => { const m = {}; arr.forEach(r => { const k = String(r[f] == null ? '' : r[f]).trim() || '(ว่าง)'; m[k] = (m[k] || 0) + 1; }); return m; };
const top = (o, n) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n).map(e => e[0] + '=' + e[1]).join(' | ');

console.log('=== Oracle rows: ' + orc.length);
console.log('Product_group:', top(cnt(orc, 13), 15));
console.log('ITEM_NAME มี "หยอดเหรียญ":', orc.filter(r => /หยอดเหรียญ/.test(String(r[5] || ''))).length);
console.log('ตัวอย่างสินค้า หยอดเหรียญ:', [...new Set(orc.filter(r => /หยอดเหรียญ/.test(String(r[5] || ''))).map(r => String(r[5]).slice(0, 40)))].slice(0, 12).join(' | '));

console.log('\n=== DB1 rows: ' + db1.length);
console.log('BL กลุ่มสินค้า:', top(cnt(db1, 63), 20));
console.log('BM ประเภทสินค้า (top10):', top(cnt(db1, 64), 10));
console.log('BK ชื่อสินค้า มี "หยอดเหรียญ":', db1.filter(r => /หยอดเหรียญ/.test(String(r[62] || ''))).length);
console.log('BK มี "ตู้กด":', db1.filter(r => /ตู้กด/.test(String(r[62] || ''))).length);
console.log('BK มี "Vending":', db1.filter(r => /vending/i.test(String(r[62] || ''))).length);
console.log('ตัวอย่าง BK หยอดเหรียญ:', [...new Set(db1.filter(r => /หยอดเหรียญ/.test(String(r[62] || ''))).map(r => String(r[62]).slice(0, 40)))].slice(0, 12).join(' | '));
console.log('DataSource (DG):', top(cnt(db1, 110), 10));
console.log('สถานะการขาย (CE):', top(cnt(db1, 83), 10));
