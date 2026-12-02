# 02 · RACI Matrix — หน้าที่ความรับผิดชอบ

> R = Responsible (ผู้ทำ) · A = Accountable (ผู้รับผิดชอบผล/อนุมัติ) · C = Consulted (ที่ปรึกษา) · I = Informed (รับทราบ)

## บทบาท (Roles)

| รหัส | บทบาท | คำอธิบาย |
|---|---|---|
| SP | Sponsor | ผู้บริหาร อนุมัติงบ/Go-No-Go |
| PM | Project Owner/Manager | กำกับภาพรวม project |
| COM | Commercial / Business | โมเดล commission, tier, ราคา |
| DEV | Developer / System | ระบบ Ref Code, Dashboard, Engine |
| MKT | Marketing | Recruitment, media kit, คอนเทนต์ |
| FIN | Finance / Accounting | จ่ายคอมฯ, รายงาน |
| QA | Quality Assurance | ทดสอบระบบ + ตัวเลข |
| PT | Partner (คู่ค้า) | ใช้ระบบ ขายสินค้า |

## RACI Matrix

| กิจกรรม (Activity) | SP | PM | COM | DEV | MKT | FIN | QA | PT |
|---|---|---|---|---|---|---|---|---|
| อนุมัติเปิด Pilot / Go-No-Go | A | R | C | C | C | C | I | I |
| กำหนด Commission / Tier | A | R | R | I | C | C | I | I |
| สร้าง Partner Link + Ref Code | I | A | C | R | I | I | C | I |
| สร้างหน้า Onboarding | I | A | C | R | C | I | C | I |
| สร้าง Commission Engine | I | A | R | R | I | C | C | I |
| สร้าง Partner Dashboard | I | A | C | R | C | I | C | I |
| จ่ายคอมมิชชัน 7–14 วัน | I | A | I | R | I | R | I | I |
| Recruit คู่ค้า 40 ราย | I | A | C | I | R | I | I | I |
| ทำ Media Kit + คอนเทนต์ | I | A | C | I | R | I | I | C |
| ทดสอบระบบ + กระทบยอดตัวเลข | I | A | C | C | C | C | R | C |
| ติดตาม KPI รายสัปดาห์ | I | A/R | C | C | C | C | C | I |
| ออกสัญญา/เงื่อนไขคู่ค้า | A | R | C | I | C | C | I | C |

## หมายเหตุ
- **หนึ่งกิจกรรมมี A ได้คนเดียว** (หลัก RACI)
- `QA` เป็น C (ที่ปรึกษา) ในกิจกรรมส่วนใหญ่ แต่เป็น R ในงานทดสอบ/กระทบยอด เพื่อแยกผู้ตรวจออกจากผู้สร้างระบบ
- คู่ค้า (PT) เป็น R เฉพาะ "ขายสินค้าผ่านลิงก์" (ไม่ได้ใส่ในตาราง — เป็นงานของ partner เอง)
