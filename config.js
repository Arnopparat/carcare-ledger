/**
 * การตั้งค่าหลักของเว็บไซต์บันทึกรายรับ-รายจ่าย (9/1 CarCare Ledger)
 * ปรับโครงสร้างคอลัมน์และหมวดหมู่ให้ตรงกับ Google Sheets จริง (IN_Car และ EX_Car)
 */
window.APP_CONFIG = {
  APP_NAME: '9/1 CarCare Ledger',
  APP_SUBTITLE: 'ระบบบันทึกรายรับ - รายจ่าย (IN_Car / EX_Car)',

  // วาง Google Apps Script Web App URL ที่นี่ (ลงท้ายด้วย /exec)
  // หากปล่อยว่างไว้ เว็บจะทำงานในโหมดทดสอบในเครื่อง หรือใส่ URL ผ่านปุ่ม "ตั้งค่า" บนหน้าเว็บได้ทันที
  APPS_SCRIPT_URL: 'https://script.google.com/macros/s/AKfycbw9yEoXsmBGAcw8hhjZAVY4BV9KXRzjeXOp4DA31hWWWmaOYkPj4Xcp3GYGMHuWrKg87Q/exec',

  // ลิงก์ Google Sheets จริงของคุณ
  SHEETS: {
    INCOME_URL: 'https://docs.google.com/spreadsheets/d/1Qu35chdRfDCBnRiUQnDoq4qvuiNaROEHNZEmjAqKj8s/edit?gid=0#gid=0',
    EXPENSE_URL: 'https://docs.google.com/spreadsheets/d/1Qu35chdRfDCBnRiUQnDoq4qvuiNaROEHNZEmjAqKj8s/edit?gid=2102423316#gid=2102423316',
    INCOME_NAME: 'IN_Car',
    EXPENSE_NAME: 'EX_Car',
    INCOME_GID: 0,
    EXPENSE_GID: 2102423316
  },

  // สัดส่วนแบ่งรายได้ตามสูตรจริงในแท็บ IN_Car (=C*60%, =C*30%, =C*10%)
  INCOME_SPLIT: {
    CEO: 0.60,
    MANAGER: 0.30,
    TEAM: 0.10
  },

  // ข้อมูลตรวจสอบการเข้าสู่ระบบ (ไม่เก็บรหัสผ่านจริงแบบข้อความปกติในโค้ด GitHub)
  AUTH: {
    SALT: 'carcare-ledger-v1',
    USERNAME: 'admin',
    LOCAL_HASH: '930bcfbc81ec665f53f209c2e781baae3bcf015f069ed844480ac31840164df8'
  },

  // หมวดหมู่จริงจากแท็บ IN_Car และ EX_Car ใน Google Sheet ของคุณ
  CATEGORIES: {
    income: [
      'CarCare'
    ],
    expense: [
      'อุปกรณ์คาร์แคร์',
      'รายเดือน',
      'ค่าแรง',
      'ค่าขนส่ง',
      'ตกแต่ง',
      'รองรับลูกค้า',
      'กับข้าว',
      'วัสดุโครงสร้าง',
      'ปรับพื้นที่'
    ]
  }
};
