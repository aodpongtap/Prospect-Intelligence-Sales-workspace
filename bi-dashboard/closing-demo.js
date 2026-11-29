/* ปิดยอดจริง (Oracle) — DEMO report. อ่านจาก closing-snapshot.js เท่านั้น ไม่แตะหน้าอื่น */
(function () {
  const D = (window.CLOSING_DATA || { rows: [], meta: {} });
  const ROWS = D.rows || [];
  const META = D.meta || {};
  const el = id => document.getElementById(id);
  const TH = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

  const nf = new Intl.NumberFormat('th-TH');
  const num = v => nf.format(Math.round(v || 0));
  const baht = v => '฿' + nf.format(Math.round(v || 0));
  const big = v => {
    const a = Math.abs(v || 0);
    if (a >= 1e9) return (v < 0 ? '−' : '') + '฿' + (a / 1e9).toFixed(2) + ' พันล.';
    if (a >= 1e6) return (v < 0 ? '−' : '') + '฿' + (a / 1e6).toFixed(2) + ' ลบ.';
    return baht(v);
  };
  const mLabel = m => String(m).length === 6 ? TH[+String(m).slice(4, 6) - 1] + ' ' + (+String(m).slice(0, 4) + 543) : m;
  const isCN = r => /^CN/i.test(r.iv || '');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const months = (META.months || []).slice();
  let cur = months.length ? months[months.length - 1] : '';

  /* ---------- header ---------- */
  const sel = el('mthSel');
  sel.innerHTML = '<option value="">ทุกเดือน</option>' +
    months.slice().reverse().map(m => '<option value="' + m + '"' + (m === cur ? ' selected' : '') + '>' + mLabel(m) + '</option>').join('');
  sel.onchange = () => { cur = sel.value; render(); };

  el('meta').innerHTML = (META.file || '') + '<br>' + num(ROWS.length) + ' รายการ · ' +
    (META.months || []).map(mLabel).join(' · ');

  /* ---------- helpers ---------- */
  const pick = () => ROWS.filter(r => !cur || r.m === cur);
  const groupBy = (arr, keyFn) => {
    const m = new Map();
    arr.forEach(r => {
      const k = keyFn(r) || '(ไม่ระบุ)';
      const o = m.get(k) || { il: 0, cn: 0, net: 0, qty: 0, n: 0 };
      o.net += r.a; o.qty += r.q; o.n++;
      if (r.a >= 0) o.il += r.a; else o.cn += r.a;
      m.set(k, o);
    });
    return m;
  };
  const barsHtml = (items, fmt, opts) => {
    opts = opts || {};
    if (!items.length) return '<div style="color:#98A2B3;font-size:11.5px;padding:6px 2px">ไม่มีข้อมูล</div>';
    const max = Math.max.apply(null, items.map(x => Math.abs(x.value))) || 1;
    const tot = items.reduce((a, x) => a + Math.abs(x.value), 0) || 1;
    return '<div class="bars">' + items.map(x => {
      const w = Math.max(1.5, Math.abs(x.value) / max * 100);
      const col = x.color || (x.value < 0 ? 'linear-gradient(90deg,#FDA4AF,#E11D48)' : 'linear-gradient(90deg,#7EA6FF,#118DFF)');
      return '<div class="brow" title="' + esc(x.label) + ' · ' + fmt(x.value) + '">' +
        '<span class="nm">' + esc(x.label) + '</span>' +
        '<span class="track"><i style="width:' + w.toFixed(1) + '%;background:' + col + '"></i></span>' +
        '<span class="vl">' + fmt(x.value) + (opts.pct ? '<em>' + (Math.abs(x.value) / tot * 100).toFixed(0) + '%</em>' : '') + '</span></div>';
    }).join('') + '</div>';
  };
  const tableHtml = (head, rows) => '<table><thead><tr>' +
    head.map((h, i) => '<th' + (i ? ' class="num"' : '') + '>' + esc(h) + '</th>').join('') +
    '</tr></thead><tbody>' + rows.map(r => '<tr>' +
      r.map((c, i) => '<td' + (i ? ' class="num"' : '') + '>' + c + '</td>').join('') +
      '</tr>').join('') + '</tbody></table>';

  /* ---------- render ---------- */
  function render() {
    const rows = pick();
    const net = rows.reduce((a, r) => a + r.a, 0);
    const il = rows.filter(r => r.a >= 0).reduce((a, r) => a + r.a, 0);
    const cn = rows.filter(r => r.a < 0).reduce((a, r) => a + r.a, 0);
    const qty = rows.reduce((a, r) => a + r.q, 0);
    const custs = new Set(rows.map(r => r.cn || r.cu)).size;
    const cnN = rows.filter(r => isCN(r)).length;

    el('kpis').innerHTML = [
      { l: 'ยอดสุทธิ (ปิดจริง)', v: big(net), s: cur ? mLabel(cur) : 'ทุกเดือน', c: '#0F172A' },
      { l: 'ใบแจ้งหนี้ (IL)', v: big(il), s: num(rows.filter(r => r.a >= 0).length) + ' รายการ', c: '#118DFF' },
      { l: 'เครดิต (CN)', v: big(cn), s: num(cnN) + ' รายการ', c: '#E11D48' },
      { l: 'ลูกค้า', v: num(custs) + ' ราย', s: num(rows.length) + ' รายการขาย', c: '#7C3AED' },
      { l: 'ปริมาณ (Qty)', v: num(qty), s: 'รวมทุกสินค้า', c: '#F59E0B' }
    ].map(k => '<div class="kpi" style="--k:' + k.c + '"><div class="l">' + esc(k.l) + '</div>' +
      '<div class="v">' + k.v + '</div><div class="s">' + esc(k.s) + '</div></div>').join('');

    /* แนวโน้มรายเดือน */
    const mMap = new Map();
    ROWS.forEach(r => {
      const o = mMap.get(r.m) || { il: 0, cn: 0, net: 0 };
      if (r.a >= 0) o.il += r.a; else o.cn += r.a;
      o.net += r.a;
      mMap.set(r.m, o);
    });
    const mList = (META.months || []).map(m => ({ m, ...(mMap.get(m) || { il: 0, cn: 0, net: 0 }) }));
    const mx = Math.max.apply(null, mList.map(x => Math.max(x.il, Math.abs(x.cn)))) || 1;
    el('cMonth').innerHTML = mList.length ? (
      '<div class="cols">' + mList.map(x =>
        '<div class="col" title="' + mLabel(x.m) + ' · สุทธิ ' + big(x.net) + '">' +
          '<b>' + (Math.abs(x.net) >= 1e6 ? (x.net / 1e6).toFixed(1) + 'ลบ.' : num(x.net)) + '</b>' +
          '<div class="stack">' +
            '<div class="il" style="height:' + (x.il / mx * 78).toFixed(1) + '%"></div>' +
            '<div class="cn" style="height:' + (Math.abs(x.cn) / mx * 78).toFixed(1) + '%"></div>' +
          '</div>' +
          '<span>' + mLabel(x.m).replace(' ' + (String(x.m).slice(0, 4) * 1 + 543), '') + '</span>' +
        '</div>').join('') + '</div>' +
      '<div class="lgd"><span><i style="background:#118DFF"></i>IL (บวก)</span><span><i style="background:#E11D48"></i>CN (ลบ)</span></div>'
    ) : '';

    /* กลุ่มสินค้า */
    const g = [...groupBy(rows, r => r.pg).entries()].map(e => ({ label: e[0], value: e[1].net }))
      .filter(x => Math.abs(x.value) >= 1).sort((a, b) => Math.abs(b.value) - Math.abs(a.value)).slice(0, 9);
    el('cGroup').innerHTML = barsHtml(g, big, { pct: true });
    el('cGroupN').textContent = num(rows.length) + ' รายการ';

    /* ฝ่าย */
    const d = [...groupBy(rows, r => r.div).entries()].map(e => ({ label: e[0], value: e[1].net }))
      .filter(x => Math.abs(x.value) >= 1).sort((a, b) => Math.abs(b.value) - Math.abs(a.value)).slice(0, 8);
    el('cDiv').innerHTML = barsHtml(d, big, { pct: true });

    /* พนักงานขาย */
    const sp = [...groupBy(rows, r => String(r.sp || '').replace(/^[A-Z]{1,2}\d{2,6}\s*[-–]\s*/, '').trim()).entries()]
      .map(e => ({ label: e[0], value: e[1].net })).filter(x => Math.abs(x.value) >= 1)
      .sort((a, b) => b.value - a.value).slice(0, 10);
    el('cSales').innerHTML = barsHtml(sp, big, { pct: true });

    /* ลูกค้า Top 15 */
    const cMap = new Map();
    rows.forEach(r => {
      const k = r.cu || r.cn || '(ไม่ระบุ)';
      const o = cMap.get(k) || { net: 0, il: 0, cn: 0, qty: 0, n: 0 };
      o.net += r.a; o.qty += r.q; o.n++;
      if (r.a >= 0) o.il += r.a; else o.cn += r.a;
      cMap.set(k, o);
    });
    const cTop = [...cMap.entries()].sort((a, b) => b[1].net - a[1].net).slice(0, 15);
    el('cusN').textContent = 'จาก ' + num(cMap.size) + ' ราย';
    el('tCus').innerHTML = tableHtml(['ลูกค้า', 'SO', 'Qty', 'IL', 'CN', 'สุทธิ'],
      cTop.map(e => [esc(String(e[0]).slice(0, 40)), num(e[1].n), num(e[1].qty),
        '<span class="pos">' + baht(e[1].il) + '</span>',
        e[1].cn ? '<span class="neg">' + baht(e[1].cn) + '</span>' : '–',
        '<b>' + baht(e[1].net) + '</b>']));

    /* CN ล่าสุด */
    const cnRows = rows.filter(r => r.a < 0).sort((a, b) => (b.d - a.d) || String(b.t).localeCompare(String(a.t))).slice(0, 12);
    el('tCn').innerHTML = tableHtml(['ลูกค้า · สินค้า', 'วันที่', 'ยอด'],
      cnRows.map(r => [esc(String(r.cu || '').slice(0, 22)) + '<div style="color:#98A2B3;font-size:10.5px">' + esc(String(r.it || '').slice(0, 24)) + '</div>',
        r.d ? new Date(Date.UTC(1899, 11, 30) + r.d * 86400000).toISOString().slice(8, 10) + '/' + new Date(Date.UTC(1899, 11, 30) + r.d * 86400000).toISOString().slice(5, 7) : '-',
        '<span class="neg">' + baht(r.a) + '</span>']));

    el('note').innerHTML = 'ที่มาข้อมูล: <b>' + esc(META.file || '-') + '</b> · ' + num(META.rows || ROWS.length) +
      ' รายการ · สร้างเมื่อ ' + esc(String(META.built || '').slice(0, 16).replace('T', ' ')) +
      '<br>หน้านี้เป็น <b>DEMO</b> สำหรับดูรูปแบบรายงานจากไฟล์ปิดยอดจริง — แยกจากหน้า BI เดิมทั้งหมด (ไม่กระทบข้อมูลหรือตัวกรองของหน้าอื่น)';
  }

  render();
})();
