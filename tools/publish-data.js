/**
 * อัปเดตข้อมูลกลาง (ทุกคนเห็นพร้อมกัน) — คำสั่งเดียวจบ
 *
 *   node tools/publish-data.js "C:\path\...\20261129120718_ListBooking.xlsx" [token]
 *
 * ขั้นตอน: สร้าง snapshot → bump cache token → commit → push
 * หลัง push ~1 นาที GitHub Pages จะอัปเดต และทุกคนที่เปิด/รีเฟรชหน้าเว็บจะได้ข้อมูลใหม่
 */
const { execFileSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const ROOT = path.join(__dirname, '..');
const NODE = process.execPath;
const GIT = 'C:\\Users\\pongtap.p\\tools\\git\\cmd\\git.exe';

const file = process.argv[2];
if (!file) {
  console.error('usage: node tools/publish-data.js "<path-to-ListBooking.xlsx>" [token]');
  process.exit(1);
}
if (!fs.existsSync(file)) {
  console.error('ไม่พบไฟล์: ' + file);
  process.exit(1);
}

/* token: รับจาก arg หรือสร้างจากวันที่/เวลา (กัน cache ค้าง) */
const d = new Date();
const auto = '?v=' + String(d.getFullYear()).slice(2) + String(d.getMonth() + 1).padStart(2, '0') +
  String(d.getDate()).padStart(2, '0') + String(d.getHours()).padStart(2, '0') + String(d.getMinutes()).padStart(2, '0');
const token = process.argv[3] || auto;

const run = (cmd, args, label) => {
  process.stdout.write('▸ ' + label + ' ... ');
  const out = execFileSync(cmd, args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  console.log('ok');
  return out;
};

try {
  const snap = run(NODE, [path.join('tools', 'make-snapshot.js'), file], 'สร้าง snapshot จากไฟล์ Excel');
  console.log(snap.trim().split('\n').slice(0, 3).map(l => '   ' + l).join('\n'));

  const bump = run(NODE, [path.join('tools', 'bump-token.js'), token], 'อัปเดต cache token (' + token + ')');
  console.log('   ' + bump.trim());

  run(GIT, ['-C', ROOT, 'add', '-A'], 'git add');
  const stamp = d.toISOString().slice(0, 16).replace('T', ' ');
  const commit = run(GIT, ['-C', ROOT, 'commit', '-m', 'data: publish snapshot ' + path.basename(file) + ' (' + stamp + ')'], 'git commit');
  console.log('   ' + commit.trim().split('\n')[0]);

  run(GIT, ['-C', ROOT, 'push', 'pi', 'main'], 'git push');

  console.log('\n✅ เผยแพร่แล้ว — รอ GitHub Pages ประมาณ 1 นาที');
  console.log('   ทุกคนเปิด/รีเฟรช: https://aodpongtap.github.io/Prospect-Intelligence-Sales-workspace/bi-dashboard/');
  console.log('   (ถ้าเครื่องใครยังเห็นข้อมูลเก่า ให้กดปุ่ม “⟳ ข้อมูลล่าสุด” ที่แถบด้านบน)');
} catch (e) {
  console.error('\n❌ ล้มเหลว: ' + (e.stderr || e.message));
  process.exit(1);
}
