/* PREVIEW: เทียบ 2 แบบการวาดกราฟ SO ต่อวัน + การติดตั้ง (อ่านข้อมูลจาก data-snapshot.js) */
(function () {
  const D = (window.BI_SNAPSHOT && window.BI_SNAPSHOT.data) || [];
  const el = id => document.getElementById(id);
  const TH = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  const num = v => new Intl.NumberFormat('th-TH').format(Math.round(v || 0));
  const mLabel = m => TH[+String(m).slice(4, 6) - 1] + ' ' + (+String(m).slice(0, 4) + 543);

  const keep = d => /หยอดเหรียญ|vending/i.test(String(d.group || ''));
  const months = [...new Set(D.filter(keep).map(d => d.mth))].sort();
  let cur = months[months.length - 1];

  const sel = el('mthSel');
  sel.innerHTML = months.slice().reverse().map(m => '<option value="' + m + '">' + mLabel(m) + '</option>').join('');
  sel.value = cur;
  sel.onchange = () => { cur = +sel.value; render(); };

  const dayOf = v => { const t = new Date(new Date(v).getTime() + 7 * 3600 * 1000); return t.getUTCDate(); };

  function series() {
    const rs = D.filter(d => keep(d) && d.mth === cur);
    const so = new Map(), ins = new Map();
    rs.forEach(d => {
      if (d.dateSO && d.dateSO.__d) { const k = dayOf(d.dateSO.__d); so.set(k, (so.get(k) || 0) + 1); }
      if (d.installDate && d.installDate.__d) { const k = dayOf(d.installDate.__d); ins.set(k, (ins.get(k) || 0) + 1); }
    });
    const days = [...new Set([...so.keys(), ...ins.keys()])].sort((a, b) => a - b);
    return {
      days,
      so: days.map(k => so.get(k) || 0),
      ins: days.map(k => ins.get(k) || 0),
      totalSo: rs.length,
      totalIns: days.reduce((a, k) => a + (ins.get(k) || 0), 0)
    };
  }

  const ticks = (max, n) => {
    if (!max) return [0];
    const raw = max / n;
    const pow = Math.pow(10, Math.floor(Math.log10(raw) || 0));
    const step = ([1, 2, 2.5, 5, 10].map(m => m * pow).find(s => s >= raw)) || pow * 10;
    const out = [];
    for (let v = 0; v <= max + 1e-9; v += step) out.push(Math.round(v));
    if (out[out.length - 1] < max) out.push(max);
    return out;
  };

  /* ---------- แบบ A: แกนคู่ ---------- */
  function renderA(s) {
    const maxBar = Math.max.apply(null, s.so) || 1;
    const maxLine = Math.max.apply(null, s.ins) || 1;
    const H = 170;
    const yT = ticks(maxBar, 4), yR = ticks(maxLine, 4);
    const grid = yT.map(v => '<i style="top:' + (100 - v / maxBar * 100) + '%"></i>').join('');
    const bars = s.days.map((d, i) =>
      '<div class="col" title="วันที่ ' + d + ' · SO ' + s.so[i] + ' · ติดตั้ง ' + s.ins[i] + '">' +
        '<i class="bar" style="height:' + Math.max(2, s.so[i] / maxBar * 100) + '%"></i>' +
        '<b class="v" style="bottom:' + Math.max(2, s.so[i] / maxBar * 100) + '%">' + (s.so[i] || '') + '</b>' +
      '</div>').join('');
    const n = s.days.length;
    const pts = s.ins.map((v, i) => ((i + 0.5) / n * 100).toFixed(2) + ',' + (100 - v / maxLine * 100).toFixed(2)).join(' ');
    const dots = s.ins.map((v, i) => {
      if (!v) return '';
      const lx = ((i + 0.5) / n * 100).toFixed(2), ly = (100 - v / maxLine * 100).toFixed(2);
      return '<i class="pt" style="left:' + lx + '%;top:' + ly + '%"></i><b class="ptv" style="left:' + lx + '%;top:' + ly + '%">' + v + '</b>';
    }).join('');
    el('chartA').innerHTML =
      '<div class="yaxis">' + yT.map(v => '<span style="bottom:' + (v / maxBar * 100) + '%">' + v + '</span>').join('') + '</div>' +
      '<div class="plot"><div class="gridlines">' + grid + '</div>' +
        '<div class="cols">' + bars + '</div>' +
        '<div class="overlay"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><polyline points="' + pts +
          '" fill="none" stroke="#E5484D" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"/></svg>' + dots + '</div>' +
      '</div>' +
      '<div class="yaxis right">' + yR.map(v => '<span style="bottom:' + (v / maxLine * 100) + '%">' + v + '</span>').join('') + '</div>';
    el('xA').innerHTML = s.days.map(d => '<span>' + d + '</span>').join('');
    el('noteA').innerHTML = 'รวม SO <b>' + num(s.totalSo) + ' ใบ</b> · การติดตั้ง <b>' + num(s.totalIns) + ' งาน</b>' +
      ' · สเกลซ้ายสุด ' + maxBar + ' / ขวาสุด ' + maxLine + ' → ค่า 10 ของเส้นไม่ได้สูงเท่าค่า 10 ของแท่ง';
  }

  /* ---------- แบบ B: 2 ชั้น ---------- */
  function renderB(s) {
    const mk = (arr, colorCls) => {
      const mx = Math.max.apply(null, arr) || 1;
      const yT = ticks(mx, 3);
      return {
        mx,
        html: '<div class="yaxis">' + yT.map(v => '<span style="bottom:' + (v / mx * 100) + '%">' + v + '</span>').join('') + '</div>' +
          '<div class="plot"><div class="gridlines">' + yT.map(v => '<i style="top:' + (100 - v / mx * 100) + '%"></i>').join('') + '</div>' +
          '<div class="cols">' + arr.map((v, i) =>
            '<div class="col" title="วันที่ ' + s.days[i] + ' · ' + v + '"><i class="bar" style="height:' + Math.max(2, v / mx * 100) + '%"></i>' +
            '<b class="v" style="bottom:' + Math.max(2, v / mx * 100) + '%">' + (v || '') + '</b></div>').join('') +
          '</div></div>'
      };
    };
    const a = mk(s.so), b = mk(s.ins);
    el('chartB1').innerHTML = a.html;
    el('chartB2').innerHTML = b.html;
    el('xB').innerHTML = s.days.map(d => '<span>' + d + '</span>').join('');
    el('noteB').innerHTML = 'แต่ละชั้นมีสเกลของตัวเอง (บนสุด ' + a.mx + ' ใบ / ล่างสุด ' + b.mx + ' งาน)' +
      ' · เทียบรายวันได้ตรงคอลัมน์ ไม่ต้องเดาว่าเส้นคือค่าเท่าไรเมื่อเทียบกับแท่ง';
  }

  function render() {
    const s = series();
    renderA(s);
    renderB(s);
  }
  render();
})();
