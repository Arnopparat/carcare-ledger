# 9/1 CarCare Ledger — ระบบบันทึกรายรับ-รายจ่าย (GitHub Pages + Google Sheets)

เว็บไซต์บันทึกรายรับ-รายจ่ายที่ออกแบบให้ตรงกับโครงสร้าง Google Sheets จริงของร้าน **9/1 คาร์แคร์** พร้อมหน้า Login, สรุปส่วนแบ่งรายได้อัตโนมัติ (CEO 60% / Manager 30% / Team 10%), กราฟสรุปยอด, ค้นหา/กรองรายการ และส่งออกไฟล์ CSV

## โครงสร้าง Google Sheets ที่รองรับ 100%

- **รายรับ — แท็บ `IN_Car` (`gid=0`)**: [เปิดชีต IN_Car](https://docs.google.com/spreadsheets/d/1Qu35chdRfDCBnRiUQnDoq4qvuiNaROEHNZEmjAqKj8s/edit?gid=0#gid=0)
  - คอลัมน์ `A:I`: `Date` | `Category` | `Total Income` | `Income_CEO (=C*60%)` | `Income_Manager (=C*30%)` | `Income_Team (=C*10%)` | `Date_Year (=YEAR(A))` | `Date_Mounth (=MONTH(A))` | `Remark`
  - **รองรับตารางปฏิทินล่วงหน้า**: เมื่อบันทึกรายรับวันที่ที่มีแถวเตรียมไว้แล้ว (เช่น `2026-12-25`) ระบบจะลงยอดให้ตรงแถวนั้นทันทีโดยคงสูตร `60% / 30% / 10%` และ `YEAR / MONTH` ไว้ครบถ้วน และหากวันนั้นมียอดอยู่แล้วสามารถเลือก **บวกเพิ่ม** หรือ **แทนที่ยอดเดิม** ได้
- **รายจ่าย — แท็บ `EX_Car` (`gid=2102423316`)**: [เปิดชีต EX_Car](https://docs.google.com/spreadsheets/d/1Qu35chdRfDCBnRiUQnDoq4qvuiNaROEHNZEmjAqKj8s/edit?gid=2102423316#gid=2102423316)
  - คอลัมน์ `A:G`: `Date` | `Category` | `Details` | `Price` | `Remark` | `Year` | `Mounth`
  - ใช้หมวดหมู่จริงจากชีตของคุณ (`อุปกรณ์คาร์แคร์`, `รายเดือน`, `ค่าแรง`, `ค่าขนส่ง`, `ตกแต่ง`, `รองรับลูกค้า`, `กับข้าว`, `วัสดุโครงสร้าง`, `ปรับพื้นที่`) พร้อมเติมสูตร `Year` / `Mounth` อัตโนมัติทุกแถวใหม่

---

## ขั้นตอนที่ 1: ติดตั้ง Google Apps Script (ประมาณ 3 นาที)

1. เปิด Google Sheets ของคุณ → เมนู **ส่วนขยาย (Extensions)** → **Apps Script**
2. ลบโค้ดเดิมออกทั้งหมด แล้วคัดลอกโค้ดจาก [google-apps-script/Code.gs](google-apps-script/Code.gs) มาวาง → กด **Save (Ctrl+S)**
3. กด **Deploy (การทำให้ใช้งานได้)** → **New deployment (การทำให้ใช้งานได้ใหม่)**
4. เลือกประเภทเป็น **Web app (เว็บแอป)**:
   - **Execute as**: `Me` (บัญชี Google ของคุณ)
   - **Who has access**: `Anyone` (ทุกคน — โค้ดจะตรวจชื่อผู้ใช้/รหัสผ่าน และ Session Token ทุกคำสั่งก่อนเข้าถึงชีต)
5. กด **Deploy** → อนุญาตสิทธิ์ (Authorize access) → คัดลอก **Web App URL** (ลงท้าย `/exec`)
6. นำ URL ไปวางใน `APPS_SCRIPT_URL` ในไฟล์ `config.js` หรือใส่ผ่านหน้า **ตั้งค่า** บนเว็บไซต์

## ขั้นตอนที่ 2: อัปโหลดขึ้น GitHub & เปิด GitHub Pages

1. อัปโหลดไฟล์ (`index.html`, `styles.css`, `config.js`, `app.js`, `README.md`) ขึ้น GitHub Repository
2. ไปที่ **Settings → Pages → Build and deployment** → เลือก `Deploy from a branch` (`main` / `/ (root)`) → กด **Save**
3. เปิดลิงก์ `https://<username>.github.io/<repo>/` ใช้งานได้ทั้งบนมือถือและคอมพิวเตอร์

## การเปลี่ยนรหัสผ่านในอนาคต

เปิด Apps Script Editor แล้วรันฟังก์ชัน `setNewCredentials('admin', 'รหัสผ่านใหม่ของคุณ')` ค่าใหม่จะถูกแฮชและเก็บไว้ใน Script Properties ของบัญชี Google โดยตรง ไม่ได้อยู่ในโค้ด GitHub
