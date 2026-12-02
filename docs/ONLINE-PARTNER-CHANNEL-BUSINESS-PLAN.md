# 🚀 Business Plan — Online Partner Distribution Channel (90-Day Pilot)

> จัดทำ: 2026-11-30 · ขอบเขต: Pilot 90 วัน · อ้างอิงระบบที่มี: Partner CRM, Deals pipeline, Forecast, ROI Calculator, BI Dashboard

---

## 0. หลักคิดของแผนนี้

เปิด "ช่องทางจำหน่ายออนไลน์ผ่านคู่ค้า" ไม่ใช่แค่เปิดหน้าเว็บ แต่คือการสร้าง **ลูปที่คู่ค้าได้ยอดขาย → ระบบได้ข้อมูล → คู่ค้าได้ค่าคอมมิชชันเร็ว → อยากขายต่อ**

ตัวชี้ขาดความสำเร็จของ Pilot 90 วันจึงไม่ใช่ "ยอดขายรวม" อย่างเดียว แต่เป็น **อัตราการกลับมาขายซ้ำของคู่ค้า (Partner Retention / Repeat Rate)** เพราะนั่นคือสัญญาณว่าโมเดล "ยั่งยืน" ได้

---

## 1. โจทย์ / โอกาส (Opportunity)

| มุมมอง | วิเคราะห์ |
|---|---|
| **ปัญหาเดิม** | ยอดขายพึ่งพา TSR ภายใน (พนักงาน) เป็นหลัก → กำลังขายถูกจำกัดด้วยจำนวนคน + เวลาทำงาน |
| **โอกาส** | คู่ค้าออนไลน์ (เอเจนซี่, อินฟลูเอนเซอร์, เว็บรวมดีล, ชุมชน) มี **traffic ของตัวเอง** ที่เราเข้าไม่ถึง — ต้นทุนการหาลูกค้าต่ำกว่าโฆษณาตรง |
| **จุดแข็งของเรา** | มีระบบหลังบ้านครบแล้ว: Deals pipeline, Forecast, ระบบ user/saleId, Partner CRM (tier/commission), BI dashboard → ต่อยอดได้เร็ว |
| **สมมติฐานสำคัญ** | "คู่ค้าออนไลน์จะขายได้ถ้าได้รับ commission โปร่งใส + จ่ายไว + มองเห็นยอดตัวเองเรียลไทม์" |

---

## 2. โมเดลช่องทาง (Channel Model)

```mermaid
flowchart LR
    A[ลูกค้าออนไลน์<br/>Traffic จากคู่ค้า] --> B[ลิงก์/โค้ดเฉพาะคู่ค้า<br/>Partner Link + Ref Code]
    B --> C[หน้า Landing/ปิดการขาย<br/>Online Checkout]
    C --> D[ระบบกลางของเรา<br/>Deals + Partner CRM]
    D --> E[บันทึก Deal อัตโนมัติ<br/>ผูก saleId = partner]
    E --> F[คำนวณ Commission ตาม Tier]
    F --> G[จ่ายไว 7-14 วัน<br/>เห็นยอด Real-time]
    G --> B
```

**หลักการ 3 ข้อของโมเดล:**
1. **ทุกยอดต้อง trace ได้** — Ref Code / Link ผูกกับคู่ค้า → ไม่มีข้อพิพาทเรื่องยอด
2. **คอมมิชชันโปร่งใส + จ่ายไว** — นี่คือ "hook" หลักที่ทำให้คู่ค้าอยู่ต่อ
3. **คู่ค้าคือผู้ใช้ระบบเดียวกับทีมขาย** — ต่อยอดจากโครงสร้าง `saleId` เดิม ไม่ต้องสร้างระบบใหม่แยก

---

## 3. เป้าหมาย 90 วัน (Objectives & KPIs)

