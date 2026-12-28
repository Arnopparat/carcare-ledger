/**
 * การตั้งค่าหลักของเว็บไซต์บันทึกรายรับ-รายจ่าย (9/1 CarCare & Palm Oil Ledger)
 * รองรับ 2 ธุรกิจ:
 *   1. 9/1 คาร์แคร์ (IN_Car / EX_Car) — รายได้จริง = ส่วนแบ่ง CEO 60% หักค่าใช้จ่าย
 *   2. สวนปาล์มน้ำมัน (IN_Palm / EX_Palm) — รายได้จริง = รายรับ 100% หักค่าใช้จ่าย รองรับหลายบิลต่อวัน
 */
window.APP_CONFIG = {
  APP_NAME: '9/1 CarCare & Palm',
  APP_SUBTITLE: 'ระบบบันทึกรายรับ - รายจ่าย • คาร์แคร์ & ปาล์มน้ำมัน',

  APPS_SCRIPT_URL: 'https://script.google.com/macros/s/AKfycbw9yEoXsmBGAcw8hhjZAVY4BV9KXRzjeXOp4DA31hWWWmaOYkPj4Xcp3GYGMHuWrKg87Q/exec',

  SHEETS: {
    INCOME_URL: 'https://docs.google.com/spreadsheets/d/1Qu35chdRfDCBnRiUQnDoq4qvuiNaROEHNZEmjAqKj8s/edit?gid=0#gid=0',
    EXPENSE_URL: 'https://docs.google.com/spreadsheets/d/1Qu35chdRfDCBnRiUQnDoq4qvuiNaROEHNZEmjAqKj8s/edit?gid=2102423316#gid=2102423316',
    PALM_INCOME_URL: 'https://docs.google.com/spreadsheets/d/1Qu35chdRfDCBnRiUQnDoq4qvuiNaROEHNZEmjAqKj8s/edit?gid=1862614097#gid=1862614097',
    PALM_EXPENSE_URL: 'https://docs.google.com/spreadsheets/d/1Qu35chdRfDCBnRiUQnDoq4qvuiNaROEHNZEmjAqKj8s/edit?gid=1800371899#gid=1800371899',
    INCOME_NAME: 'IN_Car',
    EXPENSE_NAME: 'EX_Car',
    PALM_INCOME_NAME: 'IN_Palm',
    PALM_EXPENSE_NAME: 'EX_Palm',
    INCOME_GID: 0,
    EXPENSE_GID: 2102423316,
    PALM_INCOME_GID: 1862614097,
    PALM_EXPENSE_GID: 1800371899
  },

  INCOME_SPLIT: {
    CEO: 0.60,
    MANAGER: 0.30,
    TEAM: 0.10
  },

  AUTH: {
    SALT: 'carcare-ledger-v1',
    USERNAME: 'admin',
    LOCAL_HASH: '930bcfbc81ec665f53f209c2e781baae3bcf015f069ed844480ac31840164df8'
  },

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
    ],
    palmIncome: [
      'บ่าว-ฝน ลานเท',
      'ลานเททั่วไป'
    ],
    palmExpense: [
      'ค่าจ้างตัดปาล์ม',
      'ค่าปุ๋ย / บำรุงดิน',
      'ค่ายา / กำจัดวัชพืช',
      'ค่าขนส่ง / น้ำมันรถ',
      'ค่าตัดหญ้า / ดูแลสวน',
      'ค่าอุปกรณ์การเกษตร',
      'รายจ่ายอื่นๆ'
    ]
  }
};
