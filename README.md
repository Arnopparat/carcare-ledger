# 9/1 CarCare Ledger — ระบบบันทึกรายรับ-รายจ่าย (Mobile-First + Fingerprint + AI OCR)

เว็บไซต์บันทึกรายรับ-รายจ่ายสำหรับร้าน **9/1 คาร์แคร์** รองรับการใช้งานหลักบนมือถือ (Samsung Galaxy S24 Ultra / Android / iPhone) เชื่อมต่อตรงกับ Google Sheets แท็บ **`IN_Car`** และ **`EX_Car`**

- **เว็บไซต์ใช้งานจริง**: https://arnopparat.github.io/carcare-ledger/
- **ชีตรายรับ `IN_Car` (`gid=0`)**: [เปิดชีต IN_Car](https://docs.google.com/spreadsheets/d/1Qu35chdRfDCBnRiUQnDoq4qvuiNaROEHNZEmjAqKj8s/edit?gid=0#gid=0)
- **ชีตรายจ่าย `EX_Car` (`gid=2102423316`)**: [เปิดชีต EX_Car](https://docs.google.com/spreadsheets/d/1Qu35chdRfDCBnRiUQnDoq4qvuiNaROEHNZEmjAqKj8s/edit?gid=2102423316#gid=2102423316)

---

## ฟีเจอร์หลัก

1. **เข้าสู่ระบบด้วยลายนิ้วมือแบบแอปธนาคาร (WebAuthn Platform Authenticator)**
   - รองรับเซนเซอร์สแกนลายนิ้วมือบน **Samsung Galaxy S24 Ultra** (Chrome / Samsung Internet), iPhone (Face ID / Touch ID), Windows Hello
   - ยืนยันตัวตนแบบ One-time Server Challenge + Hardware User Verification (`UV`) ผ่าน Google Apps Script
   - มีปุ่ม **ล็อก** ที่แถบด้านบน และสามารถยกเลิกอุปกรณ์ที่ลงทะเบียนไว้ได้ตลอดเวลา
2. **สแกนรูปสมุดรายรับรายสัปดาห์ด้วย AI OCR (Gemini Vision)**
   - เลือกรูปสมุดที่ผู้จัดการส่งใน LINE หรือถ่ายรูปจากกล้องได้ทันที
   - อ่านลายมือภาษาไทยทุกแถว (`ว-ด-ป`, `รายการ`, `จำนวนคัน`, `สด`, `โอน` — ตรวจสลับคอลัมน์ `สด|โอน` / `โอน|สด` อัตโนมัติ และแปลงปี พ.ศ. 69 → ค.ศ. 2026)
   - **ตรวจยอดคณิตศาสตร์อัตโนมัติ** เทียบผลรวมที่อ่านได้กับยอดรวมที่ผู้จัดการเขียนท้ายตาราง
   - แก้ไขรายการรถแต่ละคันได้ทันที แล้วรวมยอดรายวันพร้อมบันทึกทุกวันลงชีต **`IN_Car`** ในคลิกเดียว (รักษาสูตร 60/30/10 และ YEAR/MONTH ครบถ้วน)
3. **ออกแบบเพื่อมือถือ (Mobile-First + PWA)**
   - แถบเมนูด้านล่าง 5 ปุ่ม (`ภาพรวม` | `เพิ่ม` | `สแกนรูป` | `ประวัติ` | `ตั้งค่า`)
   - กด "เพิ่มไปยังหน้าจอโฮม" เปิดใช้งานเต็มจอเหมือนแอป

---

## วิธีอัปเดต Google Apps Script (สำหรับเปิดใช้ลายนิ้วมือ + OCR ฝั่งเซิร์ฟเวอร์)

1. เปิด Google Sheets → **ส่วนขยาย (Extensions)** → **Apps Script**
2. คัดลอกโค้ดทั้งหมดจากไฟล์ `google-apps-script/Code.gs` ไปวางทับของเดิม แล้วกด **Save (`Ctrl+S`)**
3. กด **Deploy (การทำให้ใช้งานได้)** → **Manage deployments (จัดการการทำให้ใช้งานได้)**
4. กดไอคอนรูปดินสอ (Edit) ที่รายการเดิม → ตรง **Version** เลือก **`New version`** → กด **Deploy** *(ได้ใช้ URL เดิมต่อทันที ไม่ต้องเปลี่ยนลิงก์)*

## วิธีตั้งค่า Gemini API Key (ฟรี) สำหรับ AI OCR

1. เข้า https://aistudio.google.com/apikey แล้วกด **Create API key** (ฟรี)
2. เปิดเว็บไซต์ https://arnopparat.github.io/carcare-ledger/ → ล็อกอิน → กดเมนู **ตั้งค่า** → วางคีย์ในช่อง **Gemini API Key** แล้วกด **บันทึก Gemini API Key**
3. คีย์จะถูกส่งไปเก็บไว้อย่างปลอดภัยใน Google Apps Script ของคุณเอง (ไม่ได้เก็บใน GitHub) และใช้สแกนรูปจากมือถือได้ทันทีครับ