| KPI | D30 | D60 | D90 | หมายเหตุ |
|---|---|---|---|---|
| คู่ค้าสมัคร (Onboarded) | 10 | 25 | 40 | อนุมัติผ่านเกณฑ์แล้ว |
| Active Partners (ขายได้ ≥1 ดีล) | 3 | 10 | 18 | สำคัญกว่า "จำนวนสมัคร" |
| จำนวนดีลจากช่องทาง | 5 | 30 | 80 | ผูกกับ pipeline |
| ยอดขายสะสม (บาท) | ตั้งเป้าตาม margin | — | — | ใช้เป็นแนวโน้ม ไม่ใช่ KPI เดียว |
| **Partner Repeat Rate** | — | ≥30% | **≥50%** | KPI ชี้ขาดความยั่งยืน |
| Commission Paid-on-time | 100% | 100% | 100% | โปร่งใส = ความเชื่อใจ |

> **North Star Metric:** Active Partners + Repeat Rate (ไม่ใช่ยอดขายรวม — เพราะยอดขายมาจากคู่ค้าไม่กี่รายได้ แต่อัตราการกลับมาแสดงว่า "ระบบ" ทำงาน)

---

## 4. ข้อเสนอต่อคู่ค้า (Value Proposition + Tiering)

```mermaid
flowchart TB
    subgraph Tier
        T1[🥉 Partner<br/>สมัครใหม่<br/>Comm 10%]
        T2[🥈 Silver<br/>≥5 ดีล/เดือน<br/>Comm 13% + Bonus]
        T3[🥇 Gold<br/>≥20 ดีล/เดือน<br/>Comm 16% + สิทธิพิเศษ]
    end
    T1 -- "เลื่อนขั้นอัตโนมัติเมื่อถึงเกณฑ์" --> T2
    T2 -- "เลื่อนขั้นอัตโนมัติ" --> T3
```

**สิทธิพิเศษที่จูงใจ (Privileges):**
- Dashboard ส่วนตัว: เห็นยอดขาย/คอมมิชชัน/สถานะจ่าย เรียลไทม์ (ใช้โครงสร้าง BI ที่มีอยู่)
- สื่อการตลาดสำเร็จรูป: Landing, โฆษณา, คอนเทนต์ ให้ copy ไปใช้ได้ทันที (ลดงานคู่ค้า)
- **จ่ายไว**: ภายใน 7–14 วันหลังยืนยันการส่งมอบ/ปิดดีล

---

## 5. แผนดำเนินงาน 90 วัน (3 Sprints)

```mermaid
gantt
    title 90-Day Pilot Roadmap
    dateFormat  YYYY-MM-DD
    axisFormat  %m/%d

    section Sprint 1 (D1-30) Foundation
    ตั้งกลไก Partner Link + Ref Code      :a1, 2026-12-01, 10d
    หน้า Onboarding + เกณฑ์อนุมัติ        :a2, after a1, 8d
    Commission Engine (Tier อัตโนมัติ)    :a3, 2026-12-01, 15d
    Recruit คู่ค้า 10 รายแรก               :a4, after a2, 15d
    เปิดตัว Pilot                         :milestone, 2026-12-15, 0d

    section Sprint 2 (D31-60) Activation
    Partner Dashboard (Real-time)         :b1, 2026-12-30, 12d
    จ่าย Commission รอบแรก                :milestone, 2027-01-14, 0d
    เทรนนิ่ง + สื่อการตลาดสำเร็จรูป        :b2, after b1, 10d
    ขยายคู่ค้าเป็น 25 ราย                 :b3, 2027-01-01, 20d

    section Sprint 3 (D61-90) Scale
    วิเคราะห์ Retention + ปรับ Tier       :c1, 2027-01-30, 10d
    Automate จ่าย + รายงาน                :c2, after c1, 10d
    ตัดสิน Go/No-Go                      :milestone, 2027-02-28, 0d
```

### Sprint 1 — Foundation (ตั้งระบบให้ "ขายได้")
- Partner Link/Ref Code, Onboarding, Commission Engine, หาคู่ค้า 10 รายแรก

### Sprint 2 — Activation (ทำให้ "ขายเป็น")
- Partner Dashboard, จ่ายคอมฯ รอบแรกตรงเวลา (สร้าง trust), เทรนนิ่ง + สื่อสำเร็จรูป, ขยายเป็น 25 ราย

