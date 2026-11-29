/* แดชบอร์ดผู้บริหาร v2 — ปิดยอดกลุ่มหยอดเหรียญ (ListBooking + Oracle + DB1) · DEMO */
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
  const pctOf = (a, b) => b ? (a / b * 100) : 0;

  const SRC = [
    { k: 'LB', name: 'ListBooking', c: '#2563EB' },
    { k: 'Oracle', name: 'Oracle', c: '#0E9384' },
    { k: 'DB1', name: 'DB1', c: '#7C3AED' }
  ];
  const months = (META.months || []).slice();
  const lastM = months.length ? months[months.length - 1] : '';
  const defFrom = months[Math.max(0, months.length - 7)] || lastM;
  const on = new Set(['LB', 'Oracle', 'DB1']);

  /* header controls — เก็บ state เอง ไม่เชื่อค่าที่เบราว์เซอร์ restore กลับมา */
  const fillSel = (sel, val) => {
    sel.innerHTML = months.map(m => '<option value="' + m + '">' + mLabel(m) + '</option>').join('');
    sel.value = val;
  };
  let fromM = defFrom, toM = lastM;
  fillSel(el('fromSel'), fromM);
  fillSel(el('toSel'), toM);
  el('fromSel').onchange = e => { fromM = e.target.value; if (fromM > toM) { toM = fromM; el('toSel').value = toM; } render(); };
  el('toSel').onchange = e => { toM = e.target.value; if (toM < fromM) { fromM = toM; el('fromSel').value = fromM; } render(); };
  /* กัน browser restore ค่าเก่าทับค่าเริ่มต้น */
  setTimeout(() => { el('fromSel').value = fromM; el('toSel').value = toM; }, 0);
  const range = () => [fromM, toM];
  el('srcToggles').innerHTML = SRC.map(s => '<span class="src on" data-k="' + s.k + '" style="--c:' + s.c + '"><i></i>' + s.name + '</span>').join('');
  el('srcToggles').querySelectorAll('.src').forEach(b => {
    b.onclick = () => {
      const k = b.dataset.k;
      on.has(k) ? (on.delete(k), b.classList.remove('on')) : (on.add(k), b.classList.add('on'));
      if (!on.size) { on.add(k); b.classList.add('on'); }
      render();
    };
  });

  /* normalize product family */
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

  const bars = (items, fmt) => {
    if (!items.length) return '<div class="empty">ไม่มีข้อมูล</div>';
    const max = Math.max.apply(null, items.map(x => x.v)) || 1;
    const tot = items.reduce((a, x) => a + x.v, 0) || 1;
    return '<div class="bars">' + items.map(x =>
      '<div class="brow" title="' + esc(x.label) + ' · ' + fmt(x.v) + '">' +
        '<span class="nm">' + esc(x.label) + '</span>' +
        '<span class="tr"><i style="width:' + Math.max(2, x.v / max * 100).toFixed(1) + '%"></i></span>' +
        '<span class="vl">' + fmt(x.v) + '<em>' + (x.v / tot * 100).toFixed(0) + '%</em></span>' +
      '</div>').join('') + '</div>';
  };

  const duoBars = (items) => {
    if (!items.length) return '<div class="empty">ไม่มีข้อมูล</div>';
    const max = Math.max.apply(null, items.map(x => Math.max(x.a, x.b))) || 1;
    return '<div class="duo">' +
      '<div class="hd"><span>ผู้ขาย</span><span>จอง</span><span>ปิดจริง</span><span>รวม</span></div>' +
      items.map(x =>
        '<div class="r" title="' + esc(x.label) + ' · จอง ' + big(x.a) + ' · ปิด ' + big(x.b) + '">' +
          '<span class="nm">' + esc(x.label) + '</span>' +
          '<span class="tr bk"><i style="width:' + Math.max(2, x.a / max * 100).toFixed(1) + '%"></i></span>' +
          '<span class="tr cl"><i style="width:' + Math.max(2, x.b / max * 100).toFixed(1) + '%"></i></span>' +
          '<span class="vl">' + big(x.b) + '</span>' +
        '</div>').join('') + '</div>';
  };

  function render() {
    const [fromM, toM] = range();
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

    /* MoM: เทียบกับเดือนก่อนหน้า (ตัว KPI ที่คำนวณจากช่วงเดียว) */
    const prevM = shift(fromM, -1);
    const prevRows = ROWS.filter(r => r.m >= prevM && r.m <= shift(toM, -1) && on.has(r.src));
    const pCL = sum(prevRows.filter(r => r.src !== 'LB'));
    const pLB = sum(prevRows.filter(r => r.src === 'LB'));
    const dCL = vCL - pCL, dLB = vLB - pLB, dCust = custs - new Set(prevRows.map(r => r.cu)).size;
    const dl = (a, b, fmt) => {
      if (!b) return '<span class="delta flat">–</span>';
      const p = (a - b) / Math.abs(b) * 100;
      const cls = Math.abs(p) < 0.5 ? 'flat' : p > 0 ? 'up' : 'down';
      return '<span class="delta ' + cls + '">' + (p > 0 ? '▲ ' : p < 0 ? '▼ ' : '≈ ') + Math.abs(p).toFixed(0) + '%</span>';
    };

    el('kpis').innerHTML = [
      { l: 'ยอดจอง (ListBooking)', v: big(vLB), s: num(lb.length) + ' ใบ · SO', c: '#2563EB', delta: dl(vLB, pLB) },
      { l: 'ปิดจริง (Oracle + DB1)', v: big(vCL), s: num(cl.length) + ' รายการ · ปิดยอดแล้ว ' + readyN + '/' + totalN + ' เดือน', c: '#7C3AED', delta: dl(vCL, pCL) },
      { l: 'อัตราปิด (เฉพาะเดือนที่ปิดแล้ว)', v: conv.toFixed(0) + '%', s: 'จอง ' + big(vLBready) + ' → ปิด ' + big(vCLready), c: conv >= 80 ? '#059669' : '#D97706', delta: '' },
      { l: 'ลูกค้า / รายการทั้งหมด', v: num(custs) + ' ราย', s: num(rows.length) + ' รายการ · ผลต่างรวม ' + big(vCL - vLB), c: '#D97706', delta: dl(custs, new Set(prevRows.map(r => r.cu)).size) },
      { l: 'ยอดเฉลี่ยต่อใบ (ปิดจริง)', v: cl.length ? big(vCL / cl.length) : '–', s: 'จองเฉลี่ย ' + (lb.length ? big(vLB / lb.length) : '–'), c: '#0E9384', delta: '' }
    ].map(k => '<div class="kpi" style="--k:' + k.c + '"><div class="l">' + esc(k.l) + '</div><div class="v">' + k.v + '</div><div class="s">' + esc(k.s) + '</div>' + k.delta + '</div>').join('');

    /* trend */
    const mLb = new Map(), mCl = new Map();
    lb.forEach(r => mLb.set(r.m, (mLb.get(r.m) || 0) + r.a));
    cl.forEach(r => mCl.set(r.m, (mCl.get(r.m) || 0) + r.a));
    const list = months.filter(m => m >= fromM && m <= toM).map(m => ({ m: m, lb: mLb.get(m) || 0, cl: mCl.get(m) || 0 }));
    const mx = Math.max.apply(null, list.map(x => Math.max(x.lb, x.cl))) || 1;
    el('cTrend').innerHTML = list.length ? (
      '<div class="gcols">' + list.map(x =>
        '<div class="gcol" title="' + mLabel(x.m) + ' · จอง ' + big(x.lb) + ' · ปิด ' + big(x.cl) + '">' +
          '<div class="pair"><div class="b lb" style="height:' + Math.max(2, Math.round(x.lb / mx * 140)) + 'px"></div>' +
          '<div class="b cl" style="height:' + Math.max(2, Math.round(x.cl / mx * 140)) + 'px"></div></div>' +
          '<div class="pct">' + (!oraMonths.has(x.m) ? '<span style="color:#B42318">รอปิด</span>' : (x.lb ? (x.cl / x.lb * 100).toFixed(0) + '%' : '–')) + '</div>' +
          '<div class="lab">' + shortM(x.m) + '</div></div>').join('') + '</div>' +
      '<div class="lgd"><span><i style="background:#2563EB"></i>จอง (ListBooking)</span><span><i style="background:#7C3AED"></i>ปิดจริง (Oracle + DB1)</span></div>'
    ) : '<div class="empty">ไม่มีข้อมูล</div>';
    el('trendN').textContent = mLabel(fromM) + ' – ' + mLabel(toM);

    /* product mix (closed) */
    const fm = new Map();
    cl.forEach(r => { const k = fam(r.grp); fm.set(k, (fm.get(k) || 0) + r.a); });
    const mix = [...fm.entries()].map(e => ({ label: e[0], v: e[1] })).filter(x => x.v > 0).sort((a, b) => b.v - a.v);
    const mixTot = mix.reduce((a, x) => a + x.v, 0) || 1;
    const PAL = ['#2563EB', '#7C3AED', '#0E9384', '#D97706', '#DC2626', '#0891B2', '#65A30D'];
    let acc = 0;
    const stops = mix.map((x, i) => { const from = acc / mixTot * 360, to = (acc + x.v) / mixTot * 360; acc += x.v; return PAL[i % PAL.length] + ' ' + from.toFixed(2) + 'deg ' + to.toFixed(2) + 'deg'; }).join(', ');
    el('cMix').innerHTML = mix.length ? (
      '<div class="donut-wrap"><div class="donut" style="background:conic-gradient(' + stops + ')"><div class="hole"><div><b>' + big(mixTot) + '</b><span>ยอดปิดจริง</span></div></div></div>' +
      '<div class="donut-lg">' + mix.map((x, i) =>
        '<div class="dlg"><i style="background:' + PAL[i % PAL.length] + '"></i><span>' + esc(x.label) + '</span><em>' + (x.v / mixTot * 100).toFixed(0) + '%</em><b>' + big(x.v) + '</b></div>').join('') + '</div></div>'
    ) : '<div class="empty">ไม่มีข้อมูล</div>';
    el('mixN').textContent = num(mix.length) + ' กลุ่ม';

    /* salespersons (booked vs closed) */
    const spm = new Map();
    rows.forEach(r => {
      const k = cleanSp(r.sp);
      const o = spm.get(k) || { a: 0, b: 0 };
      if (r.src === 'LB') o.a += r.a; else o.b += r.a;
      spm.set(k, o);
    });
    const spTop = [...spm.entries()].map(e => ({ label: e[0], a: e[1].a, b: e[1].b }))
      .sort((a, b) => (b.b + b.a) - (a.b + a.a)).slice(0, 10);
    el('cSales').innerHTML = duoBars(spTop);

    /* area (LB) */
    const am = new Map();
    lb.forEach(r => { const k = r.pv || '(ไม่ระบุ)'; am.set(k, (am.get(k) || 0) + r.a); });
    const area = [...am.entries()].map(e => ({ label: e[0], v: e[1] })).sort((a, b) => b.v - a.v).slice(0, 8);
    el('cArea').innerHTML = bars(area, big);

    /* month table */
    const rowsTbl = list.slice().reverse().map((x, i, arr) => {
      const dv = x.cl - x.lb;
      const ready = oraMonths.has(x.m);
      const rate = ready && x.lb ? (x.cl / x.lb * 100) : null;
      const prev = arr[i + 1];
      const mom = ready && prev && prev.cl ? ((x.cl - prev.cl) / prev.cl * 100) : null;
      const pill = !ready ? '<span class="pill wait">รอปิดยอด</span>'
        : rate >= 80 ? '<span class="pill ok">' + rate.toFixed(0) + '%</span>'
        : '<span class="pill warn">' + rate.toFixed(0) + '%</span>';
      return '<tr' + (ready ? '' : ' style="opacity:.7"') + '><td>' + mLabel(x.m) + '</td>' +
        '<td class="num">' + num(lb.filter(r => r.m === x.m).length) + '</td>' +
        '<td class="num">' + baht(x.lb) + '</td>' +
        '<td class="num">' + baht(x.cl) + '</td>' +
        '<td class="num">' + pill + '</td>' +
        '<td class="num ' + (mom == null ? '' : mom >= 0 ? 'pos' : 'neg') + '">' + (mom == null ? '–' : (mom >= 0 ? '+' : '') + mom.toFixed(0) + '%') + '</td></tr>';
    });
    rowsTbl.push('<tr class="grand"><td>รวม</td><td class="num">' + num(lb.length) + '</td><td class="num">' + baht(vLB) + '</td>' +
      '<td class="num">' + baht(vCL) + '</td><td class="num">' + conv.toFixed(0) + '%</td><td class="num">–</td></tr>');
    el('tMonth').innerHTML = '<table><thead><tr><th>เดือน</th><th class="num">SO จอง</th><th class="num">มูลค่าจอง</th><th class="num">ปิดจริง</th><th class="num">อัตราปิด</th><th class="num">ปิด MoM</th></tr></thead><tbody>' + rowsTbl.join('') + '</tbody></table>';

    /* payment (LB) */
    const pm = new Map();
    lb.forEach(r => { const k = /เงินสด/.test(r.pk || '') ? 'เงินสด' : (r.pk || 'ผ่อน/อื่น'); pm.set(k, (pm.get(k) || 0) + r.a); });
    const pay = [...pm.entries()].map(e => ({ label: e[0], v: e[1] })).sort((a, b) => b.v - a.v);
    const payTot = pay.reduce((a, x) => a + x.v, 0) || 1;
    let pacc = 0;
    const pstops = pay.map((x, i) => { const from = pacc / payTot * 360, to = (pacc + x.v) / payTot * 360; pacc += x.v; return (i === 0 ? '#2563EB' : '#F59E0B') + ' ' + from.toFixed(2) + 'deg ' + to.toFixed(2) + 'deg'; }).join(', ');
    el('cPay').innerHTML = pay.length ? (
      '<div class="donut-wrap"><div class="donut" style="background:conic-gradient(' + pstops + ')"><div class="hole"><div><b>' + num(pay.length) + '</b><span>รูปแบบ</span></div></div></div>' +
      '<div class="donut-lg">' + pay.map((x, i) =>
        '<div class="dlg"><i style="background:' + (i === 0 ? '#2563EB' : '#F59E0B') + '"></i><span>' + esc(x.label) + '</span><em>' + (x.v / payTot * 100).toFixed(0) + '%</em><b>' + big(x.v) + '</b></div>').join('') + '</div></div>'
    ) : '<div class="empty">ไม่มีข้อมูล</div>';
    el('payN').textContent = 'ยอดจอง ' + big(vLB);

    /* top customers (closed) */
    const cm = new Map();
    cl.forEach(r => { const k = r.cu || '(ไม่ระบุ)'; const o = cm.get(k) || { v: 0, n: 0 }; o.v += r.a; o.n++; cm.set(k, o); });
    const cTop = [...cm.entries()].sort((a, b) => b[1].v - a[1].v).slice(0, 12);
    el('cusN').textContent = 'จาก ' + num(cm.size) + ' ราย';
    el('tCus').innerHTML = '<table><thead><tr><th>ลูกค้า</th><th class="num">รายการ</th><th class="num">ยอด</th></tr></thead><tbody>' +
      cTop.map(e => '<tr><td>' + esc(String(e[0]).slice(0, 40)) + '</td><td class="num">' + num(e[1].n) + '</td><td class="num"><b>' + baht(e[1].v) + '</b></td></tr>').join('') + '</tbody></table>';

    el('note').innerHTML = 'แหล่งข้อมูล: <b>' + esc((META.files || []).join(' + ')) + '</b> · กลุ่มหยอดเหรียญ ' + num(META.rows || ROWS.length) + ' รายการ' +
      '<br>เกณฑ์: ' + esc(META.rule || '-') + ' · DEMO v2 แยกจากหน้า BI เดิม · อัตราปิด/MoM คำนวณเฉพาะเดือนที่มีข้อมูลปิดยอดแล้ว (Oracle)';
  }

  function shift(m, n) {
    if (!m) return m;
    const y = +m.slice(0, 4), mo = +m.slice(5, 7) - 1 + n;
    const d = new Date(y, mo, 1);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  }

  render();
})();
