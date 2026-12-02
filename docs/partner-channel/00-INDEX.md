# 📁 Project Index — Online Partner Distribution Channel (90-Day Pilot)

> ชุดเอกสารกำกับโครงการ + รายการไฟล์ทั้งหมดที่ต้องใช้
> โครงการ: Online Partner Distribution Channel · ระยะเวลา 90 วัน · เริ่ม 2026-12-01
> เจ้าของโครงการ (Project Owner): ____________________ · Sponsor: ____________________

---

## 1) เอกสารกำกับโครงการ (Governance Docs)

| ลำดับ | ไฟล์ | วัตถุประสงค์ |
|---|---|---|
| 00 | `00-INDEX.md` | ดัชนี + รายการไฟล์ทั้งหมด (ไฟล์นี้) |
| 01 | `01-PROJECT-CHARTER.md` | เอกสารกำกับโครงการ (ขอบเขต/เป้า/ผู้มีอำนาจ) |
| 02 | `02-RACI.md` | หน้าที่ความรับผิดชอบ (RACI matrix) |
| 03 | `03-KPI-TRACKING.md` | แบบติดตาม KPI รายสัปดาห์ |
| 04 | `04-RISK-REGISTER.md` | ทะเบียนความเสี่ยง & แผนรับมือ |
| 05 | `05-MEETING-REPORTING.md` | วาระประชุม + รอบการรายงาน |
| 06 | `06-GO-NOGO.md` | เกณฑ์ตัดสิน Go / No-Go (จบ D90) |
| 07 | `07-PRODUCT-COMMITTEE-COMMISSION-REQUEST.md` | ข้อเสนอขออนุมัติค่าคอมมิชชัน Online Dealer / Partner |

**เอกสารอ้างอิง (สร้างไว้แล้ว):**
- 📄 Business Plan → `../ONLINE-PARTNER-CHANNEL-BUSINESS-PLAN.md`
- 🖼 Wireframe Partner Portal → `../../partner-crm/wireframe-partner.html`
- 📊 Presentation → `../../SAFE1210-Online-Partner-Present.pptx`

---

## 2) รายการไฟล์ / Artifacts ที่ต้องใช้ทั้งหมด (File Manifest)

> สถานะ: ✅ มีแล้ว · 🚧 กำลังทำ · ⬜ ต้องสร้าง

### 2.1 ไฟล์เอกสาร (Documents)

| # | ไฟล์ | รายละเอียด | เจ้าของ | สถานะ |
|---|---|---|---|---|
| D1 | Business Plan | แผนธุรกิจ 90 วัน ฉบับเต็ม | PM | ✅ |
| D2 | Project Charter | เอกสารกำกับโครงการ | PM/Sponsor | ✅ |
| D3 | RACI | ตารางหน้าที่ความรับผิดชอบ | PM | ✅ |
| D4 | KPI Tracking | แบบติดตามรายสัปดาห์ W1–W13 | PM | ✅ |
| D5 | Risk Register | ทะเบียนความเสี่ยง | PM | ✅ |
| D6 | Meeting & Reporting | วาระประชุม/รอบรายงาน | PM | ✅ |
| D7 | Go/No-Go Criteria | เกณฑ์ตัดสินจบ Pilot | PM | ✅ |
| D8 | สัญญา/เงื่อนไขคู่ค้า (Partner Agreement + NDA) | ข้อตกลง, MAP, เงื่อนไขจ่ายคอมฯ | Legal | ⬜ |
| D9 | รายงานสรุป Pilot (Close-out Report) | สรุปผล D90 + บทเรียน | PM | ⬜ |
| D10 | Product Committee Commission Request | ร่างขออนุมัติ rate, ฐานคำนวณ และเงื่อนไขจ่าย | PM/Finance | ✅ |

### 2.2 ไฟล์ระบบ / เทคนิค (System)

| # | ไฟล์ / Module | รายละเอียด | เจ้าของ | สถานะ |
|---|---|---|---|---|
| S1 | Partner Link + Ref Code engine | ระบบสร้างลิงก์/โค้ดเฉพาะคู่ค้า + เก็บ trace | Dev | ⬜ |
| S2 | Partner Onboarding (หน้า + ฟอร์ม) | หน้าสมัครคู่ค้า + อนุมัติ | Dev | 🚧 (wireframe แล้ว) |
| S3 | Commission Engine (Tier อัตโนมัติ) | คำนวณคอมฯ ตาม tier + ตารางจ่าย | Dev | ⬜ |
| S4 | Partner Dashboard | ยอดขาย/คอมฯ/ลิงก์/สื่อ เรียลไทม์ | Dev | 🚧 (wireframe แล้ว) |
| S5 | Deals pipeline + partner tag | ผูก `saleId`/channel ของคู่ค้าในระบบเดิม | Dev | ⬜ |
| S6 | Commission payout report | รายงานจ่ายคอมฯ รายรอบ (7–14 วัน) | Finance/Dev | ⬜ |
| S7 | BI Dashboard — แท็บ Partner | Active/Repeat/Commission สำหรับผู้บริหาร | Dev | ⬜ |
| S8 | Partner Economics calculator | เครื่องคิดคอมฯ ให้คู่ค้าดูเอง | Dev | ⬜ |

### 2.3 ไฟล์สื่อการตลาด (Marketing / Media Kit)

| # | ไฟล์ | รายละเอียด | เจ้าของ | สถานะ |
|---|---|---|---|---|
| M1 | Media Kit (ภาพสินค้า + โลโก้ + แบนเนอร์) | แหล่งรูปมาตรฐานให้คู่ค้าใช้ | Mkt | ⬜ |
| M2 | Landing page (คู่ค้าใช้ปิดการขาย) | หน้า landing พร้อม Ref Code | Mkt/Dev | ⬜ |
| M3 | คอนเทนต์สำเร็จรูป (โพสต์/สคริปต์) | เทมเพลตโพสต์ FB/IG/TikTok | Mkt | ⬜ |
| M4 | สื่อโฆษณา (Banner/Ad set) | สื่อสำหรับคู่ค้ารันแอด | Mkt | ⬜ |
| M5 | คู่มือคู่ค้า (Partner Handbook) | ขั้นตอนขาย + FAQ + นโยบาย | Mkt/PM | ⬜ |

### 2.4 ไฟล์ข้อมูล (Data)

| # | ไฟล์ | รายละเอียด | เจ้าของ | สถานะ |
|---|---|---|---|---|
| DT1 | รายชื่อคู่ค้า (Partner list) | ชื่อ/ช่องทาง/tier/สถานะ | PM | ⬜ |
| DT2 | ข้อมูลสินค้า + ราคา partner | รายการสินค้า ราคา partner/margin | Mkt | ⬜ |
| DT3 | Commission log | บันทึกคำนวณ + จ่ายคอมฯ | Finance | ⬜ |
| DT4 | Data snapshot (ยอดรายสัปดาห์) | สำหรับวิเคราะห์ + BI | Dev | ⬜ |

---

## 3) ลำดับความสำคัญ (ก่อนเริ่ม Sprint 1)

**บล็อกเกอร์ (ต้องมีก่อนเปิด Pilot):**
1. S1 — Partner Link + Ref Code engine (หัวใจของระบบ)
2. S2 — Partner Onboarding
3. S3 — Commission Engine
4. D8 — สัญญา/เงื่อนไขคู่ค้า (กันข้อพิพาท)
5. M2 — Landing page (ช่องทางขายของคู่ค้า)
6. DT2 — ข้อมูลสินค้า + ราคา partner

**ทำภายหลังได้ (Sprint 2–3):** S4, S6, S7, S8, M3–M5