### Sprint 3 — Scale & Decide (ตัดสิน "ไปต่อหรือพอ")
- วิเคราะห์ Retention, ปรับ tier/commission, Automate, แล้วตัดสิน **Go / No-Go**

---

## 6. Unit Economics (สมมติฐาน — ต้องแทนที่ด้วยตัวเลขจริง)

สมมติ: Average Order Value (AOV) $A$ บาท, Gross Margin $M\%$, Commission เฉลี่ย $C\%$

$$\text{Contribution ต่อดีล} = A \times (M - C)$$

ตัวอย่าง: $A = 30{,}000$ บาท, $M = 35\%$, $C = 13\%$

$$\text{Contribution} = 30{,}000 \times (35\% - 13\%) = 30{,}000 \times 22\% = 6{,}600 \text{ บาท/ดีล}$$

**Break-even คู่ค้า 1 ราย:** ต้นทุน Onboarding + สนับสนุน ≈ 3,000 บาท → คุ้มทุนเมื่อคู่ค้าขายได้ **1 ดีล**

> ถ้า Repeat Rate ≥50% และคู่ค้าเฉลี่ยขาย ≥3 ดีล/เดือน → ช่องทางนี้ทำกำไรแน่นอน และควร **Go**

---

## 7. ความเสี่ยง & แผนรับมือ

| ความเสี่ยง | ผลกระทบ | แผนรับมือ |
|---|---|---|
| คู่ค้าขายแค่ช่วงแรกแล้วเงียบ | Repeat Rate ต่ำ | เทรนนิ่ง + สื่อสำเร็จรูป + bonus ต่อเนื่อง |
| ข้อพิพาทเรื่องยอด/commission | เสีย trust | Ref Code ชัดเจน + Dashboard โปร่งใส + ระบบอุทธรณ์ |
| คู่ค้าขายราคาต่ำกว่าท้องตลาด | สงครามราคา | กำหนด MAP (Minimum Advertised Price) ในเงื่อนไข |
| ยอดจากคู่ค้าทับซ้อนกับ TSR ภายใน | วัดผลเพี้ยน | แยก `saleId`/channel ของ partner ออกจากทีมขายอย่างชัดเจน |
| ข้อมูลลูกค้ารั่วไปให้คู่ค้า | Compliance | จำกัดสิทธิ์ดูข้อมูล + NDA + แบ่ง scope ตามโครงสร้าง `parent/saleId` เดิม |

---

## 8. เกณฑ์ตัดสิน Go / No-Go (จบ D90)

**Go (ขยายต่อ) เมื่อเข้า ≥3 ข้อ:**
- ✅ Active Partners ≥ 18 ราย
- ✅ Repeat Rate ≥ 50%
- ✅ Commission จ่ายตรงเวลา 100%
- ✅ Contribution ต่อดีล > 0 (margin เหลือ)
- ✅ มีคู่ค้า Gold ≥ 2 ราย (พิสูจน์ว่าขยายต่อได้)

**No-Go (พับ/ปรับใหม่) เมื่อ:** Active Partners < 5 หรือ Contribution ติดลบ 2 เดือนติด

---

## 9. สิ่งที่ต้องทำกับระบบของเรา (Integration)

ต่อยอดจากของที่มี ไม่สร้างใหม่แยก:

1. **Partner CRM** (`partner-crm/index.html`) — เพิ่มหมวด Ref Code + Onboarding pipeline ให้เป็น "หน้ารับสมัครคู่ค้า"
2. **Deals pipeline** — เพิ่ม channel/partner tag และผูก `saleId` ของคู่ค้า (ใช้โครงสร้าง `parent/saleId` เดิม)
3. **Forecast formula** — แยก Forecast ของ partner channel ออกจาก TSR เพื่อวัดผลแยก (ไม่ปนกัน)
4. **BI Dashboard** — เพิ่มแท็บ "Partner" ดู Active/Repeat/Commission แบบเดียวกับที่ทำหน้า Exec/Closing ไว้แล้ว
5. **ROI Calculator** — ทำเวอร์ชัน "Partner Economics" ให้คู่ค้าดูเองว่า "ขายเท่าไหร่ → ได้คอมฯ เท่าไหร่"
