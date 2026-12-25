(() => {
  'use strict';

  const STORAGE_KEYS = {
    API_URL: 'carcare_ledger_api_url',
    SESSION: 'carcare_ledger_session',
    LOCAL_DATA: 'carcare_ledger_local_transactions_v2',
    LOCKOUT: 'carcare_ledger_login_lockout'
  };

  const state = {
    apiUrl: '',
    session: null,
    transactions: [],
    mobileTab: 'overview', // 'overview' | 'entry' | 'history'
    formType: 'income',    // 'income' (IN_Car) | 'expense' (EX_Car)
    editingId: null,
    period: 'this_month',
    customStart: '',
    customEnd: '',
    filterType: 'all',
    filterCategory: 'all',
    search: '',
    pieMode: 'expense',    // 'expense' | 'split'
    pendingDelete: null,
    trendChart: null,
    categoryChart: null
  };

  const $ = (id) => document.getElementById(id);

  /* ==================== Pure JS SHA-256 Fallback (works on file:// & https://) ==================== */
  function sha256Fallback(ascii) {
    function rightRotate(value, amount) {
      return (value >>> amount) | (value << (32 - amount));
    }
    const mathPow = Math.pow;
    const maxWord = mathPow(2, 32);
    let result = '';
    const words = [];
    const utf8 = unescape(encodeURIComponent(ascii));
    const asciiBitLength = utf8.length * 8;

    const hash = [];
    const k = [];
    let primeCounter = 0;
    const isComposite = {};
    for (let candidate = 2; primeCounter < 64; candidate++) {
      if (!isComposite[candidate]) {
        for (let i = 0; i < 313; i += candidate) isComposite[i] = candidate;
        hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
        k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
      }
    }

    let padded = utf8 + '\x80';
    while ((padded.length % 64) - 56) padded += '\x00';
    for (let i = 0; i < padded.length; i++) {
      const j = padded.charCodeAt(i);
      words[i >> 2] |= j << (((3 - i) % 4) * 8);
    }
    words[words.length] = (asciiBitLength / maxWord) | 0;
    words[words.length] = asciiBitLength;

    for (let j = 0; j < words.length; ) {
      const w = words.slice(j, (j += 16));
      const oldHash = hash.slice(0);
      for (let i = 0; i < 64; i++) {
        const w15 = w[i - 15], w2 = w[i - 2];
        const a = hash[0], e = hash[4];
        const temp1 =
          hash[7] +
          (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
          ((e & hash[5]) ^ (~e & hash[6])) +
          k[i] +
          (w[i] =
            i < 16
              ? w[i]
              : (w[i - 16] +
                  (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                  w[i - 7] +
                  (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
                0);
        const temp2 =
          (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
          ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
        hash.unshift((temp1 + temp2) | 0);
        hash[4] = (hash[4] + temp1) | 0;
        hash.pop();
      }
      for (let i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
    }

    for (let i = 0; i < 8; i++) {
      for (let j = 3; j + 1; j--) {
        const b = (hash[i] >> (j * 8)) & 255;
        result += (b < 16 ? '0' : '') + b.toString(16);
      }
    }
    return result;
  }

  async function sha256Hex(str) {
    if (window.crypto && window.crypto.subtle) {
      try {
        const data = new TextEncoder().encode(str);
        const digest = await window.crypto.subtle.digest('SHA-256', data);
        return Array.from(new Uint8Array(digest))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');
      } catch (e) {
        return sha256Fallback(str);
      }
    }
    return sha256Fallback(str);
  }

  /* ==================== Utilities ==================== */
  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function round2(n) {
    return Math.round((Number(n) || 0) * 100) / 100;
  }

  function todayIso() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function formatCurrency(num) {
    const n = Number(num) || 0;
    return '฿' + n.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function formatThaiDate(isoDate) {
    if (!isoDate) return '-';
    const parts = String(isoDate).slice(0, 10).split('-');
    if (parts.length !== 3) return isoDate;
    const months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    const y = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10) - 1;
    const d = parseInt(parts[2], 10);
    if (isNaN(y) || isNaN(m) || isNaN(d) || !months[m]) return isoDate;
    return `${d} ${months[m]} ${y + 543}`;
  }

  function showToast(message, type = 'info') {
    const container = $('toastContainer');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(8px)';
      el.style.transition = 'opacity 0.2s ease, transform 0.2s ease';
      setTimeout(() => el.remove(), 220);
    }, 3200);
  }

  function setLoading(active, text = 'กำลังดำเนินการ...') {
    $('loadingText').textContent = text;
    $('loadingOverlay').classList.toggle('hidden', !active);
  }

  /* ==================== Mobile Navigation ==================== */
  function setMobileTab(tab) {
    if (tab === 'settings') {
      openSettingsModal();
      return;
    }
    state.mobileTab = tab;
    $('appView').setAttribute('data-mobile-tab', tab);

    document.querySelectorAll('#mobileBottomNav .bottom-nav-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.nav === tab);
    });

    window.scrollTo({ top: 0, behavior: 'smooth' });

    // Re-resize Chart.js cleanly when returning to Overview tab on mobile
    if (tab === 'overview') {
      setTimeout(() => {
        if (state.trendChart) state.trendChart.resize();
        if (state.categoryChart) state.categoryChart.resize();
      }, 60);
    }
  }

  /* ==================== API & Storage ==================== */
  function getEffectiveApiUrl() {
    const saved = (localStorage.getItem(STORAGE_KEYS.API_URL) || '').trim();
    if (saved) return saved;
    return (window.APP_CONFIG && window.APP_CONFIG.APPS_SCRIPT_URL || '').trim();
  }

  function isSheetsMode() {
    return Boolean(state.apiUrl);
  }

  async function apiCall(payload) {
    if (!state.apiUrl) throw new Error('ยังไม่ได้ตั้งค่า Google Apps Script URL');
    const res = await fetch(state.apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
      redirect: 'follow'
    });
    if (!res.ok) throw new Error(`การเชื่อมต่อล้มเหลว (HTTP ${res.status})`);
    const text = await res.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch (e) {
      throw new Error('ผลลัพธ์จาก Apps Script ไม่ถูกต้อง กรุณาตรวจสอบว่า Deploy เป็น Web App และตั้งค่า Who has access = Anyone');
    }
    if (!json.ok) {
      const err = new Error(json.error || 'เกิดข้อผิดพลาดจากเซิร์ฟเวอร์');
      err.code = json.code || 'API_ERROR';
      throw err;
    }
    return json;
  }

  function loadLocalTransactions() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.LOCAL_DATA);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function saveLocalTransactions(list) {
    localStorage.setItem(STORAGE_KEYS.LOCAL_DATA, JSON.stringify(list));
  }

  function loadSavedSession() {
    const raw = localStorage.getItem(STORAGE_KEYS.SESSION) || sessionStorage.getItem(STORAGE_KEYS.SESSION);
    if (!raw) return null;
    try {
      const s = JSON.parse(raw);
      if (!s || !s.expiresAt || Date.now() > s.expiresAt) {
        clearSavedSession();
        return null;
      }
      return s;
    } catch (e) {
      return null;
    }
  }

  function saveSession(session, remember) {
    clearSavedSession();
    (remember ? localStorage : sessionStorage).setItem(STORAGE_KEYS.SESSION, JSON.stringify(session));
  }

  function clearSavedSession() {
    localStorage.removeItem(STORAGE_KEYS.SESSION);
    sessionStorage.removeItem(STORAGE_KEYS.SESSION);
  }

  /* ==================== Login Lockout ==================== */
  function getLockoutState() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEYS.LOCKOUT) || '{"fails":0,"until":0}');
    } catch (e) {
      return { fails: 0, until: 0 };
    }
  }

  function recordLoginFailure() {
    const lock = getLockoutState();
    lock.fails = (lock.fails || 0) + 1;
    if (lock.fails >= 5) {
      lock.until = Date.now() + 30000;
      lock.fails = 0;
    }
    localStorage.setItem(STORAGE_KEYS.LOCKOUT, JSON.stringify(lock));
    return lock;
  }

  function resetLoginFailure() {
    localStorage.removeItem(STORAGE_KEYS.LOCKOUT);
  }

  /* ==================== Auth Flow ==================== */
  function updateConnectionIndicators() {
    const live = isSheetsMode();
    $('loginModeBanner').className = `mode-banner ${live ? 'mode-sheets' : 'mode-local'}`;
    $('loginModeText').textContent = live
      ? 'เชื่อมต่อ Google Sheets (IN_Car / EX_Car) พร้อมใช้งาน'
      : 'โหมดในเครื่อง (ยังไม่ได้ใส่ URL เชื่อม Google Sheets)';

    $('connectionPill').className = `status-pill ${live ? 'status-sheets' : 'status-local'}`;
    $('connectionPillText').textContent = live ? 'IN_Car / EX_Car' : 'โหมดในเครื่อง';
  }

  function showLoginError(msg) {
    const box = $('loginError');
    if (!msg) {
      box.classList.add('hidden');
      box.textContent = '';
    } else {
      box.textContent = msg;
      box.classList.remove('hidden');
    }
  }

  async function handleLoginSubmit(e) {
    e.preventDefault();
    showLoginError('');

    const lock = getLockoutState();
    if (lock.until && Date.now() < lock.until) {
      const sec = Math.ceil((lock.until - Date.now()) / 1000);
      showLoginError(`ลองเข้าสู่ระบบผิดหลายครั้ง กรุณารออีก ${sec} วินาที`);
      return;
    }

    const username = $('loginUsername').value.trim();
    const password = $('loginPassword').value;
    const remember = $('rememberMe').checked;

    if (!username || !password) {
      showLoginError('กรุณากรอกชื่อผู้ใช้และรหัสผ่าน');
      return;
    }

    const cfg = window.APP_CONFIG;
    const authHash = await sha256Hex(`${cfg.AUTH.SALT}:${username}:${password}`);

    const btn = $('loginSubmitBtn');
    btn.disabled = true;
    btn.textContent = 'กำลังตรวจสอบ...';

    try {
      if (isSheetsMode()) {
        const res = await apiCall({ action: 'login', username, authHash, remember });
        resetLoginFailure();
        state.session = { mode: 'sheets', user: res.user, token: res.token, expiresAt: res.expiresAt };
        saveSession(state.session, remember);
      } else {
        if (username !== cfg.AUTH.USERNAME || authHash !== cfg.AUTH.LOCAL_HASH) {
          recordLoginFailure();
          throw new Error('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
        }
        resetLoginFailure();
        const ttl = remember ? 7 * 24 * 60 * 60 * 1000 : 12 * 60 * 60 * 1000;
        state.session = { mode: 'local', user: username, token: 'local-session', expiresAt: Date.now() + ttl };
        saveSession(state.session, remember);
      }

      $('loginPassword').value = '';
      enterApp();
    } catch (err) {
      if (err.code === 'INVALID_CREDENTIALS') recordLoginFailure();
      showLoginError(err.message || 'ไม่สามารถเข้าสู่ระบบได้');
    } finally {
      btn.disabled = false;
      btn.textContent = 'เข้าสู่ระบบ';
    }
  }

  function logout(reason) {
    clearSavedSession();
    state.session = null;
    state.transactions = [];
    $('appView').classList.add('hidden');
    $('loginView').classList.remove('hidden');
    updateConnectionIndicators();
    showLoginError(reason || '');
  }

  async function enterApp() {
    $('loginView').classList.add('hidden');
    $('appView').classList.remove('hidden');
    updateConnectionIndicators();
    setMobileTab('overview');
    await loadTransactions();
  }

  /* ==================== Data Operations ==================== */
  async function loadTransactions() {
    if (isSheetsMode()) {
      if (!state.session || state.session.mode !== 'sheets' || !state.session.token) {
        logout('กรุณาเข้าสู่ระบบใหม่เพื่อเชื่อมต่อ Google Sheets');
        return;
      }
      setLoading(true, 'กำลังดึงข้อมูลจาก IN_Car และ EX_Car...');
      try {
        const res = await apiCall({ action: 'list', token: state.session.token });
        state.transactions = Array.isArray(res.transactions) ? res.transactions : [];
        renderAll();
      } catch (err) {
        if (err.code === 'UNAUTHORIZED') {
          logout('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่');
          return;
        }
        showToast(err.message || 'ดึงข้อมูลไม่สำเร็จ', 'error');
      } finally {
        setLoading(false);
      }
    } else {
      state.transactions = loadLocalTransactions();
      renderAll();
    }
  }

  async function handleTxSubmit(e) {
    e.preventDefault();

    const date = $('txDate').value;
    const amount = parseFloat($('txAmount').value);
    let category = $('txCategory').value;
    if (category === '__custom__') {
      category = $('txCustomCategory').value.trim();
    }
    const details = $('txDetails').value.trim();
    const remark = $('txRemark').value.trim();
    const mergeRadio = document.querySelector('input[name="incomeMergeMode"]:checked');
    const mergeMode = mergeRadio ? mergeRadio.value : 'accumulate';

    if (!date) return showToast('กรุณาเลือกวันที่', 'error');
    if (isNaN(amount) || amount < 0 || (state.formType === 'expense' && amount <= 0)) {
      return showToast(state.formType === 'expense' ? 'กรุณาระบุราคารายจ่ายที่มากกว่า 0' : 'กรุณาระบุยอดรายรับที่ถูกต้อง', 'error');
    }
    if (!category) return showToast('กรุณาระบุหมวดหมู่', 'error');
    if (state.formType === 'expense' && !details) {
      return showToast('กรุณาระบุรายละเอียดรายจ่าย (Details)', 'error');
    }

    const isEditing = Boolean(state.editingId);
    const cleanAmt = round2(amount);
    const txPayload = {
      id: isEditing ? state.editingId : `${state.formType === 'income' ? 'IN' : 'EX'}-LOCAL-${Date.now()}`,
      type: state.formType,
      date,
      category,
      details: state.formType === 'income' ? `รายรับประจำวัน ${category}` : details,
      amount: cleanAmt,
      incomeCEO: state.formType === 'income' ? round2(cleanAmt * window.APP_CONFIG.INCOME_SPLIT.CEO) : 0,
      incomeManager: state.formType === 'income' ? round2(cleanAmt * window.APP_CONFIG.INCOME_SPLIT.MANAGER) : 0,
      incomeTeam: state.formType === 'income' ? round2(cleanAmt * window.APP_CONFIG.INCOME_SPLIT.TEAM) : 0,
      remark,
      mergeMode
    };

    if (isSheetsMode()) {
      setLoading(true, isEditing ? 'กำลังอัปเดตใน Google Sheets...' : `กำลังบันทึกลง ${state.formType === 'income' ? 'IN_Car' : 'EX_Car'}...`);
      try {
        await apiCall({
          action: isEditing ? 'update' : 'add',
          token: state.session.token,
          transaction: txPayload
        });
        showToast(
          isEditing
            ? 'แก้ไขรายการใน Google Sheets เรียบร้อยแล้ว'
            : `บันทึก${state.formType === 'income' ? 'รายรับลง IN_Car' : 'รายจ่ายลง EX_Car'} เรียบร้อยแล้ว`,
          'success'
        );
        resetTxForm();
        await loadTransactions();
        if (window.innerWidth <= 768) setMobileTab('overview');
      } catch (err) {
        if (err.code === 'UNAUTHORIZED') {
          logout('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่');
          return;
        }
        showToast(err.message || 'บันทึกข้อมูลไม่สำเร็จ', 'error');
        setLoading(false);
      }
    } else {
      if (isEditing) {
        const idx = state.transactions.findIndex((t) => t.id === state.editingId);
        if (idx >= 0) state.transactions[idx] = txPayload;
        showToast('แก้ไขรายการเรียบร้อยแล้ว', 'success');
      } else if (state.formType === 'income') {
        const existingIdx = state.transactions.findIndex((t) => t.type === 'income' && t.date === date);
        if (existingIdx >= 0) {
          const old = state.transactions[existingIdx];
          const newAmt = mergeMode === 'accumulate' ? round2((Number(old.amount) || 0) + cleanAmt) : cleanAmt;
          const newRemark = mergeMode === 'accumulate' && old.remark && remark
            ? `${old.remark} / ${remark}`
            : (remark || (mergeMode === 'accumulate' ? old.remark : ''));
          state.transactions[existingIdx] = {
            ...old,
            category,
            amount: newAmt,
            incomeCEO: round2(newAmt * 0.6),
            incomeManager: round2(newAmt * 0.3),
            incomeTeam: round2(newAmt * 0.1),
            remark: newRemark
          };
          showToast(mergeMode === 'accumulate' ? 'บวกเพิ่มยอดรายรับของวันนั้นเรียบร้อย' : 'อัปเดตยอดรายรับของวันนั้นเรียบร้อย', 'success');
        } else {
          state.transactions.unshift(txPayload);
          showToast('บันทึกรายรับเรียบร้อยแล้ว', 'success');
        }
      } else {
        state.transactions.unshift(txPayload);
        showToast('บันทึกรายจ่ายเรียบร้อยแล้ว', 'success');
      }
      saveLocalTransactions(state.transactions);
      resetTxForm();
      renderAll();
      if (window.innerWidth <= 768) setMobileTab('overview');
    }
  }

  function startEditTx(id) {
    const tx = state.transactions.find((t) => t.id === id);
    if (!tx) return;

    state.editingId = tx.id;
    $('txId').value = tx.id;
    setFormType(tx.type);

    $('txDate').value = tx.date || todayIso();
    $('txAmount').value = tx.amount;
    $('txDetails').value = tx.type === 'expense' ? (tx.details || '') : '';
    $('txRemark').value = tx.remark || '';

    selectCategoryValue(tx.category);

    $('typeIncomeBtn').disabled = tx.type !== 'income';
    $('typeExpenseBtn').disabled = tx.type !== 'expense';

    $('formHeading').textContent = tx.type === 'income' ? 'แก้ไขรายรับ (IN_Car)' : 'แก้ไขรายจ่าย (EX_Car)';
    $('cancelEditBtn').classList.remove('hidden');
    updateIncomeSplitPreview();
    checkExistingIncomeForSelectedDate();
    updateSubmitBtnLabel();

    if (window.innerWidth <= 768) {
      setMobileTab('entry');
    } else {
      $('txForm').scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  function resetTxForm() {
    state.editingId = null;
    $('txId').value = '';
    $('txForm').reset();
    $('txDate').value = todayIso();
    $('typeIncomeBtn').disabled = false;
    $('typeExpenseBtn').disabled = false;
    $('customCategoryWrap').classList.add('hidden');
    $('formHeading').textContent = 'บันทึกรายการใหม่';
    $('cancelEditBtn').classList.add('hidden');
    populateCategorySelectAndChips(state.formType);
    updateIncomeSplitPreview();
    checkExistingIncomeForSelectedDate();
    updateSubmitBtnLabel();
  }

  function openDeleteModal(id) {
    const tx = state.transactions.find((t) => t.id === id);
    if (!tx) return;
    state.pendingDelete = tx;
    const label = tx.type === 'income'
      ? `รายรับวันที่ ${formatThaiDate(tx.date)} (${tx.category})`
      : `${tx.details || tx.category} (${formatThaiDate(tx.date)})`;
    const extra = tx.type === 'income'
      ? ' (ระบบจะล้างเฉพาะยอดเงินและหมายเหตุ โดยคงแถววันที่และสูตรใน IN_Car ไว้เหมือนเดิม)'
      : '';
    $('deleteModalDesc').textContent = `ต้องการลบ "${label}" จำนวน ${formatCurrency(tx.amount)} ใช่หรือไม่?${extra}`;
    $('deleteModal').classList.remove('hidden');
  }

  async function confirmDeleteTx() {
    const tx = state.pendingDelete;
    if (!tx) return;
    $('deleteModal').classList.add('hidden');

    if (isSheetsMode()) {
      setLoading(true, 'กำลังลบรายการออกจาก Google Sheets...');
      try {
        await apiCall({ action: 'delete', token: state.session.token, id: tx.id, type: tx.type });
        showToast('ลบรายการเรียบร้อยแล้ว', 'success');
        if (state.editingId === tx.id) resetTxForm();
        state.pendingDelete = null;
        await loadTransactions();
      } catch (err) {
        if (err.code === 'UNAUTHORIZED') {
          logout('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่');
          return;
        }
        showToast(err.message || 'ลบรายการไม่สำเร็จ', 'error');
        setLoading(false);
        state.pendingDelete = null;
      }
    } else {
      state.transactions = state.transactions.filter((t) => t.id !== tx.id);
      saveLocalTransactions(state.transactions);
      if (state.editingId === tx.id) resetTxForm();
      showToast('ลบรายการเรียบร้อยแล้ว', 'success');
      state.pendingDelete = null;
      renderAll();
    }
  }

  /* ==================== Filtering & Period Logic ==================== */
  function getPeriodRange() {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    const fmt = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

    if (state.period === 'today') {
      const t = todayIso();
      return { start: t, end: t, label: 'วันนี้' };
    }
    if (state.period === 'this_month') {
      return { start: fmt(new Date(y, m, 1)), end: fmt(new Date(y, m + 1, 0)), label: 'เดือนนี้' };
    }
    if (state.period === 'last_month') {
      return { start: fmt(new Date(y, m - 1, 1)), end: fmt(new Date(y, m, 0)), label: 'เดือนที่แล้ว' };
    }
    if (state.period === 'this_year') {
      return { start: `${y}-01-01`, end: `${y}-12-31`, label: `ปี ${y + 543}` };
    }
    if (state.period === 'custom') {
      return { start: state.customStart || '', end: state.customEnd || '', label: 'ช่วงที่เลือก' };
    }
    return { start: '', end: '', label: 'ทั้งหมด' };
  }

  function getPeriodTransactions() {
    const { start, end } = getPeriodRange();
    return state.transactions.filter((tx) => {
      const d = String(tx.date || '').slice(0, 10);
      if (start && d < start) return false;
      if (end && d > end) return false;
      return true;
    });
  }

  function getFilteredTableTransactions(periodList) {
    const q = state.search.trim().toLowerCase();
    return periodList.filter((tx) => {
      if (state.filterType !== 'all' && tx.type !== state.filterType) return false;
      if (state.filterCategory !== 'all' && tx.category !== state.filterCategory) return false;
      if (q) {
        const hay = `${tx.date} ${tx.category} ${tx.details} ${tx.remark}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  /* ==================== Rendering ==================== */
  function renderAll() {
    state.transactions.sort((a, b) => {
      if (a.date !== b.date) return (a.date || '') < (b.date || '') ? 1 : -1;
      return (b.rowNumber || 0) - (a.rowNumber || 0);
    });

    const periodList = getPeriodTransactions();
    renderKpisAndSplit(periodList);
    renderFilterOptions(periodList);
    const tableList = getFilteredTableTransactions(periodList);
    renderTableAndMobileCards(tableList);
    renderCharts(periodList);
    populateCategorySelectAndChips(state.formType, $('txCategory').value);
    checkExistingIncomeForSelectedDate();
  }

  function renderKpisAndSplit(list) {
    let income = 0, expense = 0, incomeCount = 0, expenseCount = 0;
    let totalCeo = 0, totalMgr = 0, totalTeam = 0;
    const activeIncomeDays = new Set();

    for (const tx of list) {
      const amt = Number(tx.amount) || 0;
      if (tx.type === 'income') {
        income += amt;
        incomeCount++;
        if (tx.date) activeIncomeDays.add(tx.date.slice(0, 10));
        totalCeo += tx.incomeCEO != null ? Number(tx.incomeCEO) : round2(amt * 0.6);
        totalMgr += tx.incomeManager != null ? Number(tx.incomeManager) : round2(amt * 0.3);
        totalTeam += tx.incomeTeam != null ? Number(tx.incomeTeam) : round2(amt * 0.1);
      } else {
        expense += amt;
        expenseCount++;
      }
    }

    const net = income - expense;
    const margin = income > 0 ? ((net / income) * 100) : 0;
    const dayCount = Math.max(activeIncomeDays.size, 1);

    $('kpiIncome').textContent = formatCurrency(income);
    $('kpiIncomeCount').textContent = `${incomeCount.toLocaleString('th-TH')} วัน`;

    $('kpiExpense').textContent = formatCurrency(expense);
    $('kpiExpenseCount').textContent = `${expenseCount.toLocaleString('th-TH')} รายการ`;

    const netEl = $('kpiNet');
    netEl.textContent = (net < 0 ? '-' : '') + formatCurrency(Math.abs(net));
    netEl.style.color = net > 0 ? 'var(--income)' : net < 0 ? 'var(--expense)' : 'var(--text)';

    const marginBadge = $('kpiMarginBadge');
    marginBadge.textContent = `${margin >= 0 ? '+' : ''}${margin.toFixed(1)}%`;
    marginBadge.className = `kpi-badge ${net > 0 ? 'badge-income' : net < 0 ? 'badge-expense' : 'badge-neutral'}`;

    $('kpiPeriodLabel').textContent = getPeriodRange().label;
    $('kpiTotalCount').textContent = list.length.toLocaleString('th-TH');
    $('kpiDailyAvg').textContent = `เฉลี่ยรับ ${formatCurrency(income / dayCount)}/วัน`;

    $('splitCeoVal').textContent = formatCurrency(totalCeo);
    $('splitMgrVal').textContent = formatCurrency(totalMgr);
    $('splitTeamVal').textContent = formatCurrency(totalTeam);
  }

  function renderFilterOptions(periodList) {
    const catSelect = $('filterCategory');
    const prevCat = state.filterCategory;
    const cats = Array.from(new Set(periodList.map((t) => t.category).filter(Boolean))).sort();
    catSelect.innerHTML = '<option value="all">ทุกหมวดหมู่</option>' +
      cats.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
    if (cats.includes(prevCat)) {
      catSelect.value = prevCat;
    } else {
      state.filterCategory = 'all';
      catSelect.value = 'all';
    }
  }

  function renderTableAndMobileCards(list) {
    const tbody = $('txTableBody');
    const mobileList = $('txMobileList');
    const totalInc = list.filter((t) => t.type === 'income').reduce((s, t) => s + (Number(t.amount) || 0), 0);
    const totalExp = list.filter((t) => t.type === 'expense').reduce((s, t) => s + (Number(t.amount) || 0), 0);
    $('tableSummaryText').textContent =
      `แสดง ${list.length.toLocaleString('th-TH')} รายการ • รับ ${formatCurrency(totalInc)} / จ่าย ${formatCurrency(totalExp)}`;

    if (list.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" class="empty-cell">ไม่พบรายการที่ตรงกับเงื่อนไข</td></tr>';
      mobileList.innerHTML = '<div class="m-tx-empty">ยังไม่มีรายการในช่วงเวลานี้ กดปุ่ม "+ เพิ่มรายการ" ด้านล่างเพื่อเริ่มบันทึก</div>';
      return;
    }

    // Desktop Table Rows
    tbody.innerHTML = list.map((tx) => {
      const isInc = tx.type === 'income';
      const ceo = tx.incomeCEO != null ? tx.incomeCEO : round2((Number(tx.amount) || 0) * 0.6);
      const mgr = tx.incomeManager != null ? tx.incomeManager : round2((Number(tx.amount) || 0) * 0.3);
      const team = tx.incomeTeam != null ? tx.incomeTeam : round2((Number(tx.amount) || 0) * 0.1);

      const detailHtml = isInc
        ? `<div class="split-inline">
             <span class="split-chip">CEO: ${formatCurrency(ceo)}</span>
             <span class="split-chip">Mgr: ${formatCurrency(mgr)}</span>
             <span class="split-chip">Team: ${formatCurrency(team)}</span>
           </div>`
        : `<div class="tx-desc-main">${escapeHtml(tx.details || '-')}</div>`;

      return `
        <tr>
          <td style="white-space:nowrap">${escapeHtml(formatThaiDate(tx.date))}</td>
          <td><span class="pill-type ${isInc ? 'pill-income' : 'pill-expense'}">${isInc ? 'IN_Car • รายรับ' : 'EX_Car • รายจ่าย'}</span></td>
          <td style="white-space:nowrap">${escapeHtml(tx.category || '-')}</td>
          <td>${detailHtml}</td>
          <td><span class="tx-desc-note">${escapeHtml(tx.remark || '-')}</span></td>
          <td class="text-right amount-cell ${isInc ? 'amount-income' : 'amount-expense'}">${isInc ? '+' : '-'}${formatCurrency(tx.amount)}</td>
          <td class="text-center">
            <div class="row-actions">
              <button type="button" class="row-action-btn" data-edit-id="${escapeHtml(tx.id)}">แก้ไข</button>
              <button type="button" class="row-action-btn delete" data-delete-id="${escapeHtml(tx.id)}">ลบ</button>
            </div>
          </td>
        </tr>
      `;
    }).join('');

    // Mobile Native Cards
    mobileList.innerHTML = list.map((tx) => {
      const isInc = tx.type === 'income';
      const ceo = tx.incomeCEO != null ? tx.incomeCEO : round2((Number(tx.amount) || 0) * 0.6);
      const mgr = tx.incomeManager != null ? tx.incomeManager : round2((Number(tx.amount) || 0) * 0.3);
      const team = tx.incomeTeam != null ? tx.incomeTeam : round2((Number(tx.amount) || 0) * 0.1);

      const bodyHtml = isInc
        ? `<div class="split-inline">
             <span class="split-chip">CEO: ${formatCurrency(ceo)}</span>
             <span class="split-chip">Mgr: ${formatCurrency(mgr)}</span>
             <span class="split-chip">Team: ${formatCurrency(team)}</span>
           </div>`
        : `<div class="tx-desc-main">${escapeHtml(tx.details || '-')}</div>`;

      return `
        <article class="m-tx-card ${isInc ? 'is-income' : 'is-expense'}">
          <div class="m-tx-top">
            <div class="m-tx-meta">
              <span class="pill-type ${isInc ? 'pill-income' : 'pill-expense'}">${isInc ? 'รายรับ' : 'รายจ่าย'}</span>
              <span class="m-tx-cat">${escapeHtml(tx.category || '-')}</span>
              <span class="m-tx-date">${escapeHtml(formatThaiDate(tx.date))}</span>
            </div>
            <div class="m-tx-amount ${isInc ? 'amount-income' : 'amount-expense'}">
              ${isInc ? '+' : '-'}${formatCurrency(tx.amount)}
            </div>
          </div>
          <div class="m-tx-body">${bodyHtml}</div>
          ${tx.remark ? `<div class="m-tx-remark">หมายเหตุ: ${escapeHtml(tx.remark)}</div>` : ''}
          <div class="m-tx-footer">
            <button type="button" class="row-action-btn" data-edit-id="${escapeHtml(tx.id)}">แก้ไข</button>
            <button type="button" class="row-action-btn delete" data-delete-id="${escapeHtml(tx.id)}">ลบ</button>
          </div>
        </article>
      `;
    }).join('');
  }

  function renderCharts(list) {
    if (typeof window.Chart === 'undefined') return;

    const dates = list.map((t) => String(t.date || '').slice(0, 10)).filter(Boolean).sort();
    const useMonthly = state.period === 'this_year' || state.period === 'all' ||
      (dates.length > 1 && daysBetween(dates[0], dates[dates.length - 1]) > 45);

    $('trendChartHint').textContent = useMonthly ? 'สรุปรายเดือน' : 'สรุปรายวัน';

    const buckets = new Map();
    for (const tx of list) {
      const d = String(tx.date || '').slice(0, 10);
      if (!d) continue;
      const key = useMonthly ? d.slice(0, 7) : d;
      if (!buckets.has(key)) buckets.set(key, { income: 0, expense: 0 });
      const b = buckets.get(key);
      if (tx.type === 'income') b.income += Number(tx.amount) || 0;
      else b.expense += Number(tx.amount) || 0;
    }

    const sortedKeys = Array.from(buckets.keys()).sort();
    const labels = sortedKeys.map((k) => {
      if (useMonthly) {
        const [yy, mm] = k.split('-');
        const mNames = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
        return `${mNames[parseInt(mm, 10) - 1] || mm} ${(parseInt(yy, 10) + 543) % 100}`;
      }
      const [, mm, dd] = k.split('-');
      return `${parseInt(dd, 10)}/${parseInt(mm, 10)}`;
    });

    if (state.trendChart) state.trendChart.destroy();
    state.trendChart = new Chart($('trendChart'), {
      type: 'bar',
      data: {
        labels: labels.length ? labels : ['ไม่มีข้อมูล'],
        datasets: [
          { label: 'รายรับ (IN_Car)', data: labels.length ? sortedKeys.map((k) => buckets.get(k).income) : [0], backgroundColor: '#10b981', borderRadius: 6, maxBarThickness: 28 },
          { label: 'รายจ่าย (EX_Car)', data: labels.length ? sortedKeys.map((k) => buckets.get(k).expense) : [0], backgroundColor: '#f43f5e', borderRadius: 6, maxBarThickness: 28 }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'top', align: 'end' },
          tooltip: { callbacks: { label: (ctx) => `${ctx.dataset.label}: ${formatCurrency(ctx.raw)}` } }
        },
        scales: {
          y: { beginAtZero: true, ticks: { callback: (v) => '฿' + Number(v).toLocaleString('th-TH') } }
        }
      }
    });

    const emptyEl = $('categoryEmptyMsg');
    if (state.categoryChart) {
      state.categoryChart.destroy();
      state.categoryChart = null;
    }

    let pieLabels = [], pieValues = [], pieColors = [];
    if (state.pieMode === 'split') {
      $('pieChartTitle').textContent = 'สัดส่วนแบ่งรายได้ (IN_Car)';
      let ceo = 0, mgr = 0, team = 0;
      for (const tx of list) {
        if (tx.type !== 'income') continue;
        const amt = Number(tx.amount) || 0;
        ceo += tx.incomeCEO != null ? Number(tx.incomeCEO) : round2(amt * 0.6);
        mgr += tx.incomeManager != null ? Number(tx.incomeManager) : round2(amt * 0.3);
        team += tx.incomeTeam != null ? Number(tx.incomeTeam) : round2(amt * 0.1);
      }
      if (ceo + mgr + team > 0) {
        pieLabels = ['CEO (60%)', 'Manager (30%)', 'Team (10%)'];
        pieValues = [round2(ceo), round2(mgr), round2(team)];
        pieColors = ['#059669', '#2563eb', '#8b5cf6'];
      }
    } else {
      $('pieChartTitle').textContent = 'สัดส่วนรายจ่ายตามหมวดหมู่ (EX_Car)';
      const catMap = new Map();
      for (const tx of list) {
        if (tx.type !== 'expense') continue;
        const c = tx.category || 'อื่นๆ';
        catMap.set(c, (catMap.get(c) || 0) + (Number(tx.amount) || 0));
      }
      const entries = Array.from(catMap.entries()).sort((a, b) => b[1] - a[1]);
      const palette = ['#e11d48', '#f97316', '#f59e0b', '#8b5cf6', '#ec4899', '#0ea5e9', '#14b8a6', '#64748b', '#84cc16'];
      pieLabels = entries.map((e) => e[0]);
      pieValues = entries.map((e) => round2(e[1]));
      pieColors = entries.map((_, i) => palette[i % palette.length]);
    }

    if (pieValues.length === 0) {
      emptyEl.classList.remove('hidden');
      return;
    }
    emptyEl.classList.add('hidden');

    state.categoryChart = new Chart($('categoryChart'), {
      type: 'doughnut',
      data: {
        labels: pieLabels,
        datasets: [{ data: pieValues, backgroundColor: pieColors, borderWidth: 2, borderColor: '#ffffff' }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '62%',
        plugins: {
          legend: { position: 'bottom', labels: { boxWidth: 12, padding: 10 } },
          tooltip: { callbacks: { label: (ctx) => `${ctx.label}: ${formatCurrency(ctx.raw)}` } }
        }
      }
    });
  }

  function daysBetween(isoA, isoB) {
    return Math.abs((new Date(isoB) - new Date(isoA)) / (1000 * 60 * 60 * 24));
  }

  /* ==================== Form Helpers ==================== */
  function setFormType(type) {
    state.formType = type === 'expense' ? 'expense' : 'income';
    const isInc = state.formType === 'income';
    $('typeIncomeBtn').className = `type-btn ${isInc ? 'active-income' : ''}`;
    $('typeExpenseBtn').className = `type-btn ${!isInc ? 'active-expense' : ''}`;

    $('txAmountLabel').textContent = isInc ? 'ยอดรายรับรวม (Total Income)' : 'ราคา / จำนวนเงิน (Price)';
    $('txAmount').min = isInc ? '0' : '0.01';
    $('incomeSplitPreview').classList.toggle('hidden', !isInc);
    $('detailsGroup').classList.toggle('hidden', isInc);
    $('txDetails').required = !isInc;

    populateCategorySelectAndChips(state.formType);
    updateIncomeSplitPreview();
    checkExistingIncomeForSelectedDate();
    updateSubmitBtnLabel();
  }

  function populateCategorySelectAndChips(type, preferredValue) {
    const baseList = (window.APP_CONFIG && window.APP_CONFIG.CATEGORIES[type]) || [];
    const seen = new Set(baseList);
    const dynamic = state.transactions
      .filter((t) => t.type === type && t.category && !seen.has(t.category))
      .map((t) => t.category);
    const fullList = baseList.concat(Array.from(new Set(dynamic)));

    const select = $('txCategory');
    select.innerHTML = fullList.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('') +
      '<option value="__custom__">+ พิมพ์เอง</option>';

    const chosen = (preferredValue && (fullList.includes(preferredValue) || preferredValue === '__custom__'))
      ? preferredValue
      : (fullList[0] || '__custom__');
    select.value = chosen;

    const chipsBox = $('categoryChips');
    const activeCls = type === 'income' ? 'active-income' : 'active-expense';
    chipsBox.innerHTML = fullList.map((c) =>
      `<button type="button" class="cat-chip ${c === chosen ? activeCls : ''}" data-cat="${escapeHtml(c)}">${escapeHtml(c)}</button>`
    ).join('') +
      `<button type="button" class="cat-chip ${chosen === '__custom__' ? activeCls : ''}" data-cat="__custom__">+ พิมพ์หมวดเอง</button>`;

    $('customCategoryWrap').classList.toggle('hidden', chosen !== '__custom__');
  }

  function selectCategoryValue(val) {
    const select = $('txCategory');
    const hasOpt = Array.from(select.options).some((o) => o.value === val);
    const targetVal = hasOpt ? val : '__custom__';
    select.value = targetVal;

    const activeCls = state.formType === 'income' ? 'active-income' : 'active-expense';
    $('categoryChips').querySelectorAll('.cat-chip').forEach((chip) => {
      chip.classList.remove('active-income', 'active-expense');
      if (chip.dataset.cat === targetVal) chip.classList.add(activeCls);
    });

    if (targetVal === '__custom__') {
      $('customCategoryWrap').classList.remove('hidden');
      if (!hasOpt && val) $('txCustomCategory').value = val;
    } else {
      $('customCategoryWrap').classList.add('hidden');
      $('txCustomCategory').value = '';
    }
  }

  function updateIncomeSplitPreview() {
    const val = parseFloat($('txAmount').value) || 0;
    const split = window.APP_CONFIG.INCOME_SPLIT;
    $('previewCeo').textContent = formatCurrency(round2(val * split.CEO));
    $('previewMgr').textContent = formatCurrency(round2(val * split.MANAGER));
    $('previewTeam').textContent = formatCurrency(round2(val * split.TEAM));
  }

  function checkExistingIncomeForSelectedDate() {
    const box = $('existingIncomeNotice');
    if (state.formType !== 'income' || state.editingId) {
      box.classList.add('hidden');
      return;
    }
    const chosenDate = $('txDate').value;
    const existing = state.transactions.find((t) => t.type === 'income' && t.date === chosenDate);
    if (!existing) {
      box.classList.add('hidden');
      return;
    }
    $('existingIncomeText').textContent =
      `วันที่ ${formatThaiDate(chosenDate)} มียอดใน IN_Car อยู่แล้ว ${formatCurrency(existing.amount)}`;
    box.classList.remove('hidden');
  }

  function updateSubmitBtnLabel() {
    const btn = $('txSubmitBtn');
    const isInc = state.formType === 'income';
    btn.className = `btn btn-full btn-lg ${isInc ? 'btn-income' : 'btn-expense'}`;
    if (state.editingId) {
      btn.textContent = 'บันทึกการแก้ไข';
    } else if (isSheetsMode()) {
      btn.textContent = isInc ? 'บันทึกรายรับลง IN_Car' : 'บันทึกรายจ่ายลง EX_Car';
    } else {
      btn.textContent = isInc ? 'บันทึกรายรับ (IN_Car)' : 'บันทึกรายจ่าย (EX_Car)';
    }
  }

  /* ==================== Export & Demo Tools ==================== */
  function exportFilteredCsv() {
    const periodList = getPeriodTransactions();
    const list = getFilteredTableTransactions(periodList);
    if (list.length === 0) return showToast('ไม่มีรายการสำหรับส่งออก', 'error');

    const headers = ['Date', 'Sheet', 'Category', 'Details', 'Amount', 'Income_CEO (60%)', 'Income_Manager (30%)', 'Income_Team (10%)', 'Remark'];
    const csvCell = (val) => `"${String(val == null ? '' : val).replace(/"/g, '""')}"`;
    const rows = list.map((tx) => {
      const isInc = tx.type === 'income';
      return [
        tx.date,
        isInc ? 'IN_Car' : 'EX_Car',
        tx.category,
        isInc ? '' : tx.details,
        tx.amount,
        isInc ? (tx.incomeCEO ?? round2(tx.amount * 0.6)) : '',
        isInc ? (tx.incomeManager ?? round2(tx.amount * 0.3)) : '',
        isInc ? (tx.incomeTeam ?? round2(tx.amount * 0.1)) : '',
        tx.remark || ''
      ].map(csvCell).join(',');
    });

    const csvContent = '\uFEFF' + headers.map(csvCell).join(',') + '\r\n' + rows.join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `carcare-ledger-${todayIso()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('ส่งออกไฟล์ CSV เรียบร้อยแล้ว', 'success');
  }

  function seedDemoData() {
    if (isSheetsMode()) {
      showToast('คุณกำลังอยู่ในโหมด Google Sheets (ข้อมูลตัวอย่างใช้ได้เฉพาะโหมดในเครื่อง)', 'error');
      return;
    }
    const d = new Date();
    const isoOffset = (daysAgo) => {
      const t = new Date(d.getFullYear(), d.getMonth(), d.getDate() - daysAgo);
      return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
    };
    const sample = [
      { id: 'IN-DEMO-1', type: 'income', date: isoOffset(0), category: 'CarCare', details: 'รายรับประจำวัน CarCare', amount: 1100, incomeCEO: 660, incomeManager: 330, incomeTeam: 110, remark: 'ตัวอย่างรายรับวันนี้' },
      { id: 'IN-DEMO-2', type: 'income', date: isoOffset(1), category: 'CarCare', details: 'รายรับประจำวัน CarCare', amount: 720, incomeCEO: 432, incomeManager: 216, incomeTeam: 72, remark: '' },
      { id: 'EX-DEMO-1', type: 'expense', date: isoOffset(1), category: 'อุปกรณ์คาร์แคร์', details: 'น้ำยาสลายคราบ 30 ลิตร', amount: 425, remark: '' },
      { id: 'EX-DEMO-2', type: 'expense', date: isoOffset(1), category: 'อุปกรณ์คาร์แคร์', details: 'แชมพูล้างรถ 30 ลิตร', amount: 367, remark: '' },
      { id: 'EX-DEMO-3', type: 'expense', date: isoOffset(3), category: 'รายเดือน', details: 'ค่าไฟฟ้าประจำเดือน', amount: 1000, remark: '' }
    ];
    state.transactions = sample.concat(state.transactions);
    saveLocalTransactions(state.transactions);
    renderAll();
    $('settingsModal').classList.add('hidden');
    showToast('เพิ่มข้อมูลตัวอย่างรูปแบบ IN_Car / EX_Car เรียบร้อยแล้ว', 'success');
  }

  /* ==================== Settings Modal ==================== */
  function openSettingsModal() {
    $('settingsApiUrl').value = state.apiUrl;
    $('settingsTestResult').classList.add('hidden');
    $('settingsModal').classList.remove('hidden');
  }

  async function testAppsScriptUrl() {
    const url = $('settingsApiUrl').value.trim();
    const box = $('settingsTestResult');
    if (!url) {
      box.textContent = 'กรุณาวาง Google Apps Script Web App URL ก่อนทดสอบ';
      box.className = 'settings-test-result err';
      return;
    }
    box.textContent = 'กำลังทดสอบการเชื่อมต่อ...';
    box.className = 'settings-test-result';
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'ping' }),
        redirect: 'follow'
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || 'เชื่อมต่อไม่สำเร็จ');
      const incName = json.sheets && json.sheets.income ? json.sheets.income.name : 'IN_Car';
      const expName = json.sheets && json.sheets.expense ? json.sheets.expense.name : 'EX_Car';
      box.textContent = `เชื่อมต่อสำเร็จ! พบชีต "${incName}" (gid=0) และ "${expName}" (gid=2102423316)`;
      box.className = 'settings-test-result ok';
    } catch (err) {
      box.textContent = `เชื่อมต่อไม่สำเร็จ: ${err.message || err}`;
      box.className = 'settings-test-result err';
    }
  }

  function saveSettingsUrl() {
    const newUrl = $('settingsApiUrl').value.trim();
    const changed = newUrl !== state.apiUrl;
    state.apiUrl = newUrl;
    if (newUrl) localStorage.setItem(STORAGE_KEYS.API_URL, newUrl);
    else localStorage.removeItem(STORAGE_KEYS.API_URL);

    $('loginApiUrlInput').value = newUrl;
    $('settingsModal').classList.add('hidden');
    updateConnectionIndicators();
    updateSubmitBtnLabel();

    if (changed && newUrl) {
      showToast('บันทึก URL แล้ว กรุณาเข้าสู่ระบบเพื่อซิงก์กับ IN_Car / EX_Car', 'success');
      logout('อัปเดตการเชื่อมต่อ Google Sheets แล้ว กรุณาเข้าสู่ระบบเพื่อซิงก์ข้อมูล');
    } else {
      showToast(newUrl ? 'บันทึกการตั้งค่าแล้ว' : 'เปลี่ยนกลับเป็นโหมดในเครื่องแล้ว', 'success');
      loadTransactions();
    }
  }

  /* ==================== Event Bindings & Init ==================== */
  function bindEvents() {
    // Login
    $('loginForm').addEventListener('submit', handleLoginSubmit);
    $('togglePasswordBtn').addEventListener('click', () => {
      const inp = $('loginPassword');
      const show = inp.type === 'password';
      inp.type = show ? 'text' : 'password';
      $('eyeOpenIcon').classList.toggle('hidden', show);
      $('eyeOffIcon').classList.toggle('hidden', !show);
    });
    $('toggleLoginApiBtn').addEventListener('click', () => $('loginApiBox').classList.toggle('hidden'));
    $('saveLoginApiBtn').addEventListener('click', () => {
      const u = $('loginApiUrlInput').value.trim();
      state.apiUrl = u;
      if (u) localStorage.setItem(STORAGE_KEYS.API_URL, u);
      else localStorage.removeItem(STORAGE_KEYS.API_URL);
      updateConnectionIndicators();
      showToast(u ? 'บันทึก URL เชื่อมต่อ Google Sheets แล้ว' : 'เปลี่ยนเป็นโหมดในเครื่องแล้ว', 'success');
    });

    // Topbar
    $('connectionPill').addEventListener('click', openSettingsModal);
    $('openSettingsBtn').addEventListener('click', openSettingsModal);
    $('syncBtn').addEventListener('click', () => loadTransactions());
    $('logoutBtn').addEventListener('click', () => logout());

    // Mobile Bottom Navigation & Quick Action Buttons
    $('mobileBottomNav').addEventListener('click', (e) => {
      const btn = e.target.closest('.bottom-nav-btn');
      if (!btn) return;
      setMobileTab(btn.dataset.nav);
    });
    $('quickAddIncomeBtn').addEventListener('click', () => {
      if (state.editingId) resetTxForm();
      setFormType('income');
      setMobileTab('entry');
      setTimeout(() => $('txAmount').focus(), 120);
    });
    $('quickAddExpenseBtn').addEventListener('click', () => {
      if (state.editingId) resetTxForm();
      setFormType('expense');
      setMobileTab('entry');
      setTimeout(() => $('txAmount').focus(), 120);
    });

    // Period Tabs
    $('periodTabs').addEventListener('click', (e) => {
      const btn = e.target.closest('.period-btn');
      if (!btn) return;
      state.period = btn.dataset.period;
      $('periodTabs').querySelectorAll('.period-btn').forEach((b) => b.classList.toggle('active', b === btn));
      $('customDateRange').classList.toggle('hidden', state.period !== 'custom');
      renderAll();
    });
    $('customStartDate').addEventListener('change', (e) => { state.customStart = e.target.value; renderAll(); });
    $('customEndDate').addEventListener('change', (e) => { state.customEnd = e.target.value; renderAll(); });

    // Entry Form
    $('typeIncomeBtn').addEventListener('click', () => setFormType('income'));
    $('typeExpenseBtn').addEventListener('click', () => setFormType('expense'));
    $('txAmount').addEventListener('input', updateIncomeSplitPreview);
    $('txDate').addEventListener('change', checkExistingIncomeForSelectedDate);

    // Quick Amount Chips
    $('quickAmountChips').addEventListener('click', (e) => {
      const chip = e.target.closest('.amt-chip');
      if (!chip) return;
      const act = chip.dataset.add;
      if (act === 'clear') {
        $('txAmount').value = '';
      } else {
        const cur = parseFloat($('txAmount').value) || 0;
        $('txAmount').value = round2(cur + parseFloat(act));
      }
      updateIncomeSplitPreview();
    });

    // Category Chips
    $('categoryChips').addEventListener('click', (e) => {
      const chip = e.target.closest('.cat-chip');
      if (!chip) return;
      const val = chip.dataset.cat;
      selectCategoryValue(val);
      if (val === '__custom__') $('txCustomCategory').focus();
    });

    $('txForm').addEventListener('submit', handleTxSubmit);
    $('cancelEditBtn').addEventListener('click', resetTxForm);

    // Pie Toggle
    $('pieExpenseBtn').addEventListener('click', () => {
      state.pieMode = 'expense';
      $('pieExpenseBtn').classList.add('active');
      $('pieSplitBtn').classList.remove('active');
      renderCharts(getPeriodTransactions());
    });
    $('pieSplitBtn').addEventListener('click', () => {
      state.pieMode = 'split';
      $('pieSplitBtn').classList.add('active');
      $('pieExpenseBtn').classList.remove('active');
      renderCharts(getPeriodTransactions());
    });

    // History Filters & Row/Card Actions
    $('filterTypeTabs').addEventListener('click', (e) => {
      const btn = e.target.closest('.filter-tab');
      if (!btn) return;
      state.filterType = btn.dataset.filterType;
      $('filterTypeTabs').querySelectorAll('.filter-tab').forEach((b) => b.classList.toggle('active', b === btn));
      renderTableAndMobileCards(getFilteredTableTransactions(getPeriodTransactions()));
    });
    $('searchInput').addEventListener('input', (e) => {
      state.search = e.target.value;
      renderTableAndMobileCards(getFilteredTableTransactions(getPeriodTransactions()));
    });
    $('filterCategory').addEventListener('change', (e) => {
      state.filterCategory = e.target.value;
      renderTableAndMobileCards(getFilteredTableTransactions(getPeriodTransactions()));
    });

    const handleListActionClick = (e) => {
      const editBtn = e.target.closest('[data-edit-id]');
      if (editBtn) return startEditTx(editBtn.dataset.editId);
      const delBtn = e.target.closest('[data-delete-id]');
      if (delBtn) return openDeleteModal(delBtn.dataset.deleteId);
    };
    $('txTableBody').addEventListener('click', handleListActionClick);
    $('txMobileList').addEventListener('click', handleListActionClick);
    $('exportCsvBtn').addEventListener('click', exportFilteredCsv);

    // Settings Modal
    $('testApiBtn').addEventListener('click', testAppsScriptUrl);
    $('saveSettingsBtn').addEventListener('click', saveSettingsUrl);
    $('seedDemoBtn').addEventListener('click', seedDemoData);
    $('exportJsonBtn').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(state.transactions, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `carcare-ledger-backup-${todayIso()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('สำรองข้อมูล JSON เรียบร้อยแล้ว', 'success');
    });
    $('importJsonInput').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      if (isSheetsMode()) {
        showToast('การนำเข้า JSON ใช้ได้เฉพาะโหมดในเครื่อง', 'error');
        e.target.value = '';
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          if (!Array.isArray(parsed)) throw new Error('รูปแบบไฟล์ไม่ถูกต้อง');
          state.transactions = parsed;
          saveLocalTransactions(parsed);
          renderAll();
          showToast(`นำเข้าข้อมูล ${parsed.length} รายการเรียบร้อยแล้ว`, 'success');
        } catch (err) {
          showToast('ไม่สามารถอ่านไฟล์ JSON ได้', 'error');
        }
        e.target.value = '';
      };
      reader.readAsText(file);
    });
    $('clearLocalBtn').addEventListener('click', () => {
      if (!confirm('ยืนยันล้างข้อมูลทั้งหมดที่บันทึกในเครื่อง? (ไม่กระทบข้อมูลใน Google Sheets)')) return;
      localStorage.removeItem(STORAGE_KEYS.LOCAL_DATA);
      if (!isSheetsMode()) {
        state.transactions = [];
        renderAll();
      }
      showToast('ล้างข้อมูลในเครื่องเรียบร้อยแล้ว', 'success');
    });

    $('confirmDeleteBtn').addEventListener('click', confirmDeleteTx);

    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => $(btn.dataset.closeModal).classList.add('hidden'));
    });
    document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) backdrop.classList.add('hidden');
      });
    });
  }

  function init() {
    const cfg = window.APP_CONFIG;
    $('loginAppName').textContent = cfg.APP_NAME;
    $('loginAppSubtitle').textContent = cfg.APP_SUBTITLE;
    $('topbarAppName').textContent = cfg.APP_NAME;

    $('openIncomeSheetLink').href = cfg.SHEETS.INCOME_URL;
    $('openExpenseSheetLink').href = cfg.SHEETS.EXPENSE_URL;
    $('modalIncomeSheetLink').href = cfg.SHEETS.INCOME_URL;
    $('modalExpenseSheetLink').href = cfg.SHEETS.EXPENSE_URL;

    state.apiUrl = getEffectiveApiUrl();
    $('loginApiUrlInput').value = state.apiUrl;
    $('txDate').value = todayIso();

    setFormType('income');
    bindEvents();
    updateConnectionIndicators();

    const savedSession = loadSavedSession();
    const expectedMode = isSheetsMode() ? 'sheets' : 'local';
    if (savedSession && savedSession.mode === expectedMode) {
      state.session = savedSession;
      enterApp();
    } else {
      $('loginView').classList.remove('hidden');
      $('appView').classList.add('hidden');
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
