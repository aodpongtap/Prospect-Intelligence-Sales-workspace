/* Command Center · ปิดยอดกลุ่มหยอดเหรียญ (ListBooking + Oracle + DB1) — DEMO */
(function () {
  const D = (window.EXEC_DATA || { rows: [], meta: {} });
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
  const mLabel = m => { const s = String(m || ''); return /^\d{4}-\d{2}$/.test(s) ? TH[+s.slice(5, 7) - 1] + ' ' + (+s.slice(0, 4) + 543) : s; };
  const shortM = m => mLabel(m).split(' ')[0] + ' ' + String(m).slice(2, 4);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const dmy = s => { const n = Number(s); if (!isFinite(n) || n <= 20000) return '-'; const dt = new Date(Date.UTC(1899, 11, 30) + n * 86400000); return String(dt.getUTCDate()).padStart(2, '0') + '/' + String(dt.getUTCMonth() + 1).padStart(2, '0'); };
  const shift = (m, n) => { if (!m) return m; const d = new Date(+m.slice(0, 4), +m.slice(5, 7) - 1 + n, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
  const pctOf = (a, b) => b ? (a / b * 100) : 0;

  const SRC = [
    { k: 'LB', name: 'ListBooking', c: '#3B82F6', cls: 'lb' },
    { k: 'Oracle', name: 'Oracle', c: '#10B981', cls: 'ora' },
    { k: 'DB1', name: 'DB1', c: '#8B5CF6', cls: 'db' }
  ];
  const months = (META.months || []).slice();
  const lastM = months.length ? months[months.length - 1] : '';
  const defFrom = months[Math.max(0, months.length - 7)] || lastM;
  const on = new Set(['LB', 'Oracle', 'DB1']);

  const fam = g => {
    const x = String(g || '');
    if (/ตู้กดน้ำ/.test(x)) return 'ตู้กดน้ำหยอดเหรียญ';
    if (/กาแฟ/.test(x)) return 'เครื่องชงกาแฟ';
    if (/ซักผ้า/.test(x)) return 'เครื่องซักผ้า';
    if (/น้ำแข็ง/.test(x)) return 'เครื่องทำน้ำแข็ง';
    if (/สารกรอง|เครื่องกรอง/.test(x)) return 'เครื่องกรองน้ำ';
    if (/ตู้กด|ตู้อัตโนมัติ/.test(x)) return 'ตู้กด / อื่น ๆ';
    return 'อื่น ๆ';
  };
  const cleanSp = s => String(s || '').replace(/^[A-Z]{1,2}\d{2,6}\s*[-–]\s*/, '').trim() || '(ไม่ระบุ)';

  /* header */
  const fillSel = (sel, val) => { sel.innerHTML = months.map(m => '<option value="' + m + '">' + mLabel(m) + '</option>').join(''); sel.value = val; };
  let fromM = defFrom, toM = lastM;
  fillSel(el('fromSel'), fromM); fillSel(el('toSel'), toM);
  el('fromSel').onchange = e => { fromM = e.target.value; if (fromM > toM) { toM = fromM; el('toSel').value = toM; } render(); };
  el('toSel').onchange = e => { toM = e.target.value; if (toM < fromM) { fromM = toM; el('fromSel').value = fromM; } render(); };
  setTimeout(() => { el('fromSel').value = fromM; el('toSel').value = toM; }, 0);

  el('srcToggles').innerHTML = SRC.map(s => '<span class="src on" data-k="' + s.k + '" style="--c:' + s.c + '"><i></i>' + s.name + '</span>').join('');
  el('srcToggles').querySelectorAll('.src').forEach(b => {
    b.onclick = () => { const k = b.dataset.k; on.has(k) ? (on.delete(k), b.classList.remove('on')) : (on.add(k), b.classList.add('on')); if (!on.size) { on.add(k); b.classList.add('on'); } render(); };
  });

  el('tabs').querySelectorAll('button').forEach(b => {
    b.onclick = () => {
      el('tabs').querySelectorAll('button').forEach(x => x.classList.remove('on'));
      b.classList.add('on');
      document.querySelectorAll('section.panel').forEach(p => p.classList.remove('on'));
      el('p-' + b.dataset.s).classList.add('on');
    };
  });

  /* helpers */
  const rank = (items, fmt, opts) => {
    opts = opts || {};
    if (!items.length) return '<div class="empty">ไม่มีข้อมูล</div>';
    const max = Math.max.apply(null, items.map(x => x.v)) || 1;
    const tot = items.reduce((a, x) => a + x.v, 0) || 1;
    return '<div class="rank">' + items.map((x, i) =>
      '<div class="rrow"><span class="no">' + (i + 1) + '</span>' +
        '<span class="nm" title="' + esc(x.label) + '">' + esc(x.label) + '</span>' +
        '<span class="tr"><i style="width:' + Math.max(2, x.v / max * 100).toFixed(1) + '%;background:' + (opts.color || 'linear-gradient(90deg,#38BDF8,#2563EB)') + '"></i></span>' +
        '<span class="vl">' + fmt(x.v) + '<em>' + (x.v / tot * 100).toFixed(0) + '%</em></span></div>').join('') + '</div>';
  };
  const duo = (items, opt) => {
    opt = opt || {};
    if (!items.length) return '<div class="empty">ไม่มีข้อมูล</div>';
    const max = Math.max.apply(null, items.map(x => Math.max(x.a, x.b))) || 1;
    const h1 = opt.h1 || 'จอง', h2 = opt.h2 || 'ปิดจริง', hv = opt.hv || 'รวมปิด';
    const c1 = opt.c1 || 'bk', c2 = opt.c2 || 'cl';
    const val = opt.val || (x => x.b);
    return '<div class="duo"><div class="hd"><span>#</span><span>ชื่อ</span><span>' + h1 + '</span><span>' + h2 + '</span><span>' + hv + '</span></div>' +
      items.map((x, i) =>
        '<div class="r"><span class="no">' + (i + 1) + '</span>' +
          '<span class="nm" title="' + esc(x.label) + '">' + esc(x.label) + '</span>' +
          '<span class="tr ' + c1 + '"><i style="width:' + Math.max(2, x.a / max * 100).toFixed(1) + '%"></i></span>' +
          '<span class="tr ' + c2 + '"><i style="width:' + Math.max(2, x.b / max * 100).toFixed(1) + '%"></i></span>' +
          '<span class="vl">' + big(val(x)) + '</span></div>').join('') + '</div>';
  };
  const table = (head, rows) => '<table><thead><tr>' + head.map((h, i) => '<th' + (i ? ' class="num"' : '') + '>' + h + '</th>').join('') + '</tr></thead><tbody>' + rows.join('') + '</tbody></table>';

  function render() {
    const rows = ROWS.filter(r => r.m >= fromM && r.m <= toM && on.has(r.src));
    const lb = rows.filter(r => r.src === 'LB');
    const cl = rows.filter(r => r.src !== 'LB');
    const sum = a => a.reduce((x, r) => x + r.a, 0);
    const vLB = sum(lb), vCL = sum(cl);
    const custs = new Set(rows.map(r => r.cu)).size;
    const oraMonths = new Set(rows.filter(r => r.src === 'Oracle').map(r => r.m));
    const vLBready = sum(lb.filter(r => oraMonths.has(r.m)));
    const vCLready = sum(cl.filter(r => oraMonths.has(r.m)));
    const conv = pctOf(vCLready, vLBready);
    const totalN = months.filter(m => m >= fromM && m <= toM).length;
    const readyN = [...oraMonths].filter(m => m >= fromM && m <= toM).length;
    const prevRows = ROWS.filter(r => r.m >= shift(fromM, -1) && r.m <= shift(toM, -1) && on.has(r.src));
    const pCL = sum(prevRows.filter(r => r.src !== 'LB'));
    const pLB = sum(prevRows.filter(r => r.src === 'LB'));
    const dl = (a, b) => { if (!b) return '<span class="d flat">–</span>'; const p = (a - b) / Math.abs(b) * 100; const cls = Math.abs(p) < .5 ? 'flat' : p > 0 ? 'up' : 'down'; return '<span class="d ' + cls + '">' + (p > 0 ? '▲ ' : p < 0 ? '▼ ' : '≈ ') + Math.abs(p).toFixed(0) + '%</span>'; };

    /* HERO */
    el('heroNum').textContent = big(vCL);
    el('heroSub').innerHTML = mLabel(fromM) + ' – ' + mLabel(toM) + ' · ปิดยอดแล้ว ' + readyN + '/' + totalN + ' เดือน · ' + num(cl.length) + ' รายการปิดจริง';
    el('heroStats').innerHTML = [
      { l: 'ยอดจอง (ListBooking)', v: big(vLB), s: num(lb.length) + ' ใบ SO', d: dl(vLB, pLB), c: '#3B82F6' },
      { l: 'ยอดปิดจริง', v: big(vCL), s: 'Oracle ' + big(sum(rows.filter(r => r.src === 'Oracle'))) + ' · DB1 ' + big(sum(rows.filter(r => r.src === 'DB1'))), d: dl(vCL, pCL), c: '#8B5CF6' },
      { l: 'ผลต่าง (ปิด − จอง)', v: big(vCL - vLB), s: 'ลูกค้า ' + num(custs) + ' ราย', d: '', c: vCL >= vLB ? '#10B981' : '#F43F5E' },
      { l: 'ยอดเฉลี่ยต่อใบ (ปิดจริง)', v: cl.length ? baht(vCL / cl.length) : '–', s: 'จองเฉลี่ย ' + (lb.length ? baht(vLB / lb.length) : '–'), d: '', c: '#22D3EE' }
    ].map(k => '<div class="stat"><div class="l" style="color:' + k.c + '">' + esc(k.l) + '</div><div class="v">' + k.v + '</div><div class="s">' + esc(k.s) + '</div>' + k.d + '</div>').join('');

    /* TREND (area chart) */
    const mLb = new Map(), mCl = new Map();
    lb.forEach(r => mLb.set(r.m, (mLb.get(r.m) || 0) + r.a));
    cl.forEach(r => mCl.set(r.m, (mCl.get(r.m) || 0) + r.a));
    const list = months.filter(m => m >= fromM && m <= toM).map(m => ({ m: m, lb: mLb.get(m) || 0, cl: mCl.get(m) || 0 }));
    const mx = Math.max.apply(null, list.map(x => Math.max(x.lb, x.cl))) || 1;
    el('trendN').textContent = mLabel(fromM) + ' – ' + mLabel(toM);
    const W = 100, H = 100, pad = 6;
    const pt = (v, i) => {
      const x = list.length === 1 ? 50 : pad + i / (list.length - 1) * (W - pad * 2);
      const y = H - pad - (v / mx) * (H - pad * 2);
      return [x.toFixed(2), y.toFixed(2)];
    };
    const line = arr => arr.map((v, i) => pt(v, i).join(',')).join(' ');
    const areaPath = arr => { const pts = arr.map((v, i) => pt(v, i)); return 'M' + pts[0][0] + ',' + (H - pad) + ' L' + pts.map(p => p[0] + ',' + p[1]).join(' L') + ' L' + pts[pts.length - 1][0] + ',' + (H - pad) + ' Z'; };
    const ticks = [0, .25, .5, .75, 1];
    el('cTrend').innerHTML = list.length ? (
      '<svg viewBox="0 0 100 100" preserveAspectRatio="none">' +
        ticks.map(t => '<line class="gridline" x1="0" x2="100" y1="' + (pad + t * (H - pad * 2)) + '" y2="' + (pad + t * (H - pad * 2)) + '"/>').join('') +
        '<defs><linearGradient id="glb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2563EB" stop-opacity=".35"/><stop offset="1" stop-color="#2563EB" stop-opacity="0"/></linearGradient>' +
        '<linearGradient id="gcl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8B5CF6" stop-opacity=".4"/><stop offset="1" stop-color="#8B5CF6" stop-opacity="0"/></linearGradient></defs>' +
        '<path d="' + areaPath(list.map(x => x.lb)) + '" fill="url(#glb)"/>' +
        '<path d="' + areaPath(list.map(x => x.cl)) + '" fill="url(#gcl)"/>' +
        '<polyline points="' + line(list.map(x => x.lb)) + '" fill="none" stroke="#38BDF8" stroke-width="1.6" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"/>' +
        '<polyline points="' + line(list.map(x => x.cl)) + '" fill="none" stroke="#A78BFA" stroke-width="1.6" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"/>' +
      '</svg>' +
      '<div class="axis">' + list.map(x => '<span>' + shortM(x.m) + '</span>').join('') + '</div>' +
      '<div class="lgd"><span><i style="background:#38BDF8"></i>จอง (LB)</span><span><i style="background:#A78BFA"></i>ปิดจริง (Oracle+DB1)</span></div>'
    ) : '<div class="empty">ไม่มีข้อมูล</div>';

    /* GAUGE */
    el('cGauge').innerHTML = '<div class="gauge"><div class="gwrap"><svg width="86" height="86" viewBox="0 0 86 86"><circle class="ring-bg" cx="43" cy="43" r="37" fill="none" stroke-width="9"/><circle class="ring" cx="43" cy="43" r="37" fill="none" stroke-width="9" stroke-dasharray="' + (conv / 100 * 232.5) + ' 232.5"/><div class="num"><div><b>' + conv.toFixed(0) + '%</b><span>อัตราปิด</span></div></div></svg></div>' +
      '<div class="meta">จอง <b>' + big(vLBready) + '</b><br>ปิด <b>' + big(vCLready) + '</b><br><span style="color:#64708A">' + readyN + ' เดือนที่ปิดยอดแล้ว</span></div></div>';

    /* MONTH TABLE */
    const rowsTbl = list.slice().reverse().map((x, i, arr) => {
      const ready = oraMonths.has(x.m);
      const rate = ready && x.lb ? x.cl / x.lb * 100 : null;
      const prev = arr[i + 1];
      const mom = ready && prev && prev.cl ? (x.cl - prev.cl) / prev.cl * 100 : null;
      const pill = !ready ? '<span class="pill wait">รอปิดยอด</span>' : rate >= 80 ? '<span class="pill ok">' + rate.toFixed(0) + '%</span>' : '<span class="pill warn">' + rate.toFixed(0) + '%</span>';
      return '<tr' + (ready ? '' : ' style="opacity:.6"') + '><td>' + mLabel(x.m) + '</td><td class="num">' + num(lb.filter(r => r.m === x.m).length) + '</td>' +
        '<td class="num">' + baht(x.lb) + '</td><td class="num">' + baht(x.cl) + '</td><td class="num">' + pill + '</td>' +
        '<td class="num ' + (mom == null ? '' : mom >= 0 ? 'pos' : 'neg') + '">' + (mom == null ? '–' : (mom >= 0 ? '+' : '') + mom.toFixed(0) + '%') + '</td></tr>';
    });
    rowsTbl.push('<tr class="grand"><td>รวม</td><td class="num">' + num(lb.length) + '</td><td class="num">' + baht(vLB) + '</td><td class="num">' + baht(vCL) + '</td><td class="num">' + conv.toFixed(0) + '%</td><td class="num">–</td></tr>');
    el('tMonth').innerHTML = table(['เดือน', 'SO จอง', 'มูลค่าจอง', 'ปิดจริง', 'อัตราปิด', 'ปิด MoM'], rowsTbl);

    /* CUSTOMERS */
    const cm = new Map();
    cl.forEach(r => { const k = r.cu || '(ไม่ระบุ)'; const o = cm.get(k) || { v: 0, n: 0 }; o.v += r.a; o.n++; cm.set(k, o); });
    const cTop = [...cm.entries()].sort((a, b) => b[1].v - a[1].v).slice(0, 12);
    el('cusN').textContent = 'จาก ' + num(cm.size) + ' ราย';
    el('tCus').innerHTML = table(['ลูกค้า', 'รายการ', 'ยอดปิดจริง'],
      cTop.map(e => '<tr><td>' + esc(String(e[0]).slice(0, 40)) + '</td><td class="num">' + num(e[1].n) + '</td><td class="num"><b>' + baht(e[1].v) + '</b></td></tr>'));

    /* PRODUCT */
    const fm = new Map();
    cl.forEach(r => { const k = fam(r.grp); fm.set(k, (fm.get(k) || 0) + r.a); });
    const mix = [...fm.entries()].map(e => ({ label: e[0], v: e[1] })).filter(x => x.v > 0).sort((a, b) => b.v - a.v);
    el('mixN').textContent = num(mix.length) + ' กลุ่ม · รวม ' + big(mix.reduce((a, x) => a + x.v, 0));
    el('cMix').innerHTML = rank(mix, big, { color: 'linear-gradient(90deg,#A78BFA,#7C3AED)' });

    const pd = new Map();
    rows.forEach(r => { const k = fam(r.grp); const o = pd.get(k) || { a: 0, b: 0 }; if (r.src === 'LB') o.a += r.a; else o.b += r.a; pd.set(k, o); });
    const pTop = [...pd.entries()].map(e => ({ label: e[0], a: e[1].a, b: e[1].b })).sort((a, b) => (b.a + b.b) - (a.a + a.b)).slice(0, 10);
    el('cProdDuo').innerHTML = duo(pTop);

    const latest = rows.slice(0, 16);
    el('tLatest').innerHTML = table(['วันที่', 'ลูกค้า', 'สินค้า', 'แหล่ง', 'ยอด'],
      latest.map(r => '<tr><td>' + dmy(r.d) + '</td><td>' + esc(String(r.cu).slice(0, 26)) + '</td><td>' + esc(String(r.it).slice(0, 30)) + '</td>' +
        '<td><span class="tag ' + SRC.find(s => s.k === r.src).cls + '">' + r.src + '</span></td>' +
        '<td class="num ' + (r.a < 0 ? 'neg' : 'pos') + '">' + baht(r.a) + '</td></tr>'));

    /* TEAM */
    const spm = new Map();
    cl.forEach(r => { const k = cleanSp(r.sp); const o = spm.get(k) || { a: 0, b: 0 }; if (r.src === 'Oracle') o.a += r.a; else o.b += r.a; spm.set(k, o); });
    const spTop = [...spm.entries()].map(e => ({ label: e[0], a: e[1].a, b: e[1].b })).sort((a, b) => (b.a + b.b) - (a.a + a.b)).slice(0, 12);
    el('cSales').innerHTML = duo(spTop, { h1: 'Oracle', h2: 'DB1', hv: 'ปิดรวม', c1: 'ora', c2: 'cl', val: x => x.a + x.b });

    const tm = new Map();
    lb.forEach(r => { const k = r.dv || '(ไม่ระบุ)'; tm.set(k, (tm.get(k) || 0) + r.a); });
    const tTop = [...tm.entries()].map(e => ({ label: e[0], v: e[1] })).sort((a, b) => b.v - a.v).slice(0, 12);
    el('teamN').textContent = 'รวม ' + big(vLB);
    el('cTeam').innerHTML = rank(tTop, big, { color: 'linear-gradient(90deg,#38BDF8,#2563EB)' });

    /* AREA */
    const am = new Map();
    lb.forEach(r => { const k = r.pv || '(ไม่ระบุ)'; am.set(k, (am.get(k) || 0) + r.a); });
    const areaTop = [...am.entries()].map(e => ({ label: e[0], v: e[1] })).sort((a, b) => b.v - a.v).slice(0, 12);
    el('areaN').textContent = 'รวม ' + big(vLB);
    el('cArea').innerHTML = rank(areaTop, big, { color: 'linear-gradient(90deg,#34D399,#059669)' });

    /* DATA */
    const byS = SRC.map(s => { const rs = rows.filter(r => r.src === s.k); return { ...s, v: sum(rs), n: rs.length }; });
    el('cData').innerHTML = '<h3>ชุดข้อมูล</h3><div class="rank">' + byS.map((s, i) =>
      '<div class="rrow"><span class="no">' + (i + 1) + '</span><span class="nm">' + s.name + ' · ' + (META.files && META.files[i] ? esc(META.files[i]) : '') + '</span>' +
      '<span class="tr"><i style="width:' + (s.v / Math.max.apply(null, byS.map(x => x.v)) * 100).toFixed(1) + '%;background:' + s.c + '"></i></span>' +
      '<span class="vl">' + big(s.v) + '<em>' + num(s.n) + ' รายการ</em></span></div>').join('') + '</div>' +
      '<div style="font-size:11px;color:#64708A;margin-top:10px;line-height:1.7">เกณฑ์คัด: ' + esc(META.rule || '-') + '<br>รวบรวมจาก ' + num(META.rows || ROWS.length) + ' รายการหยอดเหรียญ</div>';

    el('note').innerHTML = '<b>DEMO · Nova</b> — ออกแบบใหม่แยกจากหน้า BI เดิม · ข้อมูล: ' + esc((META.files || []).join(' + ')) +
      ' · อัตราปิด/MoM คำนวณเฉพาะเดือนที่มีข้อมูลปิดยอดแล้ว (Oracle)';
  }

  render();
})();
