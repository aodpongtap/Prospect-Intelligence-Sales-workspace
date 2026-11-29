/* ปิดยอดจริง (Oracle + DB1 · เฉพาะกลุ่มหยอดเหรียญ) — DEMO report. ใช้ข้อมูลจาก closing-snapshot.js เท่านั้น */
(function () {
  const D = (window.CLOSING_DATA || { rows: [], meta: {} });
  const ROWS = D.rows || [];
  const META = D.meta || {};
  const el = id => document.getElementById(id);
  const TH = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  const nf = new Intl.NumberFormat('th-TH');
  const num = v => nf.format(Math.round(v || 0));
  const baht = v => (v < 0 ? '−' : '') + '฿' + nf.format(Math.round(Math.abs(v || 0)));
  const big = v => {
    const a = Math.abs(v || 0);
    if (a >= 1e9) return (v < 0 ? '−' : '') + '฿' + (a / 1e9).toFixed(2) + ' พันล.';
    if (a >= 1e6) return (v < 0 ? '−' : '') + '฿' + (a / 1e6).toFixed(2) + ' ลบ.';
    return baht(a);
  };
  const mLabel = m => {
    const s = String(m || '');
    if (/^\d{4}-\d{2}$/.test(s)) return TH[+s.slice(5, 7) - 1] + ' ' + (+s.slice(0, 4) + 543);
    if (/^\d{6}$/.test(s)) return TH[+s.slice(4, 6) - 1] + ' ' + (+s.slice(0, 4) + 543);
    return s;
  };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const shortM = m => mLabel(m).split(' ')[0];
  const dmy = s => { const n = Number(s); if (!isFinite(n) || n <= 20000) return '-'; const dt = new Date(Date.UTC(1899, 11, 30) + n * 86400000); return String(dt.getUTCDate()).padStart(2, '0') + '/' + String(dt.getUTCMonth() + 1).padStart(2, '0'); };

  const months = (META.months || []).slice();
  let curM = '';                       /* ค่าเริ่มต้น = ทุกเดือน (เห็นภาพรวมทั้งสองแหล่ง) */
  let curSrc = '';

  /* ---------- header ---------- */
  const sel = el('mthSel');
  sel.innerHTML = '<option value="">ทุกเดือน</option>' +
    months.slice().reverse().map(m => '<option value="' + m + '"' + (m === curM ? ' selected' : '') + '>' + mLabel(m) + '</option>').join('');
  sel.onchange = () => { curM = sel.value; render(); };
  const srcSel = el('srcSel');
  srcSel.innerHTML = '<option value="">รวม 2 แหล่ง</option><option value="Oracle">Oracle</option><option value="DB1">DB1</option>';
  srcSel.onchange = () => { curSrc = srcSel.value; render(); };
  el('meta').innerHTML = (META.files || []).join(' + ') + '<br>' + num(META.rows || ROWS.length) +
    ' รายการหยอดเหรียญ · จากทั้งหมด ' + num(META.rowsAll || 0) + ' รายการ';

  /* ---------- helpers ---------- */
  const pick = () => ROWS.filter(r => (!curM || r.m === curM) && (!curSrc || r.src === curSrc));
  const group = (arr, keyFn) => {
    const m = new Map();
    arr.forEach(r => {
      const k = keyFn(r) || '(ไม่ระบุ)';
      const o = m.get(k) || { v: 0, n: 0 };
      o.v += r.a; o.n++;
      m.set(k, o);
    });
    return m;
  };
  const bars = (items, fmt, opts) => {
    opts = opts || {};
    if (!items.length) return '<div class="empty">ไม่มีข้อมูล</div>';
    const max = Math.max.apply(null, items.map(x => Math.abs(x.v))) || 1;
    const tot = items.reduce((a, x) => a + Math.abs(x.v), 0) || 1;
    return '<div class="bars">' + items.map(x => {
      const w = Math.max(1.5, Math.abs(x.v) / max * 100);
      const col = x.v < 0 ? 'linear-gradient(90deg,#FDA4AF,#E11D48)' : 'linear-gradient(90deg,#7EA6FF,#118DFF)';
      return '<div class="brow" title="' + esc(x.label) + ' · ' + fmt(x.v) + ' · ' + x.n + ' รายการ">' +
        '<span class="nm">' + esc(x.label) + '</span>' +
        '<span class="track"><i style="width:' + w.toFixed(1) + '%;background:' + col + '"></i></span>' +
        '<span class="vl">' + fmt(x.v) + (opts.pct ? '<em>' + (Math.abs(x.v) / tot * 100).toFixed(0) + '%</em>' : '') + '</span></div>';
    }).join('') + '</div>';
  };
  const table = (head, rows) => '<table><thead><tr>' +
    head.map((h, i) => '<th' + (i ? ' class="num"' : '') + '>' + h + '</th>').join('') + '</tr></thead><tbody>' +
    rows.map(r => '<tr>' + r.map((c, i) => '<td' + (i ? ' class="num"' : '') + '>' + c + '</td>').join('') + '</tr>').join('') +
    '</tbody></table>';

  /* ---------- render ---------- */
  function render() {
    const rows = pick();
    const sum = a => a.reduce((x, r) => x + r.a, 0);
    const ora = rows.filter(r => r.src === 'Oracle');
    const db1 = rows.filter(r => r.src === 'DB1');
    const net = sum(rows), netO = sum(ora), netD = sum(db1);
    const neg = rows.filter(r => r.a < 0);
    const custs = new Set(rows.map(r => r.cu)).size;

    el('kpis').innerHTML = [
      { l: 'ยอดสุทธิ (ปิดจริง)', v: big(net), s: curM ? mLabel(curM) : 'ทุกเดือน', c: '#0F172A' },
      { l: 'Oracle', v: big(netO), s: num(ora.length) + ' รายการ', c: '#118DFF' },
      { l: 'DB1', v: big(netD), s: num(db1.length) + ' รายการ', c: '#7C3AED' },
      { l: 'ลูกค้า / รายการ', v: num(custs) + ' ราย', s: num(rows.length) + ' รายการขาย', c: '#F59E0B' },
      { l: 'ค่าลบ / เครดิต', v: big(neg.reduce((a, r) => a + r.a, 0)), s: num(neg.length) + ' รายการ', c: '#E11D48' }
    ].map(k => '<div class="kpi" style="--k:' + k.c + '"><div class="l">' + esc(k.l) + '</div>' +
      '<div class="v">' + k.v + '</div><div class="s">' + esc(k.s) + '</div></div>').join('');

    /* แนวโน้มรายเดือน แยกแหล่ง */
    const mv = new Map();
    ROWS.forEach(r => {
      if (curSrc && r.src !== curSrc) return;
      const o = mv.get(r.m) || { o: 0, d: 0 };
      if (r.src === 'Oracle') o.o += r.a; else o.d += r.a;
      mv.set(r.m, o);
    });
    const list = months.map(m => ({ m: m, o: (mv.get(m) || { o: 0, d: 0 }).o, d: (mv.get(m) || { o: 0, d: 0 }).d }));
    const mx = Math.max.apply(null, list.map(x => Math.max(Math.abs(x.o), Math.abs(x.d)))) || 1;
    const H = 130;
    el('cMonth').innerHTML = list.length ? (
      '<div class="cols">' + list.map(x =>
        '<div class="col" title="' + mLabel(x.m) + ' · Oracle ' + big(x.o) + ' · DB1 ' + big(x.d) + '">' +
          '<b>' + (Math.abs(x.o + x.d) >= 1e6 ? ((x.o + x.d) / 1e6).toFixed(1) + 'ลบ.' : num(x.o + x.d)) + '</b>' +
          '<div class="stack">' +
            '<div class="seg o" style="height:' + Math.max(2, Math.round(Math.abs(x.o) / mx * H)) + 'px"></div>' +
            '<div class="seg d" style="height:' + Math.max(2, Math.round(Math.abs(x.d) / mx * H)) + 'px"></div>' +
          '</div><span>' + shortM(x.m) + '</span>' +
        '</div>').join('') + '</div>' +
      '<div class="lgd"><span><i style="background:#118DFF"></i>Oracle</span><span><i style="background:#7C3AED"></i>DB1</span></div>'
    ) : '';

    /* กลุ่มสินค้า */
    const g = [...group(rows, r => r.grp).entries()].map(e => ({ label: e[0], v: e[1].v, n: e[1].n }))
      .filter(x => Math.abs(x.v) >= 1).sort((a, b) => Math.abs(b.v) - Math.abs(a.v)).slice(0, 9);
    el('cGroup').innerHTML = bars(g, big, { pct: true });
    el('cGroupN').textContent = num(g.length) + ' กลุ่ม';

    /* ฝ่าย */
    const dv = [...group(rows, r => r.dv).entries()].map(e => ({ label: e[0], v: e[1].v, n: e[1].n }))
      .filter(x => Math.abs(x.v) >= 1).sort((a, b) => Math.abs(b.v) - Math.abs(a.v)).slice(0, 8);
    el('cDiv').innerHTML = bars(dv, big, { pct: true });

    /* พนักงานขาย */
    const sp = [...group(rows, r => String(r.sp || '').replace(/^[A-Z]{1,2}\d{2,6}\s*[-–]\s*/, '').trim()).entries()]
      .map(e => ({ label: e[0], v: e[1].v, n: e[1].n })).filter(x => Math.abs(x.v) >= 1)
      .sort((a, b) => b.v - a.v).slice(0, 10);
    el('cSales').innerHTML = bars(sp, big, { pct: true });

    /* ลูกค้า Top 15 */
    const cm = new Map();
    rows.forEach(r => {
      const k = r.cu || '(ไม่ระบุ)';
      const o = cm.get(k) || { o: 0, d: 0, n: 0 };
      o.n++; if (r.src === 'Oracle') o.o += r.a; else o.d += r.a;
      cm.set(k, o);
    });
    const cTop = [...cm.entries()].sort((a, b) => (b[1].o + b[1].d) - (a[1].o + a[1].d)).slice(0, 15);
    el('cusN').textContent = 'จาก ' + num(cm.size) + ' ราย';
    el('tCus').innerHTML = table(['ลูกค้า', 'รายการ', 'Oracle', 'DB1', 'สุทธิ'],
      cTop.map(e => [esc(String(e[0]).slice(0, 40)), num(e[1].n),
        e[1].o ? baht(e[1].o) : '–', e[1].d ? baht(e[1].d) : '–',
        '<b>' + baht(e[1].o + e[1].d) + '</b>']));

    /* รายการล่าสุด */
    const latest = rows.slice(0, 14);
    el('tCn').innerHTML = table(['ลูกค้า · สินค้า', 'วันที่', 'แหล่ง', 'ยอด'],
      latest.map(r => [esc(String(r.cu).slice(0, 24)) +
        '<div style="color:#98A2B3;font-size:10.5px">' + esc(String(r.it).slice(0, 26)) + '</div>',
        dmy(r.d),
        '<span class="tag ' + (r.src === 'Oracle' ? 'ora' : 'db') + '">' + r.src + '</span>',
        '<span class="' + (r.a < 0 ? 'neg' : 'pos') + '">' + baht(r.a) + '</span>']));

    el('note').innerHTML = 'แหล่งข้อมูล: <b>' + esc((META.files || []).join(' + ')) + '</b> · ' +
      num(META.rows || ROWS.length) + ' รายการกลุ่มหยอดเหรียญ (จาก ' + num(META.rowsAll || 0) + ' รายการทั้งหมด)' +
      '<br>เกณฑ์คัด: ' + esc(META.rule || '-') + ' · สร้างเมื่อ ' + esc(String(META.built || '').slice(0, 16).replace('T', ' ')) +
      '<br>หน้านี้เป็น <b>DEMO</b> แยกจากหน้า BI เดิมทั้งหมด';
  }

  render();
})();
