/** อ่าน xlsx (zip) แบบไม่พึ่ง lib — ใช้สำรวจไฟล์ Oracle/Database */
const fs = require('fs');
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

function sharedStrings(xml) {
  const list = [];
  const re = /<si>([\s\S]*?)<\/si>/g;
  let m;
  while ((m = re.exec(xml))) {
    const txt = (m[1].match(/<t[^>]*>([\s\S]*?)<\/t>/g) || [])
      .map(x => x.replace(/<[^>]+>/g, '')).join('');
    list.push(txt.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"'));
  }
  return list;
}

function rows(xml, ss, maxRows) {
  const out = [];
  const rowRe = /<row[^>]*r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g;
  let m;
  while ((m = rowRe.exec(xml))) {
    const cells = [];
    const cRe = /<c([^>]*)>([\s\S]*?)<\/c>/g;
    let c;
    while ((c = cRe.exec(m[2]))) {
      const attrs = c[1];
      const ref = (attrs.match(/r="([A-Z]+)(\d+)"/) || []);
      const t = (attrs.match(/t="(\w+)"/) || [])[1] || '';
      const raw = c[2];
      const v = (raw.match(/<v>([\s\S]*?)<\/v>/) || [])[1];
      let val = '';
      if (t === 's' && v != null) val = ss[+v] || '';
      else if (t === 'inlineStr') val = (raw.match(/<t[^>]*>([\s\S]*?)<\/t>/) || [])[1] || '';
      else val = v == null ? '' : v;
      const col = ref[1] ? colIdx(ref[1]) : cells.length;
      cells[col] = String(val);
    }
    out.push({ n: +m[1], cells });
    if (maxRows && out.length >= maxRows) break;
  }
  return out;
}

function colIdx(s) { let n = 0; for (const ch of s) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1; }

const file = process.argv[2];
const z = unzip(file);
const ss = z['xl/sharedStrings.xml'] ? sharedStrings(z['xl/sharedStrings.xml'].toString('utf8')) : [];
const sheetName = Object.keys(z).find(k => /^xl\/worksheets\/sheet1\.xml$/.test(k));
const xml = z[sheetName].toString('utf8');
const rs = rows(xml, ss, +(process.argv[3] || 25));
rs.forEach(r => {
  const cells = r.cells.map((c, i) => c && c !== '' ? colName(i) + '=' + c.slice(0, 22) : null).filter(Boolean);
  console.log('r' + r.n + ' | ' + cells.join(' | '));
});
console.log('\nTOTAL ROWS IN SHEET: ' + (xml.match(/<row /g) || []).length);
function colName(i) { let s = ''; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
