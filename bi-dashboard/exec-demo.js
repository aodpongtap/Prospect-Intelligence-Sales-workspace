/* แดชบอร์ดปิดยอด · ListBooking + Oracle + DB1 (เฉพาะกลุ่มหยอดเหรียญ) — DEMO */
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

  const SRC = [
    { k: 'LB', name: 'ListBooking', c: '#1D6FFF' },
    { k: 'Oracle', name: 'Oracle', c: '#0E9384' },
    { k: 'DB1', name: 'DB1', c: '#7C3AED' }
  ];
  const months = (META.months || []).slice();
  const on = new Set(['LB', 'Oracle', 'DB1']);

  /* ---- defaults: 6 เดือนล่าสุด ---- */
  const lastM = months[months.length - 1] || '';
  const startIdx = Math.max(0, months.length - 6);
  let fromM = months[startIdx] || lastM;
  let toM = lastM;

  const fillSel = (sel, val) => {
    sel.innerHTML = months.map(m => '<option value="' + m + '"' + (m === val ? ' selected' : '') + '>' + mLabel(m) + '</option>').join('');
    sel.value = val;
  };
  fillSel(el('fromSel'), fromM);
  fillSel(el('toSel'), toM);
  el('fromSel').onchange = e => { fromM = e.target.value; if (fromM > toM) { toM = fromM; el('toSel').value = toM; } render(); };
  el('toSel').onchange = e => { toM = e.target.value; if (toM < fromM) { fromM = toM; el('fromSel').value = fromM; } render(); };

  el('srcToggles').innerHTML = SRC.map(s =>
    '<span class="src on" data-k="' + s.k + '" style="--c:' + s.c + '"><i></i>' + s.name + '</span>').join('');
  el('srcToggles').querySelectorAll('.src').forEach(b => {
    b.onclick = () => {
      const k = b.dataset.k;
      if (on.has(k)) { on.delete(k); b.classList.remove('on'); } else { on.add(k); b.classList.add('on'); }
      if (!on.size) { on.add(k); b.classList.add('on'); }
      render();
    };
  });

  const inRange = r => r.m >= fromM && r.m <= toM && on.has(r.src);
  const pick = () => ROWS.filter(inRange);

  const bars = (items, fmt) => {
    if (!items.length) return '<div class="empty">ไม่มีข้อมูลในช่วงที่เลือก</div>';
    const max = Math.max.apply(null, items.map(x => x.v)) || 1;
    const tot = items.reduce((a, x) => a + x.v, 0) || 1;
    return '<div class="bars">' + items.map(x =>
      '<div class="brow" title="' + esc(x.label) + ' · ' + fmt(x.v) + '">' +
        '<span class="nm">' + esc(x.label) + '</span>' +
        '<span class="track"><i style="width:' + Math.max(2, x.v / max * 100).toFixed(1) + '%"></i></span>' +
        '<span class="vl">' + fmt(x.v) + '<em>' + (x.v / tot * 100).toFixed(0) + '%</em></span>' +
      '</div>').join('') + '</div>';
  };
  const table = (head, rows) => '<table><thead><tr>' +
    head.map((h, i) => '<th' + (i ? ' class="num"' : '') + '>' + h + '</th>').join('') + '</tr></thead><tbody>' +
    rows.join('') + '</tbody></table>';

  function render() {
    const rows = pick();
    const lb = rows.filter(r => r.src === 'LB');
    const cl = rows.filter(r => r.src !== 'LB');
    const sum = a => a.reduce((x, r) => x + r.a, 0);
    const vLB = sum(lb), vCL = sum(cl);
    const diff = vCL - vLB;
    const custs = new Set(rows.map(r => r.cu)).size;

    /* เดือนที่ “ปิดยอดแล้ว” = เดือนที่มีข้อมูล Oracle (แหล่งใบกำกับจริง) */
    const oraMonths = new Set(rows.filter(r => r.src === 'Oracle').map(r => r.m));
    const lbReady = lb.filter(r => oraMonths.has(r.m));
    const vLBready = sum(lbReady);
    const vCLready = sum(cl.filter(r => oraMonths.has(r.m)));
    const conv = vLBready ? (vCLready / vLBready * 100) : 0;
    const totalN = months.filter(m => m >= fromM && m <= toM).length;
    const readyN = [...oraMonths].filter(m => m >= fromM && m <= toM).length;

    el('hero').innerHTML = [
      { l: 'ยอดจอง (ListBooking)', v: big(vLB), s: num(lb.length) + ' ใบ · SO', c: '#1D6FFF',
        tag: '<span class="tag up">' + num(lb.length) + ' ใบ</span>' },
      { l: 'ปิดจริง (Oracle + DB1)', v: big(vCL), s: num(cl.length) + ' รายการ', c: '#7C3AED',
        tag: '<span class="tag up">' + readyN + '/' + totalN + ' เดือนที่มีข้อมูล</span>' },
      { l: 'อัตราปิด (เฉพาะเดือนที่ปิดยอดแล้ว)', v: conv.toFixed(0) + '%', s: 'จอง ' + big(vLBready) + ' → ปิด ' + big(vCLready), c: conv >= 80 ? '#079455' : '#DC6803',
        tag: '<span class="tag ' + (conv >= 80 ? 'up' : 'down') + '">' + readyN + ' เดือน</span>' },
      { l: 'ลูกค้า / รายการทั้งหมด', v: num(custs) + ' ราย', s: num(rows.length) + ' รายการ · ผลต่างรวม ' + big(diff), c: '#DC6803', tag: '' }
    ].map(k => '<div class="hcard" style="--k:' + k.c + '"><div class="l">' + esc(k.l) + '</div>' +
      '<div class="v">' + k.v + '</div><div class="s">' + esc(k.s) + '</div>' + k.tag + '</div>').join('');

    /* ---- trend: จอง vs ปิด ต่อเดือน ---- */
    const mLb = new Map(), mCl = new Map();
    lb.forEach(r => mLb.set(r.m, (mLb.get(r.m) || 0) + r.a));
    cl.forEach(r => mCl.set(r.m, (mCl.get(r.m) || 0) + r.a));
    const list = months.filter(m => m >= fromM && m <= toM).map(m => ({ m, lb: mLb.get(m) || 0, cl: mCl.get(m) || 0 }));
    const mx = Math.max.apply(null, list.map(x => Math.max(x.lb, x.cl))) || 1;
    el('cTrend').innerHTML = list.length ? (
      '<div class="gcols">' + list.map(x =>
        '<div class="gcol" title="' + mLabel(x.m) + ' · จอง ' + big(x.lb) + ' · ปิด ' + big(x.cl) + '">' +
          '<div class="pair">' +
            '<div class="b lb" style="height:' + Math.max(2, Math.round(x.lb / mx * 150)) + 'px"></div>' +
            '<div class="b cl" style="height:' + Math.max(2, Math.round(x.cl / mx * 150)) + 'px"></div>' +
          '</div>' +
          '<div class="pct">' + (!oraMonths.has(x.m) ? '<span style="color:#B42318">รอปิด</span>' : (x.lb ? (x.cl / x.lb * 100).toFixed(0) + '%' : '–')) + '</div>' +
          '<div class="lab">' + shortM(x.m) + '</div>' +
        '</div>').join('') + '</div>' +
      '<div class="lgd"><span><i style="background:#1D6FFF"></i>จอง (ListBooking)</span>' +
      '<span><i style="background:#7C3AED"></i>ปิดจริง (Oracle + DB1)</span></div>'
    ) : '<div class="empty">ไม่มีข้อมูล</div>';
    el('trendN').textContent = mLabel(fromM) + ' – ' + mLabel(toM);

    /* ---- กลุ่มสินค้า (ปิดจริง) ---- */
    const gm = new Map();
    cl.forEach(r => { const k = r.grp || '(ไม่ระบุ)'; gm.set(k, (gm.get(k) || 0) + r.a); });
    const gl = [...gm.entries()].map(e => ({ label: e[0], v: e[1] }))
      .filter(x => x.v > 0).sort((a, b) => b.v - a.v).slice(0, 7);
    el('cGroup').innerHTML = bars(gl, big);

    /* ---- source bar ---- */
    const byS = SRC.map(s => ({ ...s, v: sum(rows.filter(r => r.src === s.k)), n: rows.filter(r => r.src === s.k).length }));
    const totS = byS.reduce((a, s) => a + Math.abs(s.v), 0) || 1;
    el('srcBar').innerHTML = byS.map(s =>
      '<i style="width:' + (Math.abs(s.v) / totS * 100).toFixed(1) + '%;background:' + s.c + '" title="' + s.name + ' · ' + big(s.v) + '"></i>').join('');
    el('srcLgd').innerHTML = byS.map(s =>
      '<span><i style="background:' + s.c + '"></i>' + s.name + ' ' + big(s.v) + '</span>').join('');

    /* ---- ตารางตามเดือน ---- */
    const rowsTbl = list.slice().reverse().map(x => {
      const dv = x.cl - x.lb;
      const ready = oraMonths.has(x.m);
      const pc = ready && x.lb ? (x.cl / x.lb * 100).toFixed(0) + '%' : '<span style="color:#B42318">รอปิดยอด</span>';
      return '<tr' + (ready ? '' : ' style="opacity:.72"') + '><td>' + mLabel(x.m) + '</td>' +
        '<td class="num">' + num((lb.filter(r => r.m === x.m)).length) + '</td>' +
        '<td class="num">' + baht(x.lb) + '</td>' +
        '<td class="num">' + baht(x.cl) + '</td>' +
        '<td class="num ' + (dv >= 0 ? 'pos' : 'neg') + '">' + (dv >= 0 ? '+' : '') + baht(dv) + '</td>' +
        '<td class="num">' + pc + '</td></tr>';
    });
    rowsTbl.push('<tr class="grand"><td>รวม</td><td class="num">' + num(lb.length) + '</td>' +
      '<td class="num">' + baht(vLB) + '</td><td class="num">' + baht(vCL) + '</td>' +
      '<td class="num ' + (diff >= 0 ? 'pos' : 'neg') + '">' + (diff >= 0 ? '+' : '') + baht(diff) + '</td>' +
      '<td class="num">' + conv.toFixed(0) + '%<em style="font-style:normal;color:#98A2B3;font-size:10px"> เฉพาะเดือนที่ปิดแล้ว</em></td></tr>');
    el('tMonth').innerHTML = table(['เดือน', 'SO จอง', 'มูลค่าจอง', 'ปิดจริง', 'ผลต่าง', 'ปิด/จอง'], rowsTbl);

    /* ---- ลูกค้าสูงสุด (ปิดจริง) ---- */
    const cm = new Map();
    cl.forEach(r => { const k = r.cu || '(ไม่ระบุ)'; const o = cm.get(k) || { v: 0, n: 0 }; o.v += r.a; o.n++; cm.set(k, o); });
    const cTop = [...cm.entries()].sort((a, b) => b[1].v - a[1].v).slice(0, 15);
    el('cusN').textContent = 'จาก ' + num(cm.size) + ' ราย';
    el('tCus').innerHTML = table(['ลูกค้า', 'รายการ', 'ยอดปิดจริง'],
      cTop.map(e => '<tr><td>' + esc(String(e[0]).slice(0, 42)) + '</td><td class="num">' + num(e[1].n) + '</td>' +
        '<td class="num"><b>' + baht(e[1].v) + '</b></td></tr>'));

    el('note').innerHTML = 'แหล่งข้อมูล: <b>' + esc((META.files || []).join(' + ')) + '</b>' +
      ' · กลุ่มหยอดเหรียญ ' + num(META.rows || ROWS.length) + ' รายการ' +
      ' (ListBooking ' + num((META.raw || {}).LB || 0) + ' · Oracle ' + num((META.raw || {}).Oracle || 0) + ' · DB1 ' + num((META.raw || {}).DB1 || 0) + ' รายการดิบ)' +
      '<br>เกณฑ์คัด: ' + esc(META.rule || '-') + ' · ตัวอย่างข้อมูลนี้เป็น <b>DEMO</b> แยกจากหน้า BI เดิม' +
      '<br>หมายเหตุ: ListBooking = ยอดจอง/SO · Oracle = ใบกำกับ/ใบลดหนี้ที่ปิดจริง · DB1 = สัญญา/ใบสั่งซื้อ — ทั้งสามแหล่งมีเกณฑ์เวลาและชนิดเอกสารต่างกัน' +
      ' ตัวเลขจึงไม่ควรบวกทับกันตรง ๆ · อัตราปิดคำนวณเฉพาะเดือนที่มีข้อมูลปิดยอดแล้ว (' + readyN + '/' + totalN + ' เดือน)';
  }

  render();
})();
