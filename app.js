(() => {
  'use strict';

  const STORAGE_KEYS = {
    API_URL: 'carcare_ledger_api_url',
    SESSION: 'carcare_ledger_session',
    LAST_ACTIVITY: 'carcare_ledger_last_activity',
    LOCAL_DATA: 'carcare_ledger_local_transactions_v2',
    LOCKOUT: 'carcare_ledger_login_lockout',
    BIOMETRIC: 'carcare_ledger_biometric_v1',
    BIO_PROMO_DISMISSED: 'carcare_ledger_bio_promo_dismissed',
    LOCAL_GEMINI_KEY: 'carcare_ledger_local_gemini_key',
    OCR_MODEL: 'carcare_ledger_ocr_model'
  };

  const IDLE_TIMEOUT_MS = 120 * 60 * 1000; // 120 นาที (2 ชั่วโมง)

  const state = {
    apiUrl: '',
    session: null,
    transactions: [],
    activeBusiness: 'carcare', // 'carcare' | 'palm' | 'all'
    formBusiness: 'carcare',   // 'carcare' | 'palm'
    ocrMode: 'carcare',        // 'carcare' | 'palm'
    mobileTab: 'overview', // 'overview' | 'entry' | 'ocr' | 'history'
    formType: 'income',    // 'income' | 'expense'
    editingId: null,
    period: 'this_month',
    customStart: '',
    customEnd: '',
    selectedAnnualYear: String(new Date().getFullYear()),
    // Dedicated Chart Time & Grouping Controls
    chartPreset: 'sync',     // 'sync' | 'month' | 'half_year' | 'year' | 'all' | 'custom'
    chartGroup: 'auto',      // 'auto' | 'day' | 'month' | 'year'
    chartMonth: `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`,
    chartHalfMode: 'last6',  // 'last6' | 'h1' | 'h2'
    chartHalfYear: String(new Date().getFullYear()),
    chartYear: String(new Date().getFullYear()),
    chartStart: '',
    chartEnd: '',
    // Month Detail Modal
    monthDetailPrefix: '',
    monthDetailLabel: '',
    monthDetailTab: 'expense',
    filterType: 'all',
    filterCategory: 'all',
    search: '',
    pieMode: 'expense',    // 'expense' | 'split'
    pendingDelete: null,
    trendChart: null,
    categoryChart: null,
    idleTimer: null,
    lastActivityWrite: 0,
    // Car Login Smoke Engine
    carMode: 'idle',
    smokeRaf: null,
    smokeParticles: [],
    // Biometric state
    bioSupported: false,
    bioData: null,
    // OCR state (CarCare + Multi-Bill Palm)
    serverOcrConfigured: false,
    ocrImageBase64: '',
    ocrMimeType: 'image/jpeg',
    ocrItems: [],
    ocrWritten: { grand: 0, cash: 0, transfer: 0, notes: '' },
    ocrPalmFiles: [],
    ocrPalmBills: []
  };

  const $ = (id) => document.getElementById(id);

  /* ==================== Pure JS SHA-256 Fallback ==================== */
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

  /* ==================== Base64URL Helpers (WebAuthn) ==================== */
  function bufToB64Url(buffer) {
    const bytes = new Uint8Array(buffer);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function b64UrlToBuf(b64url) {
    const pad = '='.repeat((4 - (b64url.length % 4)) % 4);
    const b64 = (b64url + pad).replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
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
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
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

  function detectDeviceName() {
    const ua = navigator.userAgent || '';
    if (/SM-S928|S24 Ultra/i.test(ua)) return 'Samsung Galaxy S24 Ultra';
    if (/Samsung|SM-/i.test(ua)) return 'Samsung Galaxy';
    if (/Android/i.test(ua)) return 'Android Phone';
    if (/iPhone/i.test(ua)) return 'iPhone';
    if (/iPad/i.test(ua)) return 'iPad';
    if (/Windows/i.test(ua)) return 'Windows PC';
    if (/Mac/i.test(ua)) return 'Mac';
    return 'Mobile Device';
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
    }, 3400);
  }

  function setLoading(active, text = 'กำลังดำเนินการ...') {
    $('loadingText').textContent = text;
    $('loadingOverlay').classList.toggle('hidden', !active);
  }

  /* ==================== Smooth Car Stage & Exhaust Smoke Engine ==================== */
  function setCarStageMode(mode, caption) {
    const stage = $('carStage');
    if (!stage) return;
    state.carMode = mode;
    stage.classList.remove('car-state-idle', 'car-state-rev', 'car-state-privacy', 'car-state-error', 'car-state-launch');
    stage.classList.add('car-state-' + mode);
    if ($('carStatusCaption') && caption) {
      $('carStatusCaption').textContent = caption;
    }
  }

  function startSmokeEngine() {
    const canvas = $('smokeCanvas');
    const stage = $('carStage');
    if (!canvas || !stage) return;
    stopSmokeEngine();

    const ctx = canvas.getContext('2d');
    let lastEmit = 0;

    function syncSize() {
      const rect = stage.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = Math.round(rect.width * dpr);
        const h = Math.round(rect.height * dpr);
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    }

    function emitPuff(count = 1) {
      const vehicle = $('carVehicle');
      if (!vehicle) return;
      const stageRect = stage.getBoundingClientRect();
      const carRect = vehicle.getBoundingClientRect();
      if (stageRect.width === 0) return;

      // Exact exhaust tailpipe tip at rear-left of pickup truck
      const originX = (carRect.left - stageRect.left) + 5;
      const originY = (carRect.top - stageRect.top) + 39;

      for (let i = 0; i < count; i++) {
        const isLaunch = state.carMode === 'launch';
        const isRev = state.carMode === 'rev';
        state.smokeParticles.push({
          x: originX + (Math.random() - 0.5) * 4,
          y: originY + (Math.random() - 0.5) * 3,
          vx: -(isLaunch ? (2.6 + Math.random() * 2.2) : isRev ? (1.6 + Math.random() * 1.1) : (0.95 + Math.random() * 0.65)),
          vy: -(0.22 + Math.random() * 0.45),
          r: isLaunch ? (5 + Math.random() * 4) : (3.5 + Math.random() * 2.8),
          grow: isLaunch ? 0.45 : 0.24,
          alpha: isLaunch ? 0.62 : isRev ? 0.48 : 0.34,
          fade: isLaunch ? 0.012 : 0.0085,
          tint: Math.random() < 0.28 ? 'cyan' : 'smoke'
        });
      }
      if (state.smokeParticles.length > 90) {
        state.smokeParticles.splice(0, state.smokeParticles.length - 90);
      }
    }

    function tick(ts) {
      const loginHidden = $('loginView').classList.contains('hidden');
      if (loginHidden) {
        state.smokeRaf = null;
        return;
      }
      syncSize();
      const rect = stage.getBoundingClientRect();
      ctx.clearRect(0, 0, rect.width, rect.height);

      const interval = state.carMode === 'launch' ? 28 : state.carMode === 'rev' ? 68 : 135;
      if (ts - lastEmit >= interval) {
        emitPuff(state.carMode === 'launch' ? 3 : 1);
        lastEmit = ts;
      }

      for (let i = state.smokeParticles.length - 1; i >= 0; i--) {
        const p = state.smokeParticles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.985;
        p.r += p.grow;
        p.alpha -= p.fade;
        if (p.alpha <= 0.01) {
          state.smokeParticles.splice(i, 1);
          continue;
        }
        const grad = ctx.createRadialGradient(p.x, p.y, 0.5, p.x, p.y, p.r);
        if (p.tint === 'cyan') {
          grad.addColorStop(0, `rgba(186, 230, 253, ${p.alpha})`);
          grad.addColorStop(0.55, `rgba(56, 189, 248, ${p.alpha * 0.42})`);
          grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
        } else {
          grad.addColorStop(0, `rgba(226, 232, 240, ${p.alpha})`);
          grad.addColorStop(0.55, `rgba(148, 163, 184, ${p.alpha * 0.45})`);
          grad.addColorStop(1, 'rgba(148, 163, 184, 0)');
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }

      state.smokeRaf = requestAnimationFrame(tick);
    }

    state.smokeRaf = requestAnimationFrame(tick);
  }

  function stopSmokeEngine() {
    if (state.smokeRaf) {
      cancelAnimationFrame(state.smokeRaf);
      state.smokeRaf = null;
    }
    state.smokeParticles = [];
  }

  function playCarLaunchAndEnter() {
    setCarStageMode('launch', 'ออกตัวเข้าสู่ระบบ... 9/1 คาร์แคร์');
    setTimeout(() => {
      stopSmokeEngine();
      enterApp();
    }, 820);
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
      throw new Error('ผลลัพธ์จาก Apps Script ไม่ถูกต้อง กรุณาตรวจสอบการ Deploy');
    }
    if (!json.ok) {
      const err = new Error(json.error || 'เกิดข้อผิดพลาดจากเซิร์ฟเวอร์');
      err.code = json.code || 'API_ERROR';
      throw err;
    }
    // Sliding Session Renewal: อัปเดต Token 120 นาทีใหม่อัตโนมัติทุกครั้งที่มีการใช้งาน
    if (json.token && json.expiresAt && state.session) {
      state.session.token = json.token;
      state.session.expiresAt = json.expiresAt;
      saveSession(state.session);
      touchActivity(true);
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

  function touchActivity(force = false) {
    const now = Date.now();
    if (!force && now - state.lastActivityWrite < 15000) return;
    state.lastActivityWrite = now;
    localStorage.setItem(STORAGE_KEYS.LAST_ACTIVITY, String(now));
  }

  function isSessionIdleExpired() {
    const last = parseInt(localStorage.getItem(STORAGE_KEYS.LAST_ACTIVITY) || '0', 10);
    if (!last) return false;
    return (Date.now() - last) >= IDLE_TIMEOUT_MS;
  }

  function checkIdleAndExpire() {
    if (!state.session) return;
    if (isSessionIdleExpired() || (state.session.expiresAt && Date.now() > state.session.expiresAt)) {
      logout('หมดเวลาการใช้งาน (ไม่มีการเคลื่อนไหวเกิน 120 นาที) กรุณาเข้าสู่ระบบใหม่');
    }
  }

  function startIdleWatcher() {
    stopIdleWatcher();
    touchActivity(true);
    state.idleTimer = setInterval(checkIdleAndExpire, 30000);
  }

  function stopIdleWatcher() {
    if (state.idleTimer) {
      clearInterval(state.idleTimer);
      state.idleTimer = null;
    }
  }

  function loadSavedSession() {
    const raw = localStorage.getItem(STORAGE_KEYS.SESSION) || sessionStorage.getItem(STORAGE_KEYS.SESSION);
    if (!raw) return null;
    try {
      const s = JSON.parse(raw);
      if (!s || !s.expiresAt || Date.now() > s.expiresAt || isSessionIdleExpired()) {
        clearSavedSession();
        return null;
      }
      return s;
    } catch (e) {
      return null;
    }
  }

  function saveSession(session) {
    clearSavedSession();
    localStorage.setItem(STORAGE_KEYS.SESSION, JSON.stringify(session));
  }

  function clearSavedSession() {
    localStorage.removeItem(STORAGE_KEYS.SESSION);
    sessionStorage.removeItem(STORAGE_KEYS.SESSION);
    localStorage.removeItem(STORAGE_KEYS.LAST_ACTIVITY);
  }

  function loadBiometricData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.BIOMETRIC);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function saveBiometricData(data) {
    if (data) localStorage.setItem(STORAGE_KEYS.BIOMETRIC, JSON.stringify(data));
    else localStorage.removeItem(STORAGE_KEYS.BIOMETRIC);
    state.bioData = data;
    updateBiometricUI();
  }

  /* ==================== WebAuthn Biometric (Fingerprint) ==================== */
  async function checkBiometricSupport() {
    const secureOk = window.isSecureContext && location.protocol !== 'file:';
    if (!secureOk || !window.PublicKeyCredential || !navigator.credentials) {
      state.bioSupported = false;
      updateBiometricUI();
      return;
    }
    try {
      const available = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
      state.bioSupported = Boolean(available);
    } catch (e) {
      state.bioSupported = false;
    }
    updateBiometricUI();
  }

  function updateBiometricUI() {
    const expectedMode = isSheetsMode() ? 'sheets' : 'local';
    const hasBio = Boolean(state.bioData && state.bioData.credentialId && state.bioData.mode === expectedMode);

    // Login screen big Fingerprint button
    const bioBox = $('biometricLoginBox');
    if (bioBox) {
      bioBox.classList.toggle('hidden', !(state.bioSupported && hasBio));
      if (hasBio && $('biometricDeviceHint')) {
        $('biometricDeviceHint').textContent = `ปลดล็อกด้วยลายนิ้วมือ (${state.bioData.deviceName || 'อุปกรณ์นี้'})`;
      }
    }

    // Topbar Lock button
    if ($('lockAppBtn')) {
      $('lockAppBtn').classList.toggle('hidden', !hasBio);
    }

    // Promo banner on Overview
    const promo = $('biometricPromoBanner');
    if (promo) {
      const dismissed = localStorage.getItem(STORAGE_KEYS.BIO_PROMO_DISMISSED) === '1';
      promo.classList.toggle('hidden', !state.bioSupported || hasBio || dismissed);
    }

    // Settings Modal Biometric Status
    const statusBox = $('bioSettingsStatus');
    const enableBtn = $('enableBioBtn');
    const disableBtn = $('disableBioBtn');
    if (statusBox) {
      if (!state.bioSupported) {
        statusBox.className = 'settings-info-box';
        statusBox.textContent = location.protocol === 'file:'
          ? 'ไม่รองรับเมื่อเปิดผ่าน file:// กรุณาเปิดผ่านลิงก์ HTTPS (arnopparat.github.io) บนมือถือของคุณ'
          : 'เบราว์เซอร์หรืออุปกรณ์นี้ยังไม่รองรับตัวสแกนลายนิ้วมือ (WebAuthn Platform Authenticator)';
        if (enableBtn) enableBtn.disabled = true;
        if (disableBtn) disableBtn.classList.add('hidden');
      } else if (hasBio) {
        statusBox.className = 'settings-info-box ok';
        statusBox.textContent = `เปิดใช้งานสแกนลายนิ้วมือแล้วบน ${state.bioData.deviceName || 'เครื่องนี้'} (ลงทะเบียนเมื่อ ${state.bioData.createdAt || '-'})`;
        if (enableBtn) { enableBtn.disabled = false; enableBtn.textContent = 'ลงทะเบียนลายนิ้วมือใหม่'; }
        if (disableBtn) disableBtn.classList.remove('hidden');
      } else {
        statusBox.className = 'settings-info-box';
        statusBox.textContent = `พร้อมใช้งาน! อุปกรณ์นี้ (${detectDeviceName()}) รองรับสแกนลายนิ้วมือแบบแอปธนาคาร`;
        if (enableBtn) { enableBtn.disabled = false; enableBtn.textContent = 'เปิดใช้งานสแกนลายนิ้วมือเครื่องนี้'; }
        if (disableBtn) disableBtn.classList.add('hidden');
      }
    }
  }

  async function enableBiometricOnThisDevice() {
    if (!state.bioSupported) {
      showToast('กรุณาเปิดเว็บผ่าน HTTPS บนมือถือที่ตั้งค่าลายนิ้วมือไว้แล้ว', 'error');
      return;
    }

    setLoading(true, 'กรุณาสแกนลายนิ้วมือเพื่อยืนยันการเปิดใช้งาน...');
    try {
      const challenge = new Uint8Array(32);
      crypto.getRandomValues(challenge);
      const userId = new TextEncoder().encode('carcare-admin-v1');
      const deviceName = detectDeviceName();

      const credential = await navigator.credentials.create({
        publicKey: {
          challenge,
          rp: { name: '9/1 CarCare Ledger', id: location.hostname },
          user: { id: userId, name: window.APP_CONFIG.AUTH.USERNAME || 'admin', displayName: '9/1 CarCare Admin' },
          pubKeyCredParams: [
            { alg: -7, type: 'public-key' },   // ES256 (Android / Samsung / iOS)
            { alg: -257, type: 'public-key' }  // RS256 fallback
          ],
          authenticatorSelection: {
            authenticatorAttachment: 'platform',
            userVerification: 'required',
            residentKey: 'preferred'
          },
          timeout: 60000,
          attestation: 'none'
        }
      });

      if (!credential || !credential.rawId) {
        throw new Error('ยกเลิกการลงทะเบียนลายนิ้วมือ');
      }

      const credentialId = bufToB64Url(credential.rawId);
      const nowLabel = new Date().toLocaleString('th-TH');

      if (isSheetsMode()) {
        const res = await apiCall({
          action: 'register_biometric',
          token: state.session.token,
          credentialId,
          deviceName
        });
        saveBiometricData({
          mode: 'sheets',
          credentialId: res.credentialId,
          deviceSecret: res.deviceSecret,
          deviceName: res.deviceName || deviceName,
          createdAt: nowLabel
        });
      } else {
        saveBiometricData({
          mode: 'local',
          credentialId,
          deviceSecret: 'local-bio',
          deviceName,
          createdAt: nowLabel
        });
      }

      localStorage.removeItem(STORAGE_KEYS.BIO_PROMO_DISMISSED);
      showToast('เปิดใช้งานสแกนลายนิ้วมือเรียบร้อยแล้ว! ครั้งต่อไปแตะสแกนเข้าได้เลย', 'success');
    } catch (err) {
      if (err && err.name === 'NotAllowedError') {
        showToast('ยกเลิกการสแกนลายนิ้วมือ', 'error');
      } else if (err && String(err.message || '').includes('ไม่รองรับคำสั่ง: register_biometric')) {
        showToast('กรุณาอัปเดตโค้ด Code.gs ใน Google Apps Script เป็นเวอร์ชันใหม่ (New version) ก่อนครับ', 'error');
      } else {
        showToast(err.message || 'ไม่สามารถเปิดใช้งานลายนิ้วมือได้', 'error');
      }
    } finally {
      setLoading(false);
    }
  }

  async function loginWithBiometric() {
    showLoginError('');
    const bio = state.bioData;
    if (!state.bioSupported || !bio || !bio.credentialId) {
      showLoginError('ยังไม่ได้ตั้งค่าลายนิ้วมือบนเครื่องนี้ กรุณาเข้าสู่ระบบด้วยรหัสผ่าน');
      return;
    }

    const btn = $('biometricLoginBtn');
    btn.disabled = true;

    try {
      let challengeBytes;
      let challengeId = '';

      if (isSheetsMode()) {
        setLoading(true, 'กำลังเตรียมการยืนยันลายนิ้วมือ...');
        const chRes = await apiCall({ action: 'biometric_challenge' });
        challengeId = chRes.challengeId;
        challengeBytes = b64UrlToBuf(chRes.challenge);
        setLoading(false);
      } else {
        challengeBytes = new Uint8Array(32);
        crypto.getRandomValues(challengeBytes);
      }

      const assertion = await navigator.credentials.get({
        publicKey: {
          challenge: challengeBytes,
          rpId: location.hostname,
          allowCredentials: [
            { id: b64UrlToBuf(bio.credentialId), type: 'public-key' }
          ],
          userVerification: 'required',
          timeout: 60000
        }
      });

      if (!assertion || !assertion.response) {
        throw new Error('การยืนยันลายนิ้วมือไม่สำเร็จ');
      }

      if (isSheetsMode()) {
        setLoading(true, 'กำลังเข้าสู่ระบบ...');
        const res = await apiCall({
          action: 'biometric_login',
          challengeId,
          credentialId: bio.credentialId,
          deviceSecret: bio.deviceSecret,
          clientDataJSON: bufToB64Url(assertion.response.clientDataJSON),
          authenticatorData: bufToB64Url(assertion.response.authenticatorData)
        });
        state.session = {
          mode: 'sheets',
          user: res.user,
          token: res.token,
          expiresAt: res.expiresAt
        };
        state.serverOcrConfigured = Boolean(res.ocrConfigured);
        saveSession(state.session);
      } else {
        state.session = {
          mode: 'local',
          user: window.APP_CONFIG.AUTH.USERNAME || 'admin',
          token: 'local-session',
          expiresAt: Date.now() + IDLE_TIMEOUT_MS
        };
        saveSession(state.session);
      }

      setLoading(false);
      showToast('ยืนยันลายนิ้วมือสำเร็จ', 'success');
      playCarLaunchAndEnter();
    } catch (err) {
      setLoading(false);
      setCarStageMode('error', 'สแกนลายนิ้วมือไม่ผ่าน');
      setTimeout(() => setCarStageMode('idle', 'พร้อมออกตัว • 9/1 คาร์แคร์'), 1400);
      if (err && err.name === 'NotAllowedError') {
        showLoginError('ยกเลิกการสแกนลายนิ้วมือ หรือสแกนไม่ผ่าน กรุณาลองใหม่');
      } else if (err && err.code === 'DEVICE_REVOKED') {
        saveBiometricData(null);
        showLoginError(err.message);
      } else {
        showLoginError(err.message || 'ไม่สามารถเข้าสู่ระบบด้วยลายนิ้วมือได้ กรุณาใช้รหัสผ่าน');
      }
    } finally {
      btn.disabled = false;
    }
  }

  async function disableBiometricOnThisDevice() {
    const bio = state.bioData;
    if (isSheetsMode() && bio && bio.credentialId && state.session) {
      try {
        await apiCall({ action: 'revoke_biometric', token: state.session.token, credentialId: bio.credentialId });
      } catch (e) {}
    }
    saveBiometricData(null);
    showToast('ปิดการใช้งานลายนิ้วมือบนเครื่องนี้แล้ว', 'success');
  }

  async function revokeAllBiometrics() {
    if (!confirm('ยืนยันยกเลิกการลงทะเบียนลายนิ้วมือของทุกอุปกรณ์?')) return;
    if (isSheetsMode() && state.session) {
      setLoading(true, 'กำลังยกเลิกสิทธิ์ทุกอุปกรณ์...');
      try {
        await apiCall({ action: 'revoke_all_biometrics', token: state.session.token });
      } catch (err) {
        setLoading(false);
        return showToast(err.message || 'ยกเลิกไม่สำเร็จ', 'error');
      }
      setLoading(false);
    }
    saveBiometricData(null);
    showToast('ยกเลิกลายนิ้วมือทุกเครื่องเรียบร้อยแล้ว', 'success');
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

  /* ==================== Password Auth Flow ==================== */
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
        const res = await apiCall({ action: 'login', username, authHash });
        resetLoginFailure();
        state.session = { mode: 'sheets', user: res.user, token: res.token, expiresAt: res.expiresAt };
        state.serverOcrConfigured = Boolean(res.ocrConfigured);
        saveSession(state.session);
      } else {
        if (username !== cfg.AUTH.USERNAME || authHash !== cfg.AUTH.LOCAL_HASH) {
          recordLoginFailure();
          throw new Error('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
        }
        resetLoginFailure();
        state.session = { mode: 'local', user: username, token: 'local-session', expiresAt: Date.now() + IDLE_TIMEOUT_MS };
        saveSession(state.session);
      }

      $('loginPassword').value = '';
      playCarLaunchAndEnter();
    } catch (err) {
      if (err.code === 'INVALID_CREDENTIALS') recordLoginFailure();
      setCarStageMode('error', 'รหัสผ่านไม่ถูกต้อง');
      setTimeout(() => setCarStageMode('idle', 'พร้อมออกตัว • 9/1 คาร์แคร์'), 1500);
      showLoginError(err.message || 'ไม่สามารถเข้าสู่ระบบได้');
    } finally {
      btn.disabled = false;
      btn.textContent = 'เข้าสู่ระบบ';
    }
  }

  function logout(reason) {
    stopIdleWatcher();
    clearSavedSession();
    state.session = null;
    state.transactions = [];
    $('appView').classList.add('hidden');
    $('loginView').classList.remove('hidden');
    setCarStageMode('idle', 'พร้อมออกตัว • 9/1 คาร์แคร์');
    startSmokeEngine();
    updateConnectionIndicators();
    updateBiometricUI();
    showLoginError(reason || '');
  }

  async function enterApp() {
    stopSmokeEngine();
    $('loginView').classList.add('hidden');
    $('appView').classList.remove('hidden');
    // ล้างค่าที่เบราว์เซอร์อาจ Autofill ใส่ช่องค้นหาออกให้สะอาดเสมอ
    state.search = '';
    if ($('searchInput')) { $('searchInput').value = ''; $('searchInput').setAttribute('readonly', 'readonly'); }
    if ($('resetFilterBtn')) $('resetFilterBtn').classList.add('hidden');
    if ($('chartMonthInput')) $('chartMonthInput').value = state.chartMonth;
    startIdleWatcher();
    updateConnectionIndicators();
    updateBiometricUI();
    setMobileTab('overview');
    await loadTransactions();
    refreshOcrStatus();
  }

  /* ==================== AI OCR Scanner (Handwritten Weekly Notebook -> IN_Car) ==================== */
  function getLocalGeminiKey() {
    return (localStorage.getItem(STORAGE_KEYS.LOCAL_GEMINI_KEY) || '').trim();
  }

  function isOcrReady() {
    return state.serverOcrConfigured || Boolean(getLocalGeminiKey());
  }

  async function refreshOcrStatus() {
    if (isSheetsMode() && state.session && state.session.token) {
      try {
        const res = await apiCall({ action: 'ocr_status', token: state.session.token });
        state.serverOcrConfigured = Boolean(res.configured);
        if (res.model && $('ocrModelSelect')) $('ocrModelSelect').value = res.model;
      } catch (e) {
        // Apps Script may still be on v1; local key fallback still works!
      }
    }
    updateOcrStatusUI();
  }

  function updateOcrStatusUI() {
    const ready = isOcrReady();
    const pill = $('ocrKeyStatusPill');
    const prompt = $('ocrSetupPrompt');
    const settingsBox = $('ocrSettingsStatus');

    if (pill) {
      pill.textContent = state.serverOcrConfigured
        ? 'AI OCR พร้อม (Server)'
        : (getLocalGeminiKey() ? 'AI OCR พร้อม (เครื่องนี้)' : 'ยังไม่ตั้งค่า OCR Key');
      pill.className = `kpi-badge ${ready ? 'badge-income' : 'badge-neutral'}`;
    }
    if (prompt) prompt.classList.toggle('hidden', ready);

    if (settingsBox) {
      if (state.serverOcrConfigured) {
        settingsBox.className = 'settings-info-box ok';
        settingsBox.textContent = 'ตั้งค่า Gemini API Key บน Google Apps Script แล้ว (ใช้งานได้ทุกเครื่อง)';
      } else if (getLocalGeminiKey()) {
        settingsBox.className = 'settings-info-box ok';
        settingsBox.textContent = 'ตั้งค่า Gemini API Key บนเครื่องนี้แล้ว (พร้อมสแกนรูปได้ทันที)';
      } else {
        settingsBox.className = 'settings-info-box';
        settingsBox.textContent = 'ยังไม่ได้ตั้งค่า Gemini API Key (ขอฟรีได้จาก Google AI Studio)';
      }
    }
  }

  async function saveGeminiKeyFromSettings() {
    const key = $('settingsGeminiKey').value.trim();
    if (!key) return showToast('กรุณาวาง Gemini API Key ก่อนกดบันทึก', 'error');

    const model = $('ocrModelSelect') ? $('ocrModelSelect').value : 'gemini-3.5-flash-lite';
    if (isSheetsMode() && state.session) {
      setLoading(true, 'กำลังบันทึก Gemini API Key อย่างปลอดภัย...');
      try {
        await apiCall({ action: 'set_ocr_config', token: state.session.token, apiKey: key, model });
        state.serverOcrConfigured = true;
        localStorage.removeItem(STORAGE_KEYS.LOCAL_GEMINI_KEY);
        $('settingsGeminiKey').value = '';
        updateOcrStatusUI();
        showToast('บันทึก Gemini API Key ลง Google Apps Script เรียบร้อย (ใช้ได้ทุกเครื่อง)', 'success');
      } catch (err) {
        // Fallback: save locally on this phone so OCR works immediately even before redeploying Code.gs v2
        localStorage.setItem(STORAGE_KEYS.LOCAL_GEMINI_KEY, key);
        $('settingsGeminiKey').value = '';
        updateOcrStatusUI();
        showToast('บันทึก Key ไว้ในเครื่องนี้เรียบร้อย (หากต้องการใช้ร่วมทุกเครื่อง ให้ Deploy Code.gs เวอร์ชันใหม่)', 'success');
      } finally {
        setLoading(false);
      }
    } else {
      localStorage.setItem(STORAGE_KEYS.LOCAL_GEMINI_KEY, key);
      $('settingsGeminiKey').value = '';
      updateOcrStatusUI();
      showToast('บันทึก Gemini API Key ในเครื่องนี้เรียบร้อยแล้ว', 'success');
    }
  }

  async function clearGeminiKeyFromSettings() {
    localStorage.removeItem(STORAGE_KEYS.LOCAL_GEMINI_KEY);
    if (isSheetsMode() && state.session && state.serverOcrConfigured) {
      try {
        await apiCall({ action: 'set_ocr_config', token: state.session.token, clearKey: true });
      } catch (e) {}
    }
    state.serverOcrConfigured = false;
    updateOcrStatusUI();
    showToast('ลบ Gemini API Key เรียบร้อยแล้ว', 'success');
  }

  function compressImageFile(file, maxDim = 1800, quality = 0.88) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์รูปภาพได้'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('ไฟล์นี้ไม่ใช่รูปภาพที่รองรับ'));
        img.onload = () => {
          let w = img.width;
          let h = img.height;
          if (w > maxDim || h > maxDim) {
            if (w >= h) { h = Math.round((h * maxDim) / w); w = maxDim; }
            else { w = Math.round((w * maxDim) / h); h = maxDim; }
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          const dataUrl = canvas.toDataURL('image/jpeg', quality);
          const base64 = dataUrl.split(',')[1];
          resolve({ dataUrl, base64, mimeType: 'image/jpeg' });
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function handleOcrImageSelected(file) {
    if (!file) return;
    setLoading(true, 'กำลังปรับขนาดรูปภาพให้คมชัดและอัปโหลดไว...');
    try {
      const { dataUrl, base64, mimeType } = await compressImageFile(file);
      state.ocrImageBase64 = base64;
      state.ocrMimeType = mimeType;
      $('ocrPreviewImg').src = dataUrl;
      $('ocrPreviewWrap').classList.remove('hidden');
      $('ocrResultSection').classList.add('hidden');
      showToast('เลือกรูปแล้ว กด "อ่านตารางด้วย AI OCR" ได้เลยครับ', 'success');
    } catch (err) {
      showToast(err.message || 'เปิดรูปไม่สำเร็จ', 'error');
    } finally {
      setLoading(false);
    }
  }

  async function runDirectBrowserGeminiOcr(apiKey, model, imageBase64, mimeType) {
    const prompt = [
      'คุณคือผู้เชี่ยวชาญอ่านลายมือภาษาไทยจากสมุดบันทึกรายรับประจำสัปดาห์ของร้านคาร์แคร์ (9/1 คาร์แคร์)',
      'จงอ่านข้อมูลทุกแถวจากตารางในรูปภาพอย่างละเอียดและแม่นยำ:',
      '1. โครงสร้างตารางมี 4 คอลัมน์: วันที่ (ว-ด-ป), รายการ (เช่น ล้างอัดฉีด กะบะ 4 ประตู, ล้างสีดูดฝุ่น เก๋งเล็ก, ล้างอัดฉีด มอไซค์ 2 คัน), และอีก 2 คอลัมน์คือเงิน "สด" และเงิน "โอน"',
      '2. สำคัญมาก: ตรวจสอบหัวคอลัมน์ด้านบนให้ดีว่าคอลัมน์ที่ 3 คือ "สด" หรือ "โอน" และคอลัมน์ที่ 4 คือ "โอน" หรือ "สด" (บางหน้าเขียน สด|โอน แต่บางหน้าเขียน โอน|สด)',
      '3. การแปลงวันที่ พ.ศ. เป็น ค.ศ. (YYYY-MM-DD): ตัวอย่าง 1-12-69 คือ 2569 -> 2026-12-01 (สูตร ค.ศ. = 1957 + เลขปี 2 หลัก เช่น 68=2025, 69=2026, 70=2027)',
      '4. แถวที่ช่องวันที่ว่าง ให้ใช้วันที่เดียวกับแถวด้านบนล่าสุด (ditto)',
      '5. หากมีรอยขีดฆ่า/ขีดทับ ให้ข้ามข้อความที่ขีดฆ่าและอ่านเฉพาะตัวเลข/ข้อความสุดท้ายที่ถูกต้อง',
      '6. ระบุจำนวนคัน (cars) ของแต่ละแถว (ปกติ 1 คัน แต่ถ้าเขียนเช่น "2 คัน" ให้ใส่ 2)',
      '7. คำแนะนำลายมือร้านนี้: ราคาบริการปกติเป็นเลขคู่ลงท้ายด้วย 0 เช่น 100, 200, 220, 240, 260, 280, 300, 320, 340 (เลข 2 มักเขียนโค้งหางยาว ระวังสับสนกับเลข 3 หรือ 9 ให้เช็กผลรวมให้ตรงกับยอดท้ายตาราง)',
      '8. อ่านตัวเลขสรุปท้ายตารางที่ผู้จัดการเขียนด้วยมือ: ยอดรวมทั้งหมด (writtenGrandTotal), ยอดรวมเงินสด (writtenCashTotal), ยอดรวมเงินโอน (writtenTransferTotal) เพื่อใช้ตรวจสอบความถูกต้อง'
    ].join('\n');

    const schema = {
      type: 'object',
      properties: {
        items: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              date: { type: 'string' },
              rawDate: { type: 'string' },
              item: { type: 'string' },
              cars: { type: 'integer' },
              cash: { type: 'number' },
              transfer: { type: 'number' }
            },
            required: ['date', 'item', 'cars', 'cash', 'transfer']
          }
        },
        writtenGrandTotal: { type: 'number' },
        writtenCashTotal: { type: 'number' },
        writtenTransferTotal: { type: 'number' },
        notes: { type: 'string' }
      },
      required: ['items', 'writtenGrandTotal', 'writtenCashTotal', 'writtenTransferTotal']
    };

    const res = await fetch('https://generativelanguage.googleapis.com/v1/interactions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      body: JSON.stringify({
        model,
        store: false,
        generation_config: { thinking_level: 'low' },
        input: [
          { type: 'image', data: imageBase64, mime_type: mimeType, resolution: 'high' },
          { type: 'text', text: prompt }
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema
        }
      })
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error((data.error && data.error.message) || `Gemini Error (HTTP ${res.status})`);
    }

    let textOut = '';
    if (Array.isArray(data.steps)) {
      textOut = data.steps
        .filter((s) => s.type === 'model_output' && Array.isArray(s.content))
        .flatMap((s) => s.content)
        .filter((c) => c.type === 'text' && c.text)
        .map((c) => c.text)
        .join('');
    } else if (Array.isArray(data.outputs)) {
      textOut = data.outputs.filter((o) => o.type === 'text' && o.text).map((o) => o.text).join('');
    }

    if (!textOut) throw new Error('AI ไม่ได้ส่งข้อความผลลัพธ์กลับมา');
    return JSON.parse(textOut);
  }

  async function runOcrAnalysis() {
    if (!state.ocrImageBase64) {
      return showToast('กรุณาเลือกรูปสมุดรายรับก่อน', 'error');
    }
    if (!isOcrReady()) {
      showToast('กรุณาตั้งค่า Gemini API Key ในเมนู ตั้งค่า ก่อนใช้งาน OCR ครับ', 'error');
      openSettingsModal();
      return;
    }

    const model = $('ocrModelSelect').value || 'gemini-3.5-flash-lite';
    localStorage.setItem(STORAGE_KEYS.OCR_MODEL, model);

    setLoading(true, 'AI กำลังอ่านลายมือและสรุปตารางรายรับ (ประมาณ 5–10 วินาที)...');
    try {
      let parsed;
      if (state.serverOcrConfigured && isSheetsMode()) {
        const res = await apiCall({
          action: 'ocr_parse',
          token: state.session.token,
          imageBase64: state.ocrImageBase64,
          mimeType: state.ocrMimeType,
          model
        });
        parsed = res.result;
      } else {
        const localKey = getLocalGeminiKey();
        parsed = await runDirectBrowserGeminiOcr(localKey, model, state.ocrImageBase64, state.ocrMimeType);
      }

      const rawItems = Array.isArray(parsed.items) ? parsed.items : [];
      let lastDate = todayIso();
      state.ocrItems = rawItems.map((it, idx) => {
        const d = /^\d{4}-\d{2}-\d{2}$/.test(String(it.date || '')) ? String(it.date) : lastDate;
        lastDate = d;
        return {
          uid: `ocr-${Date.now()}-${idx}`,
          date: d,
          item: String(it.item || '').trim() || 'ล้างรถ',
          cars: Math.max(1, parseInt(it.cars, 10) || 1),
          cash: round2(Number(it.cash) || 0),
          transfer: round2(Number(it.transfer) || 0)
        };
      });

      state.ocrWritten = {
        grand: round2(Number(parsed.writtenGrandTotal) || 0),
        cash: round2(Number(parsed.writtenCashTotal) || 0),
        transfer: round2(Number(parsed.writtenTransferTotal) || 0),
        notes: String(parsed.notes || '').trim()
      };

      $('ocrResultSection').classList.remove('hidden');
      renderOcrResults();
      $('ocrResultSection').scrollIntoView({ behavior: 'smooth', block: 'start' });
      showToast(`อ่านรายการสำเร็จ ${state.ocrItems.length} แถว! กรุณาตรวจสอบก่อนกดบันทึก`, 'success');
    } catch (err) {
      if (err.code === 'OCR_NOT_CONFIGURED') {
        openSettingsModal();
      }
      showToast(err.message || 'อ่านรูปไม่สำเร็จ กรุณาลองใหม่', 'error');
    } finally {
      setLoading(false);
    }
  }

  function buildOcrDailyGroups() {
    const includeRemark = $('ocrIncludeRemark') ? $('ocrIncludeRemark').checked : true;
    const map = new Map();

    for (const row of state.ocrItems) {
      const d = row.date || todayIso();
      if (!map.has(d)) {
        map.set(d, { date: d, cars: 0, cash: 0, transfer: 0, total: 0, details: [] });
      }
      const g = map.get(d);
      const rowTotal = round2((Number(row.cash) || 0) + (Number(row.transfer) || 0));
      g.cars += Math.max(1, parseInt(row.cars, 10) || 1);
      g.cash = round2(g.cash + (Number(row.cash) || 0));
      g.transfer = round2(g.transfer + (Number(row.transfer) || 0));
      g.total = round2(g.total + rowTotal);
      g.details.push(`${row.item} ${rowTotal}`);
    }

    return Array.from(map.values())
      .sort((a, b) => (a.date < b.date ? -1 : 1))
      .map((g) => ({
        ...g,
        category: 'CarCare',
        amount: g.total,
        remark: includeRemark
          ? `${g.cars} คัน (สด ${g.cash} / โอน ${g.transfer}): ${g.details.join(', ')}`
          : ''
      }));
  }

  function renderOcrResults() {
    let totalCars = 0, totalCash = 0, totalTransfer = 0;
    for (const r of state.ocrItems) {
      totalCars += Math.max(1, parseInt(r.cars, 10) || 1);
      totalCash = round2(totalCash + (Number(r.cash) || 0));
      totalTransfer = round2(totalTransfer + (Number(r.transfer) || 0));
    }
    const grandTotal = round2(totalCash + totalTransfer);

    $('ocrTotalCars').textContent = `${totalCars.toLocaleString('th-TH')} คัน`;
    $('ocrTotalCash').textContent = formatCurrency(totalCash);
    $('ocrTotalTransfer').textContent = formatCurrency(totalTransfer);
    $('ocrGrandTotal').textContent = formatCurrency(grandTotal);

    // Math Cross-Check Banner
    const banner = $('ocrVerifyBanner');
    const w = state.ocrWritten;
    if (w.grand > 0) {
      const diff = round2(grandTotal - w.grand);
      if (Math.abs(diff) < 0.01) {
        banner.className = 'ocr-verify-banner ok';
        banner.textContent = `ยอดตรงกับในสมุดเป๊ะ! รวม ${formatCurrency(grandTotal)} (สมุดเขียน = ${formatCurrency(w.grand)} • สด ${formatCurrency(w.cash)} / โอน ${formatCurrency(w.transfer)})`;
      } else {
        banner.className = 'ocr-verify-banner warn';
        banner.textContent = `ยอดที่อ่านได้ (${formatCurrency(grandTotal)}) ต่างจากยอดท้ายสมุด (${formatCurrency(w.grand)}) อยู่ ${formatCurrency(Math.abs(diff))} — กรุณาเช็กและแก้ไขตัวเลขด้านล่างก่อนบันทึก` +
          (w.notes ? ` • หมายเหตุ AI: ${w.notes}` : '');
      }
    } else {
      banner.className = 'ocr-verify-banner ok';
      banner.textContent = `อ่านได้ทั้งหมด ${state.ocrItems.length} แถว (${totalCars} คัน) รวม ${formatCurrency(grandTotal)} — กรุณาตรวจสอบความถูกต้องก่อนกดบันทึก`;
    }

    // Editable Line Items
    const itemsBox = $('ocrItemsList');
    if (state.ocrItems.length === 0) {
      itemsBox.innerHTML = '<div class="m-tx-empty">ไม่มีรายการ กด "+ เพิ่มแถว" เพื่อเพิ่มเอง</div>';
    } else {
      itemsBox.innerHTML = state.ocrItems.map((row, idx) => {
        const rowTotal = round2((Number(row.cash) || 0) + (Number(row.transfer) || 0));
        return `
          <div class="ocr-item-card" data-ocr-idx="${idx}">
            <div class="ocr-item-grid-top">
              <div class="ocr-mini-field ocr-date-field">
                <label>วันที่</label>
                <input type="date" data-ocr-field="date" value="${escapeHtml(row.date)}" />
              </div>
              <div class="ocr-mini-field">
                <label>รายการ / ประเภทรถ</label>
                <input type="text" data-ocr-field="item" value="${escapeHtml(row.item)}" />
              </div>
              <div class="ocr-mini-field">
                <label>จำนวนคัน</label>
                <input type="number" min="1" step="1" inputmode="numeric" data-ocr-field="cars" value="${row.cars}" />
              </div>
              <button type="button" class="row-action-btn delete" data-ocr-del="${idx}" style="margin-top:14px;">ลบ</button>
            </div>
            <div class="ocr-item-grid-money">
              <div class="ocr-mini-field">
                <label>เงินสด (บาท)</label>
                <input type="number" min="0" step="0.01" inputmode="decimal" data-ocr-field="cash" value="${row.cash}" />
              </div>
              <div class="ocr-mini-field">
                <label>เงินโอน (บาท)</label>
                <input type="number" min="0" step="0.01" inputmode="decimal" data-ocr-field="transfer" value="${row.transfer}" />
              </div>
              <div class="ocr-row-total">รวม ${formatCurrency(rowTotal)}</div>
            </div>
          </div>
        `;
      }).join('');
    }

    // Daily Summary Preview for IN_Car
    const dailyGroups = buildOcrDailyGroups();
    const dailyBox = $('ocrDailySummaryList');
    if (dailyGroups.length === 0) {
      dailyBox.innerHTML = '<div class="m-tx-empty">ยังไม่มีข้อมูลรายวัน</div>';
      $('ocrBatchSaveBtn').disabled = true;
      $('ocrBatchSaveBtn').textContent = 'บันทึกทั้งหมดลงชีต IN_Car';
      return;
    }

    $('ocrBatchSaveBtn').disabled = false;
    $('ocrBatchSaveBtn').textContent = `บันทึกทั้งหมดลงชีต IN_Car (${dailyGroups.length} วัน • รวม ${formatCurrency(grandTotal)})`;

    dailyBox.innerHTML = dailyGroups.map((g) => {
      const existing = state.transactions.find((t) => t.type === 'income' && t.date === g.date);
      const ceo = round2(g.total * 0.6);
      const mgr = round2(g.total * 0.3);
      const team = round2(g.total * 0.1);
      return `
        <div class="ocr-day-card">
          <div class="ocr-day-top">
            <div>
              <strong>${escapeHtml(formatThaiDate(g.date))}</strong>
              <span class="m-tx-cat" style="margin-left:6px;">${g.cars} คัน • สด ${formatCurrency(g.cash)} / โอน ${formatCurrency(g.transfer)}</span>
            </div>
            <div class="ocr-day-amount">+${formatCurrency(g.total)}</div>
          </div>
          <div class="split-inline">
            <span class="split-chip">CEO 60%: ${formatCurrency(ceo)}</span>
            <span class="split-chip">Mgr 30%: ${formatCurrency(mgr)}</span>
            <span class="split-chip">Team 10%: ${formatCurrency(team)}</span>
          </div>
          ${g.remark ? `<div class="m-tx-remark">Remark: ${escapeHtml(g.remark)}</div>` : ''}
          ${existing ? `<div class="ocr-day-warn">วันเดิมใน IN_Car มียอดอยู่แล้ว ${formatCurrency(existing.amount)}</div>` : ''}
        </div>
      `;
    }).join('');
  }

  async function saveOcrBatchToSheets() {
    const dailyGroups = buildOcrDailyGroups();
    if (dailyGroups.length === 0) return showToast('ไม่มีรายการสำหรับบันทึก', 'error');

    const mergeRadio = document.querySelector('input[name="ocrMergeMode"]:checked');
    const mergeMode = mergeRadio ? mergeRadio.value : 'replace';

    if (isSheetsMode()) {
      setLoading(true, `กำลังบันทึก ${dailyGroups.length} วันลงชีต IN_Car...`);
      try {
        let savedList = [];
        try {
          const res = await apiCall({
            action: 'batch_add_income',
            token: state.session.token,
            mergeMode,
            entries: dailyGroups.map((g) => ({
              date: g.date,
              category: g.category,
              amount: g.total,
              remark: g.remark,
              mergeMode
            }))
          });
          savedList = Array.isArray(res.transactions) ? res.transactions : [];
        } catch (batchErr) {
          if (String(batchErr.message || '').includes('ไม่รองรับคำสั่ง: batch_add_income')) {
            for (const g of dailyGroups) {
              const r = await apiCall({
                action: 'add',
                token: state.session.token,
                transaction: { type: 'income', date: g.date, category: g.category, amount: g.total, remark: g.remark, mergeMode }
              });
              if (r.transaction) savedList.push(r.transaction);
            }
          } else {
            throw batchErr;
          }
        }

        // อัปเดตข้อมูลในหน้าเว็บทันที ไม่ต้องรอโหลดทั้งชีตซ้ำอีกรอบ!
        for (const savedTx of savedList) {
          applyUpsertLocal(savedTx);
        }
        renderAll();
        setLoading(false);
        showToast(`บันทึกรายรับ ${dailyGroups.length} วันลงชีต IN_Car เรียบร้อยแล้ว!`, 'success');
        clearOcrWorkspace();
        setMobileTab('overview');
      } catch (err) {
        setLoading(false);
        if (err.code === 'UNAUTHORIZED') {
          logout('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่');
          return;
        }
        showToast(err.message || 'บันทึกไม่สำเร็จ', 'error');
      }
    } else {
      for (const g of dailyGroups) {
        const idx = state.transactions.findIndex((t) => t.type === 'income' && t.date === g.date);
        const amt = idx >= 0 && mergeMode === 'accumulate'
          ? round2((Number(state.transactions[idx].amount) || 0) + g.total)
          : g.total;
        const rec = {
          id: idx >= 0 ? state.transactions[idx].id : `IN-LOCAL-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          type: 'income',
          date: g.date,
          category: 'CarCare',
          details: 'รายรับประจำวัน CarCare',
          amount: amt,
          incomeCEO: round2(amt * 0.6),
          incomeManager: round2(amt * 0.3),
          incomeTeam: round2(amt * 0.1),
          remark: g.remark
        };
        if (idx >= 0) state.transactions[idx] = rec;
        else state.transactions.unshift(rec);
      }
      saveLocalTransactions(state.transactions);
      showToast(`บันทึก ${dailyGroups.length} วัน (โหมดในเครื่อง) เรียบร้อย`, 'success');
      clearOcrWorkspace();
      renderAll();
      setMobileTab('overview');
    }
  }

  function clearOcrWorkspace() {
    state.ocrImageBase64 = '';
    state.ocrItems = [];
    state.ocrWritten = { grand: 0, cash: 0, transfer: 0, notes: '' };
    $('ocrPreviewImg').src = '';
    $('ocrPreviewWrap').classList.add('hidden');
    $('ocrResultSection').classList.add('hidden');
    $('ocrGalleryInput').value = '';
    $('ocrCameraInput').value = '';
  }

  /* ==================== Multi-Business Switcher & Palm Oil OCR ==================== */
  function setActiveBusiness(biz) {
    state.activeBusiness = (biz === 'palm' || biz === 'all') ? biz : 'carcare';
    document.querySelectorAll('#businessSwitcher .biz-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.biz === state.activeBusiness);
    });

    if (state.activeBusiness === 'carcare' || state.activeBusiness === 'palm') {
      if (!state.editingId) setFormBusiness(state.activeBusiness);
      setOcrMode(state.activeBusiness);
    }

    // Update quick action button subtitles on mobile Overview
    if (state.activeBusiness === 'palm') {
      $('quickIncTitle').textContent = 'เพิ่มรายรับปาล์ม';
      $('quickIncSub').textContent = 'ลงชีต IN_Palm (หลายบิล/วัน)';
      $('quickExpTitle').textContent = 'เพิ่มรายจ่ายปาล์ม';
      $('quickExpSub').textContent = 'ลงชีต EX_Palm (ค่าตัด/ปุ๋ย)';
      $('quickOcrTitle').textContent = 'สแกนใบชั่งปาล์ม (AI OCR)';
      $('quickOcrSub').textContent = 'เลือกหลายบิลพร้อมกัน + บันทึกค่าตัดได้';
    } else if (state.activeBusiness === 'all') {
      $('quickIncTitle').textContent = 'เพิ่มรายรับ';
      $('quickIncSub').textContent = 'คาร์แคร์ หรือ ปาล์มน้ำมัน';
      $('quickExpTitle').textContent = 'เพิ่มรายจ่าย';
      $('quickExpSub').textContent = 'คาร์แคร์ หรือ ปาล์มน้ำมัน';
      $('quickOcrTitle').textContent = 'สแกนรูปบิลด้วย AI OCR';
      $('quickOcrSub').textContent = 'รองรับทั้งสมุดคาร์แคร์ & ใบชั่งปาล์ม';
    } else {
      $('quickIncTitle').textContent = 'เพิ่มรายรับ';
      $('quickIncSub').textContent = 'ลงชีต IN_Car';
      $('quickExpTitle').textContent = 'เพิ่มรายจ่าย';
      $('quickExpSub').textContent = 'ลงชีต EX_Car';
      $('quickOcrTitle').textContent = 'สแกนรูปสมุดรายรับ (AI OCR)';
      $('quickOcrSub').textContent = 'อ่านตารางรายสัปดาห์จาก LINE ลง IN_Car';
    }

    renderAll();
  }

  function setFormBusiness(biz) {
    state.formBusiness = biz === 'palm' ? 'palm' : 'carcare';
    document.querySelectorAll('#formBizSwitch .form-biz-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.formBiz === state.formBusiness);
    });
    setFormType(state.formType);
  }

  function setOcrMode(mode) {
    state.ocrMode = mode === 'palm' ? 'palm' : 'carcare';
    document.querySelectorAll('#ocrModeTabs .ocr-mode-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.ocrMode === state.ocrMode);
    });
    $('ocrCarcareWrap').classList.toggle('hidden', state.ocrMode !== 'carcare');
    $('ocrPalmWrap').classList.toggle('hidden', state.ocrMode !== 'palm');
  }

  async function handlePalmImagesSelected(fileList) {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;
    setLoading(true, `กำลังเตรียมรูปใบชั่งปาล์ม ${files.length} รูป...`);
    try {
      for (const f of files) {
        const compressed = await compressImageFile(f, 1600, 0.88);
        state.ocrPalmFiles.push({ ...compressed, name: f.name });
      }
      renderPalmThumbs();
      $('ocrPalmThumbsWrap').classList.remove('hidden');
      showToast(`เพิ่มรูปใบชั่งแล้วทั้งหมด ${state.ocrPalmFiles.length} รูป กด "อ่านใบชั่งปาล์มทั้งหมด" ได้เลยครับ`, 'success');
    } catch (err) {
      showToast(err.message || 'เปิดรูปไม่สำเร็จ', 'error');
    } finally {
      setLoading(false);
    }
  }

  function renderPalmThumbs() {
    $('ocrPalmThumbs').innerHTML = state.ocrPalmFiles.map((f, i) => `
      <div class="palm-thumb-item">
        <img src="${f.dataUrl}" alt="ใบชั่ง ${i + 1}" />
        <span class="palm-thumb-badge">บิลที่ ${i + 1}</span>
      </div>
    `).join('');
  }

  async function runDirectBrowserGeminiPalmOcr(apiKey, model, imageBase64, mimeType) {
    const prompt = [
      'อ่านใบชั่งน้ำหนักปาล์มทะลายจากลานเท (เช่น บ่าว-ฝน ลานเท) แม้ว่ารูปจะตะแคงข้าง:',
      '- date: วันที่ชั่งรูปแบบ YYYY-MM-DD (ค.ศ. เช่น 6/12/2026 -> 2026-12-06)',
      '- billNo: เลขที่ใบชั่ง, larn: ชื่อลานเท, weightKg: น้ำหนักสุทธิ (กก.), pricePerKg: ราคา/กก., totalAmount: จำนวนเงินสุทธิ',
      '- remark: ลายมือเพิ่มเติมบนบิล, suggestedCutFee: ค่าจ้างตัดปาล์มถ้ามีเขียนไว้บนบิล (ถ้าไม่มีใส่ 0)'
    ].join('\n');
    const schema = {
      type: 'object',
      properties: {
        date: { type: 'string' }, billNo: { type: 'string' }, larn: { type: 'string' },
        weightKg: { type: 'number' }, pricePerKg: { type: 'number' }, totalAmount: { type: 'number' },
        remark: { type: 'string' }, suggestedCutFee: { type: 'number' }
      },
      required: ['date', 'billNo', 'larn', 'weightKg', 'pricePerKg', 'totalAmount', 'remark', 'suggestedCutFee']
    };
    const res = await fetch('https://generativelanguage.googleapis.com/v1/interactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        model, store: false, generation_config: { thinking_level: 'low' },
        input: [{ type: 'image', data: imageBase64, mime_type: mimeType, resolution: 'high' }, { type: 'text', text: prompt }],
        response_format: { type: 'text', mime_type: 'application/json', schema }
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error((data.error && data.error.message) || `Gemini Error (${res.status})`);
    let out = '';
    if (Array.isArray(data.steps)) {
      out = data.steps.filter((s) => s.type === 'model_output' && Array.isArray(s.content))
        .flatMap((s) => s.content).filter((c) => c.type === 'text' && c.text).map((c) => c.text).join('');
    }
    if (!out) throw new Error('AI ไม่ได้ส่งข้อความผลลัพธ์กลับมา');
    return JSON.parse(out);
  }

  async function runPalmOcrAnalysis() {
    if (state.ocrPalmFiles.length === 0) return showToast('กรุณาเลือกรูปใบชั่งปาล์มก่อน', 'error');
    if (!isOcrReady()) {
      showToast('กรุณาตั้งค่า Gemini API Key ก่อนใช้งาน OCR', 'error');
      openSettingsModal();
      return;
    }

    const model = ($('ocrModelSelect') && $('ocrModelSelect').value) || 'gemini-3.5-flash-lite';
    setLoading(true, `AI กำลังอ่านใบชั่งปาล์ม ${state.ocrPalmFiles.length} บิล...`);
    try {
      const results = [];
      let detectedCutFee = 0;

      for (let i = 0; i < state.ocrPalmFiles.length; i++) {
        const f = state.ocrPalmFiles[i];
        setLoading(true, `กำลังอ่านบิลที่ ${i + 1} / ${state.ocrPalmFiles.length}...`);
        let parsed;
        if (state.serverOcrConfigured && isSheetsMode()) {
          const res = await apiCall({
            action: 'ocr_parse_palm',
            token: state.session.token,
            imageBase64: f.base64,
            mimeType: f.mimeType,
            model
          });
          parsed = res.result;
        } else {
          parsed = await runDirectBrowserGeminiPalmOcr(getLocalGeminiKey(), model, f.base64, f.mimeType);
        }
        const d = /^\d{4}-\d{2}-\d{2}$/.test(String(parsed.date || '')) ? String(parsed.date) : todayIso();
        results.push({
          date: d,
          billNo: String(parsed.billNo || '').trim(),
          larn: String(parsed.larn || 'บ่าว-ฝน ลานเท').trim() || 'บ่าว-ฝน ลานเท',
          weightKg: round2(Number(parsed.weightKg) || 0),
          pricePerKg: round2(Number(parsed.pricePerKg) || 0),
          totalAmount: round2(Number(parsed.totalAmount) || 0),
          remark: String(parsed.remark || '').trim()
        });
        if (Number(parsed.suggestedCutFee) > 0) {
          detectedCutFee = round2(detectedCutFee + Number(parsed.suggestedCutFee));
        }
      }

      state.ocrPalmBills = results;
      $('ocrPalmCutFee').value = detectedCutFee > 0 ? detectedCutFee : '';
      $('ocrPalmResultSection').classList.remove('hidden');
      renderPalmOcrResults();
      $('ocrPalmResultSection').scrollIntoView({ behavior: 'smooth', block: 'start' });
      showToast(`อ่านใบชั่งปาล์มครบ ${results.length} บิลเรียบร้อยแล้ว!`, 'success');
    } catch (err) {
      showToast(err.message || 'อ่านใบชั่งไม่สำเร็จ', 'error');
    } finally {
      setLoading(false);
    }
  }

  function renderPalmOcrResults() {
    const bills = state.ocrPalmBills;
    updatePalmOcrTotalsOnly();

    const box = $('ocrPalmBillsList');
    if (bills.length === 0) {
      box.innerHTML = '<div class="m-tx-empty">ไม่มีรายการบิล กด "+ เพิ่มบิลเอง" เพื่อเพิ่ม</div>';
      return;
    }

    box.innerHTML = bills.map((b, idx) => `
      <div class="ocr-item-card" data-palm-idx="${idx}">
        <div class="ocr-item-grid-top">
          <div class="ocr-mini-field ocr-date-field">
            <label>วันที่ชั่ง</label>
            <input type="date" data-palm-field="date" value="${escapeHtml(b.date)}" />
          </div>
          <div class="ocr-mini-field">
            <label>ลานเท</label>
            <input type="text" data-palm-field="larn" value="${escapeHtml(b.larn)}" />
          </div>
          <div class="ocr-mini-field">
            <label>เลขที่บิล</label>
            <input type="text" data-palm-field="billNo" value="${escapeHtml(b.billNo)}" />
          </div>
          <button type="button" class="row-action-btn delete" data-palm-del="${idx}" style="margin-top:14px;">ลบ</button>
        </div>
        <div class="ocr-item-grid-money">
          <div class="ocr-mini-field">
            <label>น้ำหนัก (กก.)</label>
            <input type="number" step="0.1" min="0" inputmode="decimal" data-palm-field="weightKg" value="${b.weightKg}" />
          </div>
          <div class="ocr-mini-field">
            <label>ราคา/กก. (บาท)</label>
            <input type="number" step="0.01" min="0" inputmode="decimal" data-palm-field="pricePerKg" value="${b.pricePerKg}" />
          </div>
          <div class="ocr-mini-field">
            <label>ยอดเงินสุทธิ (บาท)</label>
            <input type="number" step="0.01" min="0" inputmode="decimal" data-palm-field="totalAmount" value="${b.totalAmount}" />
          </div>
        </div>
        <div class="ocr-mini-field">
          <label>หมายเหตุบนบิล</label>
          <input type="text" data-palm-field="remark" value="${escapeHtml(b.remark)}" placeholder="เช่น เงินอยู่ที่แม่ / เที่ยวที่ 1" />
        </div>
      </div>
    `).join('');
  }

  function updatePalmOcrTotalsOnly() {
    const bills = state.ocrPalmBills;
    let totalKg = 0, totalAmt = 0;
    for (const b of bills) {
      totalKg = round2(totalKg + (Number(b.weightKg) || 0));
      totalAmt = round2(totalAmt + (Number(b.totalAmount) || 0));
    }
    const avgPrice = totalKg > 0 ? round2(totalAmt / totalKg) : 0;
    const cutFee = round2(parseFloat($('ocrPalmCutFee').value) || 0);

    $('ocrPalmBillCount').textContent = `${bills.length} บิล`;
    $('ocrPalmWeightTotal').textContent = `${totalKg.toLocaleString('th-TH')} กก.`;
    $('ocrPalmAvgPrice').textContent = `฿${avgPrice.toFixed(2)}`;
    $('ocrPalmGrandTotal').textContent = formatCurrency(totalAmt);

    $('ocrPalmBatchSaveBtn').disabled = bills.length === 0;
    $('ocrPalmBatchSaveBtn').textContent = bills.length
      ? `บันทึก ${bills.length} บิลลง IN_Palm (${formatCurrency(totalAmt)})${cutFee > 0 ? ` + ค่าตัด ${formatCurrency(cutFee)}` : ''}`
      : 'บันทึกบิลปาล์มทั้งหมดลงชีต IN_Palm';
  }

  async function savePalmOcrBatch() {
    if (state.ocrPalmBills.length === 0) return showToast('ไม่มีรายการบิลปาล์มสำหรับบันทึก', 'error');
    const cutFee = round2(parseFloat($('ocrPalmCutFee').value) || 0);
    const cutDetails = $('ocrPalmCutDetails').value.trim() || 'ค่าจ้างตัดปาล์ม';
    const firstDate = state.ocrPalmBills[0].date || todayIso();

    const expenseObj = cutFee > 0 ? {
      date: firstDate,
      category: 'ค่าจ้างตัดปาล์ม',
      details: cutDetails,
      amount: cutFee,
      remark: `รอบขายปาล์ม ${state.ocrPalmBills.length} บิล`
    } : null;

    if (isSheetsMode()) {
      setLoading(true, `กำลังบันทึก ${state.ocrPalmBills.length} บิลลงชีต IN_Palm...`);
      try {
        const res = await apiCall({
          action: 'batch_add_palm',
          token: state.session.token,
          bills: state.ocrPalmBills,
          expense: expenseObj
        });
        for (const tx of (res.transactions || [])) {
          applyUpsertLocal(tx);
        }
        renderAll();
        setLoading(false);
        showToast(`บันทึกข้อมูลปาล์มน้ำมัน ${res.savedCount || state.ocrPalmBills.length} รายการเรียบร้อย!`, 'success');
        clearPalmOcrWorkspace();
        setActiveBusiness('palm');
        setMobileTab('overview');
      } catch (err) {
        setLoading(false);
        if (err.code === 'UNAUTHORIZED') { logout('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่'); return; }
        showToast(err.message || 'บันทึกไม่สำเร็จ', 'error');
      }
    } else {
      for (const b of state.ocrPalmBills) {
        state.transactions.unshift({
          id: `PIN-LOCAL-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          business: 'palm', type: 'income', date: b.date, category: b.larn,
          billNo: b.billNo, larn: b.larn, weightKg: b.weightKg, pricePerKg: b.pricePerKg,
          details: (b.billNo ? `บิล #${b.billNo} • ` : '') + `${b.weightKg} กก. × ฿${b.pricePerKg.toFixed(2)}`,
          amount: b.totalAmount, remark: b.remark
        });
      }
      if (expenseObj) {
        state.transactions.unshift({
          id: `PEX-LOCAL-${Date.now()}`, business: 'palm', type: 'expense',
          date: expenseObj.date, category: expenseObj.category, details: expenseObj.details,
          amount: expenseObj.amount, remark: expenseObj.remark
        });
      }
      saveLocalTransactions(state.transactions);
      clearPalmOcrWorkspace();
      setActiveBusiness('palm');
      setMobileTab('overview');
      showToast('บันทึกข้อมูลปาล์มน้ำมัน (โหมดในเครื่อง) เรียบร้อย', 'success');
    }
  }

  function clearPalmOcrWorkspace() {
    state.ocrPalmFiles = [];
    state.ocrPalmBills = [];
    $('ocrPalmThumbs').innerHTML = '';
    $('ocrPalmThumbsWrap').classList.add('hidden');
    $('ocrPalmResultSection').classList.add('hidden');
    $('ocrPalmGalleryInput').value = '';
    $('ocrPalmCameraInput').value = '';
    $('ocrPalmCutFee').value = '';
  }

  /* ==================== Fast Local State Patchers (Zero 2nd Round-Trip) ==================== */
  function applyUpsertLocal(tx, oldId) {
    if (!tx) return;
    const biz = tx.business === 'palm' ? 'palm' : 'carcare';
    tx.business = biz;
    if (oldId && oldId !== tx.id) {
      state.transactions = state.transactions.filter((t) => t.id !== oldId);
    }
    const idx = state.transactions.findIndex((t) =>
      t.id === tx.id ||
      (biz === 'carcare' && (t.business || 'carcare') === 'carcare' && tx.type === 'income' && t.type === 'income' && t.date === tx.date)
    );
    if (idx >= 0) state.transactions[idx] = tx;
    else state.transactions.unshift(tx);
  }

  function applyDeleteLocal(id, type, deletedRowNumber, business) {
    state.transactions = state.transactions.filter((t) => t.id !== id);
    const biz = business === 'palm' ? 'palm' : 'carcare';
    // แท็บ EX_Car, IN_Palm, EX_Palm ลบทั้งแถว จึงเลื่อน rowNumber ของแถวด้านล่างขึ้น 1
    const deletesPhysicalRow = (biz === 'palm') || (biz === 'carcare' && type === 'expense');
    if (deletesPhysicalRow && deletedRowNumber) {
      const prefix = biz === 'palm' ? (type === 'income' ? 'PIN-' : 'PEX-') : 'EX-';
      for (const t of state.transactions) {
        if ((t.business || 'carcare') === biz && t.type === type && t.rowNumber > deletedRowNumber) {
          t.rowNumber -= 1;
          t.id = `${prefix}${t.rowNumber}`;
        }
      }
    }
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

    const biz = state.formBusiness;
    const isPalm = biz === 'palm';
    const isInc = state.formType === 'income';
    const date = $('txDate').value;
    const amount = parseFloat($('txAmount').value);
    let category = $('txCategory').value;
    if (category === '__custom__') category = $('txCustomCategory').value.trim();
    const details = $('txDetails').value.trim();
    const remark = $('txRemark').value.trim();
    const mergeRadio = document.querySelector('input[name="incomeMergeMode"]:checked');
    const mergeMode = mergeRadio ? mergeRadio.value : 'accumulate';

    // Palm-specific fields
    const weightKg = round2(parseFloat($('txPalmWeight').value) || 0);
    const pricePerKg = round2(parseFloat($('txPalmPriceKg').value) || 0);
    const billNo = $('txPalmBillNo').value.trim();
    const larn = $('txPalmLarn').value.trim() || 'บ่าว-ฝน ลานเท';

    if (!date) return showToast('กรุณาเลือกวันที่', 'error');
    if (isNaN(amount) || amount < 0 || ((!isInc || isPalm) && amount <= 0)) {
      return showToast('กรุณาระบุจำนวนเงินที่มากกว่า 0', 'error');
    }
    if (!isPalm && !category) return showToast('กรุณาระบุหมวดหมู่', 'error');
    if (!isInc && !details) return showToast('กรุณาระบุรายละเอียดรายจ่าย', 'error');

    const isEditing = Boolean(state.editingId);
    const cleanAmt = round2(amount);
    const prefix = isPalm ? (isInc ? 'PIN' : 'PEX') : (isInc ? 'IN' : 'EX');
    const txPayload = {
      id: isEditing ? state.editingId : `${prefix}-LOCAL-${Date.now()}`,
      business: biz,
      type: state.formType,
      date,
      category: isPalm && isInc ? larn : (category || 'ค่าจ้างตัดปาล์ม'),
      billNo: isPalm && isInc ? billNo : '',
      larn: isPalm && isInc ? larn : '',
      weightKg: isPalm && isInc ? weightKg : 0,
      pricePerKg: isPalm && isInc ? pricePerKg : 0,
      details: isPalm && isInc
        ? ((billNo ? `บิล #${billNo} • ` : '') + `${weightKg} กก. × ฿${pricePerKg.toFixed(2)}`)
        : (isInc ? `รายรับประจำวัน ${category}` : details),
      amount: cleanAmt,
      incomeCEO: !isPalm && isInc ? round2(cleanAmt * window.APP_CONFIG.INCOME_SPLIT.CEO) : 0,
      incomeManager: !isPalm && isInc ? round2(cleanAmt * window.APP_CONFIG.INCOME_SPLIT.MANAGER) : 0,
      incomeTeam: !isPalm && isInc ? round2(cleanAmt * window.APP_CONFIG.INCOME_SPLIT.TEAM) : 0,
      remark,
      mergeMode
    };

    const sheetLabel = isPalm ? (isInc ? 'IN_Palm' : 'EX_Palm') : (isInc ? 'IN_Car' : 'EX_Car');

    if (isSheetsMode()) {
      setLoading(true, isEditing ? 'กำลังบันทึกการแก้ไข...' : `กำลังบันทึกลง ${sheetLabel}...`);
      try {
        const res = await apiCall({ action: isEditing ? 'update' : 'add', token: state.session.token, transaction: txPayload });
        applyUpsertLocal(res.transaction, res.oldId || (isEditing ? state.editingId : null));
        resetTxForm();
        renderAll();
        setLoading(false);
        showToast(isEditing ? 'แก้ไขรายการเรียบร้อยแล้ว' : `บันทึกข้อมูลลง ${sheetLabel} เรียบร้อยแล้ว`, 'success');
        if (window.innerWidth <= 768) setMobileTab('overview');
      } catch (err) {
        setLoading(false);
        if (err.code === 'UNAUTHORIZED') { logout('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่'); return; }
        showToast(err.message || 'บันทึกข้อมูลไม่สำเร็จ', 'error');
      }
    } else {
      if (isEditing) {
        const idx = state.transactions.findIndex((t) => t.id === state.editingId);
        if (idx >= 0) state.transactions[idx] = txPayload;
        showToast('แก้ไขรายการเรียบร้อยแล้ว', 'success');
      } else if (!isPalm && isInc) {
        const existingIdx = state.transactions.findIndex((t) => (t.business || 'carcare') === 'carcare' && t.type === 'income' && t.date === date);
        if (existingIdx >= 0) {
          const old = state.transactions[existingIdx];
          const newAmt = mergeMode === 'accumulate' ? round2((Number(old.amount) || 0) + cleanAmt) : cleanAmt;
          state.transactions[existingIdx] = {
            ...old, category, amount: newAmt,
            incomeCEO: round2(newAmt * 0.6), incomeManager: round2(newAmt * 0.3), incomeTeam: round2(newAmt * 0.1),
            remark: mergeMode === 'accumulate' && old.remark && remark ? `${old.remark} / ${remark}` : (remark || old.remark)
          };
        } else {
          state.transactions.unshift(txPayload);
        }
        showToast('บันทึกรายรับเรียบร้อยแล้ว', 'success');
      } else {
        state.transactions.unshift(txPayload);
        showToast(`บันทึกลง ${sheetLabel} เรียบร้อยแล้ว`, 'success');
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

    const biz = tx.business === 'palm' ? 'palm' : 'carcare';
    state.editingId = tx.id;
    $('txId').value = tx.id;
    setFormBusiness(biz);
    setFormType(tx.type);

    $('txDate').value = tx.date || todayIso();
    $('txAmount').value = tx.amount;
    $('txDetails').value = tx.type === 'expense' ? (tx.details || '') : '';
    $('txRemark').value = tx.remark || '';

    if (biz === 'palm' && tx.type === 'income') {
      $('txPalmWeight').value = tx.weightKg || '';
      $('txPalmPriceKg').value = tx.pricePerKg || '';
      $('txPalmBillNo').value = tx.billNo || '';
      $('txPalmLarn').value = tx.larn || tx.category || 'บ่าว-ฝน ลานเท';
    } else {
      selectCategoryValue(tx.category);
    }

    $('typeIncomeBtn').disabled = tx.type !== 'income';
    $('typeExpenseBtn').disabled = tx.type !== 'expense';
    document.querySelectorAll('#formBizSwitch .form-biz-btn').forEach((b) => { b.disabled = b.dataset.formBiz !== biz; });

    const label = biz === 'palm'
      ? (tx.type === 'income' ? 'แก้ไขรายรับปาล์ม (IN_Palm)' : 'แก้ไขรายจ่ายปาล์ม (EX_Palm)')
      : (tx.type === 'income' ? 'แก้ไขรายรับคาร์แคร์ (IN_Car)' : 'แก้ไขรายจ่ายคาร์แคร์ (EX_Car)');
    $('formHeading').textContent = label;
    $('cancelEditBtn').classList.remove('hidden');
    updateIncomeSplitPreview();
    checkExistingIncomeForSelectedDate();
    updateSubmitBtnLabel();

    if (window.innerWidth <= 768) setMobileTab('entry');
    else $('txForm').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function resetTxForm() {
    state.editingId = null;
    $('txId').value = '';
    $('txForm').reset();
    $('txDate').value = todayIso();
    $('txPalmLarn').value = 'บ่าว-ฝน ลานเท';
    $('typeIncomeBtn').disabled = false;
    $('typeExpenseBtn').disabled = false;
    document.querySelectorAll('#formBizSwitch .form-biz-btn').forEach((b) => { b.disabled = false; });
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
      setLoading(true, 'กำลังลบรายการ...');
      try {
        const res = await apiCall({ action: 'delete', token: state.session.token, id: tx.id, type: tx.type, business: tx.business || 'carcare' });
        applyDeleteLocal(tx.id, tx.type, res.rowNumber || tx.rowNumber, res.business || tx.business || 'carcare');
        if (state.editingId === tx.id) resetTxForm();
        state.pendingDelete = null;
        renderAll();
        setLoading(false);
        showToast('ลบรายการเรียบร้อยแล้ว', 'success');
      } catch (err) {
        setLoading(false);
        state.pendingDelete = null;
        if (err.code === 'UNAUTHORIZED') {
          logout('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่');
          return;
        }
        showToast(err.message || 'ลบรายการไม่สำเร็จ', 'error');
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

  /* ==================== Filtering & Rendering ==================== */
  function getPeriodRange() {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    const fmt = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

    if (state.period === 'today') { const t = todayIso(); return { start: t, end: t, label: 'วันนี้' }; }
    if (state.period === 'this_month') return { start: fmt(new Date(y, m, 1)), end: fmt(new Date(y, m + 1, 0)), label: 'เดือนนี้' };
    if (state.period === 'last_month') return { start: fmt(new Date(y, m - 1, 1)), end: fmt(new Date(y, m, 0)), label: 'เดือนที่แล้ว' };
    if (state.period === 'half_year') return { start: fmt(new Date(y, m - 5, 1)), end: fmt(new Date(y, m + 1, 0)), label: 'รายครึ่งปี (6 เดือน)' };
    if (state.period === 'this_year') return { start: `${y}-01-01`, end: `${y}-12-31`, label: `ปี ${y + 543}` };
    if (state.period === 'custom') return { start: state.customStart || '', end: state.customEnd || '', label: 'ช่วงที่เลือก' };
    return { start: '', end: '', label: 'ทั้งหมด' };
  }

  function getBusinessTransactions() {
    if (state.activeBusiness === 'all') return state.transactions;
    return state.transactions.filter((tx) => (tx.business || 'carcare') === state.activeBusiness);
  }

  function getPeriodTransactions() {
    const { start, end } = getPeriodRange();
    return getBusinessTransactions().filter((tx) => {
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

  function renderAll() {
    state.transactions.sort((a, b) => {
      if (a.date !== b.date) return (a.date || '') < (b.date || '') ? 1 : -1;
      return (b.rowNumber || 0) - (a.rowNumber || 0);
    });

    const periodList = getPeriodTransactions();
    renderKpisAndSplit(periodList);
    renderAnnualSummary();
    renderFilterOptions(periodList);
    renderTableAndMobileCards(getFilteredTableTransactions(periodList));
    renderCharts(periodList);
    populateCategorySelectAndChips(state.formType, $('txCategory').value);
    checkExistingIncomeForSelectedDate();
  }

  function renderKpisAndSplit(list) {
    const biz = state.activeBusiness;
    let carShop = 0, carCeo = 0, carMgr = 0, carTeam = 0, carExp = 0, carIncDays = new Set(), carExpCount = 0;
    let palmInc = 0, palmExp = 0, palmKg = 0, palmBillCount = 0, palmExpCount = 0;

    for (const tx of list) {
      const amt = Number(tx.amount) || 0;
      const isPalm = (tx.business || 'carcare') === 'palm';
      if (isPalm) {
        if (tx.type === 'income') {
          palmInc += amt;
          palmKg += Number(tx.weightKg) || 0;
          palmBillCount++;
        } else {
          palmExp += amt;
          palmExpCount++;
        }
      } else {
        if (tx.type === 'income') {
          carShop += amt;
          if (tx.date) carIncDays.add(tx.date.slice(0, 10));
          carCeo += tx.incomeCEO != null ? Number(tx.incomeCEO) : round2(amt * 0.6);
          carMgr += tx.incomeManager != null ? Number(tx.incomeManager) : round2(amt * 0.3);
          carTeam += tx.incomeTeam != null ? Number(tx.incomeTeam) : round2(amt * 0.1);
        } else {
          carExp += amt;
          carExpCount++;
        }
      }
    }

    const periodLabel = getPeriodRange().label;
    const heroCard = $('ownerHeroCard');
    const heroNetEl = $('ownerNetAfter');
    const splitSection = $('splitStripSection');
    if (heroCard) {
      heroCard.classList.remove('theme-palm', 'theme-all');
      if (biz === 'palm') heroCard.classList.add('theme-palm');
      if (biz === 'all') heroCard.classList.add('theme-all');
    }
    if (splitSection) splitSection.classList.toggle('hidden', biz === 'palm');
    if ($('ownerNetPeriodBadge')) $('ownerNetPeriodBadge').textContent = periodLabel;

    let ownerBefore = 0, ownerExp = 0, ownerNet = 0;
    if (biz === 'palm') {
      ownerBefore = round2(palmInc);
      ownerExp = round2(palmExp);
      ownerNet = round2(palmInc - palmExp);
      const avgPrice = palmKg > 0 ? round2(palmInc / palmKg) : 0;

      $('ownerHeroEyebrow').textContent = 'กำไรสุทธิสวนปาล์มน้ำมัน (รายรับ 100% หักค่าใช้จ่าย)';
      $('ownerBeforeLabel').textContent = 'รายรับขายปาล์ม';
      $('ownerExpLabel').textContent = 'หัก ค่าใช้จ่าย (EX_Palm)';
      $('ownerThirdLabel').textContent = 'น้ำหนักรวม / เฉลี่ย';
      $('ownerBeforeExp').textContent = formatCurrency(ownerBefore);
      $('ownerTotalExp').textContent = '-' + formatCurrency(ownerExp);
      $('ownerNetPct').textContent = `${round2(palmKg).toLocaleString('th-TH')} กก. (฿${avgPrice.toFixed(2)})`;

      $('kpi1Label').textContent = 'รายรับขายปาล์ม';
      $('kpi1Badge').textContent = 'IN_Palm';
      $('kpiIncome').textContent = formatCurrency(palmInc);
      $('kpiIncomeCount').textContent = `${palmBillCount.toLocaleString('th-TH')} บิล / เที่ยว`;

      $('kpi2Label').textContent = 'น้ำหนักปาล์มรวม';
      $('kpi2Badge').textContent = 'กก.';
      $('kpiCeoGross').textContent = `${round2(palmKg).toLocaleString('th-TH')} กก.`;
      $('kpiDailyAvg').textContent = `ราคาเฉลี่ย ฿${avgPrice.toFixed(2)} / กก.`;

      $('kpi3Label').textContent = 'ค่าใช้จ่ายสวนปาล์ม';
      $('kpi3Badge').textContent = 'EX_Palm';
      $('kpiExpense').textContent = formatCurrency(palmExp);
      $('kpiExpenseCount').textContent = `${palmExpCount.toLocaleString('th-TH')} รายการ`;

      $('kpi4Label').textContent = 'กำไรสุทธิสวนปาล์ม';
      $('kpiNetSub').innerHTML = `รายรับหักรายจ่าย • <span id="kpiTotalCount">${list.length}</span> รายการ`;
    } else if (biz === 'all') {
      ownerBefore = round2(carCeo + palmInc);
      ownerExp = round2(carExp + palmExp);
      ownerNet = round2(ownerBefore - ownerExp);
      const carNet = round2(carCeo - carExp);
      const palmNet = round2(palmInc - palmExp);

      $('ownerHeroEyebrow').textContent = 'รายได้สุทธิรวม 2 ธุรกิจ (คาร์แคร์ 60% + ปาล์ม 100% หักค่าใช้จ่ายทั้งหมด)';
      $('ownerBeforeLabel').textContent = 'รายได้คุณรวมก่อนหัก';
      $('ownerExpLabel').textContent = 'หัก ค่าใช้จ่ายรวม 2 ธุรกิจ';
      $('ownerThirdLabel').textContent = 'คาร์แคร์ / ปาล์ม';
      $('ownerBeforeExp').textContent = formatCurrency(ownerBefore);
      $('ownerTotalExp').textContent = '-' + formatCurrency(ownerExp);
      $('ownerNetPct').textContent = `${ownerBefore > 0 ? ((ownerNet / ownerBefore) * 100).toFixed(1) : '0.0'}%`;

      $('kpi1Label').textContent = 'คาร์แคร์สุทธิ (60%-จ่าย)';
      $('kpi1Badge').textContent = 'CarCare';
      $('kpiIncome').textContent = (carNet < 0 ? '-' : '') + formatCurrency(Math.abs(carNet));
      $('kpiIncomeCount').textContent = `รับ60% ${formatCurrency(carCeo)} / จ่าย ${formatCurrency(carExp)}`;

      $('kpi2Label').textContent = 'ปาล์มสุทธิ (รับ-จ่าย)';
      $('kpi2Badge').textContent = 'Palm';
      $('kpiCeoGross').textContent = (palmNet < 0 ? '-' : '') + formatCurrency(Math.abs(palmNet));
      $('kpiDailyAvg').textContent = `รับ ${formatCurrency(palmInc)} / จ่าย ${formatCurrency(palmExp)}`;

      $('kpi3Label').textContent = 'ค่าใช้จ่ายรวมทั้ง 2 ธุรกิจ';
      $('kpi3Badge').textContent = 'EX รวม';
      $('kpiExpense').textContent = formatCurrency(ownerExp);
      $('kpiExpenseCount').textContent = `${(carExpCount + palmExpCount).toLocaleString('th-TH')} รายการ`;

      $('kpi4Label').textContent = 'รายได้สุทธิรวมของคุณ';
      $('kpiNetSub').innerHTML = `คาร์แคร์ + ปาล์ม • <span id="kpiTotalCount">${list.length}</span> รายการ`;
    } else {
      ownerBefore = round2(carCeo);
      ownerExp = round2(carExp);
      ownerNet = round2(carCeo - carExp);
      const ownerPct = carCeo > 0 ? ((ownerNet / carCeo) * 100) : (carExp > 0 ? -100 : 0);
      const dayCount = Math.max(carIncDays.size, 1);

      $('ownerHeroEyebrow').textContent = 'รายได้จริงของคุณ (CEO 60% หักค่าใช้จ่ายคาร์แคร์ทั้งหมด)';
      $('ownerBeforeLabel').textContent = 'ก่อนหัก (CEO 60%)';
      $('ownerExpLabel').textContent = 'หัก ค่าใช้จ่าย (EX_Car)';
      $('ownerThirdLabel').textContent = 'คงเหลือสุทธิ (%)';
      $('ownerBeforeExp').textContent = formatCurrency(carCeo);
      $('ownerTotalExp').textContent = '-' + formatCurrency(carExp);
      $('ownerNetPct').textContent = `${ownerPct >= 0 ? '+' : ''}${ownerPct.toFixed(1)}%`;

      $('kpi1Label').textContent = 'รายรับร้าน (100%)';
      $('kpi1Badge').textContent = 'IN_Car';
      $('kpiIncome').textContent = formatCurrency(carShop);
      $('kpiIncomeCount').textContent = `${carIncDays.size.toLocaleString('th-TH')} วัน`;

      $('kpi2Label').textContent = 'ส่วนแบ่งคุณ 60% (ก่อนหัก)';
      $('kpi2Badge').textContent = 'CEO';
      $('kpiCeoGross').textContent = formatCurrency(carCeo);
      $('kpiDailyAvg').textContent = `เฉลี่ยรับร้าน ${formatCurrency(carShop / dayCount)}/วัน`;

      $('kpi3Label').textContent = 'ค่าใช้จ่ายรวม';
      $('kpi3Badge').textContent = 'EX_Car';
      $('kpiExpense').textContent = formatCurrency(carExp);
      $('kpiExpenseCount').textContent = `${carExpCount.toLocaleString('th-TH')} รายการ`;

      $('kpi4Label').textContent = 'สุทธิของคุณ (หลังหัก)';
      $('kpiNetSub').innerHTML = `60% หักรายจ่าย • <span id="kpiTotalCount">${list.length}</span> รายการ`;
    }

    const netPct = ownerBefore > 0 ? ((ownerNet / ownerBefore) * 100) : (ownerExp > 0 ? -100 : 0);
    if (heroNetEl) {
      heroNetEl.textContent = (ownerNet < 0 ? '-' : '') + formatCurrency(Math.abs(ownerNet));
      heroNetEl.className = `owner-hero-net ${ownerNet >= 0 ? 'positive' : 'negative'}`;
    }
    const netEl = $('kpiNet');
    netEl.textContent = (ownerNet < 0 ? '-' : '') + formatCurrency(Math.abs(ownerNet));
    netEl.style.color = ownerNet > 0 ? 'var(--income)' : ownerNet < 0 ? 'var(--expense)' : 'var(--text)';

    const marginBadge = $('kpiMarginBadge');
    marginBadge.textContent = `${netPct >= 0 ? '+' : ''}${netPct.toFixed(1)}%`;
    marginBadge.className = `kpi-badge ${ownerNet > 0 ? 'badge-income' : ownerNet < 0 ? 'badge-expense' : 'badge-neutral'}`;

    $('splitCeoVal').textContent = formatCurrency(carCeo);
    $('splitMgrVal').textContent = formatCurrency(carMgr);
    $('splitTeamVal').textContent = formatCurrency(carTeam);
  }

  function renderAnnualSummary() {
    const yearSelect = $('annualYearSelect');
    const tbody = $('annualTableBody');
    if (!yearSelect || !tbody) return;

    const biz = state.activeBusiness;
    const bizTx = getBusinessTransactions();

    const yearsSet = new Set([String(new Date().getFullYear())]);
    for (const tx of state.transactions) {
      const y = String(tx.date || '').slice(0, 4);
      if (/^\d{4}$/.test(y)) yearsSet.add(y);
    }
    const years = Array.from(yearsSet).sort((a, b) => Number(b) - Number(a));
    yearSelect.innerHTML = years.map((y) => `<option value="${y}">ปี ${Number(y) + 543} (${y})</option>`).join('') +
      '<option value="all_years">สรุปเทียบทุกปี</option>';
    if (state.selectedAnnualYear !== 'all_years' && !years.includes(state.selectedAnnualYear)) {
      state.selectedAnnualYear = years[0];
    }
    yearSelect.value = state.selectedAnnualYear;

    if (biz === 'palm') {
      $('annualHeading').textContent = 'สรุปยอดสวนปาล์มทั้งปี (น้ำหนัก • รายรับ • ค่าใช้จ่าย • กำไรสุทธิ)';
      $('annKpi1Label').textContent = 'น้ำหนักปาล์มรวมทั้งปี';
      $('annKpi2Label').textContent = 'รายรับปาล์มทั้งปี';
      $('annKpi3Label').textContent = 'ค่าใช้จ่ายสวนปาล์ม';
      $('annKpi4Label').textContent = 'กำไรสุทธิสวนปาล์ม';
      $('annCol2Head').textContent = 'น้ำหนัก (กก.)';
      $('annCol3Head').textContent = 'รายรับปาล์ม';
      $('annCol4Head').textContent = 'ค่าใช้จ่าย';
      $('annCol5Head').textContent = 'กำไรสุทธิ';
    } else if (biz === 'all') {
      $('annualHeading').textContent = 'สรุปยอดรวม 2 ธุรกิจทั้งปี (คาร์แคร์ 60% + ปาล์ม 100% หักค่าใช้จ่าย)';
      $('annKpi1Label').textContent = 'คาร์แคร์สุทธิ (60%-จ่าย)';
      $('annKpi2Label').textContent = 'ปาล์มสุทธิ (รับ-จ่าย)';
      $('annKpi3Label').textContent = 'ค่าใช้จ่ายรวม 2 ธุรกิจ';
      $('annKpi4Label').textContent = 'รายได้สุทธิรวมของคุณ';
      $('annCol2Head').textContent = 'คาร์แคร์ 60%';
      $('annCol3Head').textContent = 'รายรับปาล์ม';
      $('annCol4Head').textContent = 'รายจ่ายรวม';
      $('annCol5Head').textContent = 'สุทธิรวมของคุณ';
    } else {
      $('annualHeading').textContent = 'สรุปยอดคาร์แคร์ทั้งปี (รายได้ 60% ก่อนหัก - หลังหักค่าใช้จ่าย)';
      $('annKpi1Label').textContent = 'รายรับร้านรวม (100%)';
      $('annKpi2Label').textContent = 'ของคุณ 60% (ก่อนหัก)';
      $('annKpi3Label').textContent = 'ค่าใช้จ่ายรวม (EX_Car)';
      $('annKpi4Label').textContent = 'สุทธิของคุณ (หลังหัก)';
      $('annCol2Head').textContent = 'รายรับร้าน (100%)';
      $('annCol3Head').textContent = '60% ก่อนหัก';
      $('annCol4Head').textContent = 'ค่าใช้จ่าย';
      $('annCol5Head').textContent = 'สุทธิ 60% หลังหัก';
    }

    const mNames = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    const buckets = [];

    function aggregateList(sub) {
      let cShop = 0, cCeo = 0, cExp = 0, pKg = 0, pInc = 0, pExp = 0;
      for (const tx of sub) {
        const amt = Number(tx.amount) || 0;
        if ((tx.business || 'carcare') === 'palm') {
          if (tx.type === 'income') { pInc += amt; pKg += Number(tx.weightKg) || 0; }
          else pExp += amt;
        } else {
          if (tx.type === 'income') { cShop += amt; cCeo += tx.incomeCEO != null ? Number(tx.incomeCEO) : round2(amt * 0.6); }
          else cExp += amt;
        }
      }
      return { cShop, cCeo, cExp, pKg, pInc, pExp };
    }

    if (state.selectedAnnualYear === 'all_years') {
      $('annPeriodColHead').textContent = 'ปี';
      $('annualSubtitle').textContent = 'เปรียบเทียบสรุปยอดทุกปี';
      for (const y of years) {
        const agg = aggregateList(bizTx.filter((t) => String(t.date || '').slice(0, 4) === y));
        buckets.push({ prefix: y, title: `ปี ${Number(y) + 543} (${y})`, label: `<strong>ปี ${Number(y) + 543}</strong> (${y})`, ...agg });
      }
    } else {
      const targetYear = state.selectedAnnualYear;
      $('annPeriodColHead').textContent = 'เดือน';
      $('annualSubtitle').textContent = `สรุปรายเดือนของปี ${Number(targetYear) + 543} (${targetYear})`;
      for (let i = 0; i < 12; i++) {
        const mm = String(i + 1).padStart(2, '0');
        const sub = bizTx.filter((t) => String(t.date || '').startsWith(`${targetYear}-${mm}`));
        if (sub.length === 0) continue;
        buckets.push({ prefix: `${targetYear}-${mm}`, title: `${mNames[i]} ${Number(targetYear) + 543}`, label: `<strong>${mNames[i]} ${Number(targetYear) + 543}</strong>`, ...aggregateList(sub) });
      }
    }

    let sumCShop = 0, sumCCeo = 0, sumCExp = 0, sumPKg = 0, sumPInc = 0, sumPExp = 0;
    const rowsHtml = [];
    for (const b of buckets) {
      sumCShop += b.cShop; sumCCeo += b.cCeo; sumCExp += b.cExp;
      sumPKg += b.pKg; sumPInc += b.pInc; sumPExp += b.pExp;
      let col2, col3, col4, net;
      if (biz === 'palm') {
        col2 = `${round2(b.pKg).toLocaleString('th-TH')} กก.`;
        col3 = formatCurrency(b.pInc);
        col4 = `${b.pExp > 0 ? '-' : ''}${formatCurrency(b.pExp)}`;
        net = round2(b.pInc - b.pExp);
      } else if (biz === 'all') {
        col2 = formatCurrency(b.cCeo);
        col3 = formatCurrency(b.pInc);
        const totE = round2(b.cExp + b.pExp);
        col4 = `${totE > 0 ? '-' : ''}${formatCurrency(totE)}`;
        net = round2((b.cCeo + b.pInc) - totE);
      } else {
        col2 = formatCurrency(b.cShop);
        col3 = formatCurrency(b.cCeo);
        col4 = `${b.cExp > 0 ? '-' : ''}${formatCurrency(b.cExp)}`;
        net = round2(b.cCeo - b.cExp);
      }
      rowsHtml.push(`
        <tr class="annual-clickable-row" data-drill-prefix="${escapeHtml(b.prefix)}" data-drill-title="${escapeHtml(b.title)}">
          <td>${b.label}</td>
          <td class="text-right">${col2}</td>
          <td class="text-right" style="color:#1d4ed8;font-weight:600">${col3}</td>
          <td class="text-right amount-expense" style="text-decoration:underline dotted;">${col4}</td>
          <td class="text-right amount-cell ${net >= 0 ? 'amount-income' : 'amount-expense'}">${net < 0 ? '-' : ''}${formatCurrency(Math.abs(net))}</td>
          <td class="text-center"><button type="button" class="btn-detail-pill">ดูรายการ</button></td>
        </tr>
      `);
    }

    let kpi1, kpi2, kpi3, totNet, totCol2, totCol3, totCol4;
    if (biz === 'palm') {
      kpi1 = `${round2(sumPKg).toLocaleString('th-TH')} กก.`;
      kpi2 = formatCurrency(sumPInc);
      kpi3 = '-' + formatCurrency(sumPExp);
      totNet = round2(sumPInc - sumPExp);
      totCol2 = kpi1; totCol3 = kpi2; totCol4 = `${sumPExp > 0 ? '-' : ''}${formatCurrency(sumPExp)}`;
    } else if (biz === 'all') {
      const cNet = round2(sumCCeo - sumCExp);
      const pNet = round2(sumPInc - sumPExp);
      const allExp = round2(sumCExp + sumPExp);
      kpi1 = (cNet < 0 ? '-' : '') + formatCurrency(Math.abs(cNet));
      kpi2 = (pNet < 0 ? '-' : '') + formatCurrency(Math.abs(pNet));
      kpi3 = '-' + formatCurrency(allExp);
      totNet = round2(cNet + pNet);
      totCol2 = formatCurrency(sumCCeo); totCol3 = formatCurrency(sumPInc); totCol4 = `${allExp > 0 ? '-' : ''}${formatCurrency(allExp)}`;
    } else {
      kpi1 = formatCurrency(sumCShop);
      kpi2 = formatCurrency(sumCCeo);
      kpi3 = '-' + formatCurrency(sumCExp);
      totNet = round2(sumCCeo - sumCExp);
      totCol2 = kpi1; totCol3 = kpi2; totCol4 = `${sumCExp > 0 ? '-' : ''}${formatCurrency(sumCExp)}`;
    }

    $('annShopIncome').textContent = kpi1;
    $('annCeoBefore').textContent = kpi2;
    $('annExpense').textContent = kpi3;
    const annAfterEl = $('annCeoAfter');
    annAfterEl.textContent = (totNet < 0 ? '-' : '') + formatCurrency(Math.abs(totNet));
    annAfterEl.style.color = totNet >= 0 ? 'var(--income)' : 'var(--expense)';

    if (rowsHtml.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" class="empty-cell">ยังไม่มีข้อมูลในปีที่เลือก</td></tr>';
      return;
    }

    rowsHtml.push(`
      <tr class="annual-total-row">
        <td>รวมทั้งหมด</td>
        <td class="text-right">${totCol2}</td>
        <td class="text-right" style="color:#1d4ed8">${totCol3}</td>
        <td class="text-right amount-expense">${totCol4}</td>
        <td class="text-right ${totNet >= 0 ? 'amount-income' : 'amount-expense'}">${totNet < 0 ? '-' : ''}${formatCurrency(Math.abs(totNet))}</td>
        <td></td>
      </tr>
    `);
    tbody.innerHTML = rowsHtml.join('');

    // Sync year dropdowns inside Chart filters too
    populateChartYearDropdowns(years);
  }

  /* ==================== Month Detail Drill-Down Modal ==================== */
  function openMonthDetailModal(prefix, title, defaultTab = 'expense') {
    state.monthDetailPrefix = prefix;
    state.monthDetailLabel = title;
    state.monthDetailTab = defaultTab;
    $('monthDetailTitle').textContent = `รายละเอียดรายการ • ${title}`;
    $('monthDetailTabs').querySelectorAll('.filter-tab').forEach((b) => {
      b.classList.toggle('active', b.dataset.mdTab === defaultTab);
    });
    renderMonthDetailModal();
    $('monthDetailModal').classList.remove('hidden');
  }

  function renderMonthDetailModal() {
    const prefix = state.monthDetailPrefix;
    if (!prefix) return;
    const items = getBusinessTransactions()
      .filter((tx) => String(tx.date || '').startsWith(prefix))
      .sort((a, b) => ((a.date || '') < (b.date || '') ? 1 : -1));

    const expenses = items.filter((t) => t.type === 'expense');
    const incomes = items.filter((t) => t.type === 'income');
    const expSum = round2(expenses.reduce((s, t) => s + (Number(t.amount) || 0), 0));
    const incSum = round2(incomes.reduce((s, t) => s + (Number(t.amount) || 0), 0));

    // Update tab badges with counts
    const tabs = $('monthDetailTabs').querySelectorAll('.filter-tab');
    if (tabs[0]) tabs[0].textContent = `ค่าใช้จ่าย (${expenses.length})`;
    if (tabs[1]) tabs[1].textContent = `รายรับ (${incomes.length})`;
    if (tabs[2]) tabs[2].textContent = `ทั้งหมด (${items.length})`;

    $('monthDetailSubtitle').textContent = `รายรับรวม ${formatCurrency(incSum)} • ค่าใช้จ่ายรวม ${formatCurrency(expSum)}`;
    $('monthDetailSummaryBar').textContent = state.monthDetailTab === 'expense'
      ? `แสดงค่าใช้จ่ายทั้งหมด ${expenses.length} รายการ รวม ${formatCurrency(expSum)}`
      : state.monthDetailTab === 'income'
        ? `แสดงรายรับทั้งหมด ${incomes.length} รายการ รวม ${formatCurrency(incSum)}`
        : `แสดงทั้งหมด ${items.length} รายการ (รับ ${formatCurrency(incSum)} / จ่าย ${formatCurrency(expSum)})`;

    const shown = state.monthDetailTab === 'expense' ? expenses : state.monthDetailTab === 'income' ? incomes : items;
    const box = $('monthDetailList');
    if (shown.length === 0) {
      box.innerHTML = '<div class="m-tx-empty">ไม่มีรายการในหมวดนี้</div>';
      return;
    }

    box.innerHTML = shown.map((tx) => {
      const isInc = tx.type === 'income';
      const isPalm = (tx.business || 'carcare') === 'palm';
      const pill = isPalm ? (isInc ? '🌴 รายรับปาล์ม' : '🌴 รายจ่ายปาล์ม') : (isInc ? '🚗 รายรับ' : '🚗 รายจ่าย');
      let bodyHtml;
      if (isPalm && isInc) {
        bodyHtml = `<div class="split-inline">
          ${tx.billNo ? `<span class="split-chip">บิล #${escapeHtml(tx.billNo)}</span>` : ''}
          <span class="split-chip">${Number(tx.weightKg || 0).toLocaleString('th-TH')} กก.</span>
          <span class="split-chip">฿${Number(tx.pricePerKg || 0).toFixed(2)}/กก.</span>
        </div>`;
      } else if (!isPalm && isInc) {
        const ceo = tx.incomeCEO != null ? tx.incomeCEO : round2((Number(tx.amount) || 0) * 0.6);
        bodyHtml = `<div class="split-inline"><span class="split-chip">CEO 60%: ${formatCurrency(ceo)}</span></div>`;
      } else {
        bodyHtml = `<div class="tx-desc-main">${escapeHtml(tx.details || tx.category || '-')}</div>`;
      }
      return `
        <article class="m-tx-card ${isInc ? 'is-income' : 'is-expense'}">
          <div class="m-tx-top">
            <div class="m-tx-meta">
              <span class="pill-type ${isInc ? 'pill-income' : 'pill-expense'}">${pill}</span>
              <span class="m-tx-cat">${escapeHtml(tx.category || '-')}</span>
              <span class="m-tx-date">${escapeHtml(formatThaiDate(tx.date))}</span>
            </div>
            <div class="m-tx-amount ${isInc ? 'amount-income' : 'amount-expense'}">${isInc ? '+' : '-'}${formatCurrency(tx.amount)}</div>
          </div>
          <div class="m-tx-body">${bodyHtml}</div>
          ${tx.remark ? `<div class="m-tx-remark">หมายเหตุ: ${escapeHtml(tx.remark)}</div>` : ''}
          <div class="m-tx-footer">
            <button type="button" class="row-action-btn" data-md-edit="${escapeHtml(tx.id)}">แก้ไข</button>
            <button type="button" class="row-action-btn delete" data-md-del="${escapeHtml(tx.id)}">ลบ</button>
          </div>
        </article>
      `;
    }).join('');
  }

  function renderFilterOptions(periodList) {
    const catSelect = $('filterCategory');
    const prevCat = state.filterCategory;
    const cats = Array.from(new Set(periodList.map((t) => t.category).filter(Boolean))).sort();
    catSelect.innerHTML = '<option value="all">ทุกหมวดหมู่</option>' +
      cats.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
    if (cats.includes(prevCat)) catSelect.value = prevCat;
    else { state.filterCategory = 'all'; catSelect.value = 'all'; }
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
      mobileList.innerHTML = '<div class="m-tx-empty">ยังไม่มีรายการในช่วงเวลานี้ กดปุ่ม "เพิ่ม" หรือ "สแกนรูป" ด้านล่างได้เลย</div>';
      return;
    }

    tbody.innerHTML = list.map((tx) => {
      const isInc = tx.type === 'income';
      const isPalm = (tx.business || 'carcare') === 'palm';
      const pillLabel = isPalm
        ? (isInc ? '🌴 IN_Palm • รายรับ' : '🌴 EX_Palm • รายจ่าย')
        : (isInc ? '🚗 IN_Car • รายรับ' : '🚗 EX_Car • รายจ่าย');

      let detailHtml;
      if (isPalm && isInc) {
        detailHtml = `<div class="split-inline">
          ${tx.billNo ? `<span class="split-chip">บิล #${escapeHtml(tx.billNo)}</span>` : ''}
          <span class="split-chip">${Number(tx.weightKg || 0).toLocaleString('th-TH')} กก.</span>
          <span class="split-chip">฿${Number(tx.pricePerKg || 0).toFixed(2)}/กก.</span>
        </div>`;
      } else if (!isPalm && isInc) {
        const ceo = tx.incomeCEO != null ? tx.incomeCEO : round2((Number(tx.amount) || 0) * 0.6);
        const mgr = tx.incomeManager != null ? tx.incomeManager : round2((Number(tx.amount) || 0) * 0.3);
        const team = tx.incomeTeam != null ? tx.incomeTeam : round2((Number(tx.amount) || 0) * 0.1);
        detailHtml = `<div class="split-inline"><span class="split-chip">CEO: ${formatCurrency(ceo)}</span><span class="split-chip">Mgr: ${formatCurrency(mgr)}</span><span class="split-chip">Team: ${formatCurrency(team)}</span></div>`;
      } else {
        detailHtml = `<div class="tx-desc-main">${escapeHtml(tx.details || '-')}</div>`;
      }
      return `
        <tr>
          <td style="white-space:nowrap">${escapeHtml(formatThaiDate(tx.date))}</td>
          <td><span class="pill-type ${isInc ? 'pill-income' : 'pill-expense'}">${pillLabel}</span></td>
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

    mobileList.innerHTML = list.map((tx) => {
      const isInc = tx.type === 'income';
      const isPalm = (tx.business || 'carcare') === 'palm';
      const pillLabel = isPalm ? (isInc ? '🌴 รายรับปาล์ม' : '🌴 รายจ่ายปาล์ม') : (isInc ? '🚗 รายรับ' : '🚗 รายจ่าย');
      let bodyHtml;
      if (isPalm && isInc) {
        bodyHtml = `<div class="split-inline">
          ${tx.billNo ? `<span class="split-chip">บิล #${escapeHtml(tx.billNo)}</span>` : ''}
          <span class="split-chip">${Number(tx.weightKg || 0).toLocaleString('th-TH')} กก.</span>
          <span class="split-chip">฿${Number(tx.pricePerKg || 0).toFixed(2)}/กก.</span>
        </div>`;
      } else if (!isPalm && isInc) {
        const ceo = tx.incomeCEO != null ? tx.incomeCEO : round2((Number(tx.amount) || 0) * 0.6);
        const mgr = tx.incomeManager != null ? tx.incomeManager : round2((Number(tx.amount) || 0) * 0.3);
        const team = tx.incomeTeam != null ? tx.incomeTeam : round2((Number(tx.amount) || 0) * 0.1);
        bodyHtml = `<div class="split-inline"><span class="split-chip">CEO: ${formatCurrency(ceo)}</span><span class="split-chip">Mgr: ${formatCurrency(mgr)}</span><span class="split-chip">Team: ${formatCurrency(team)}</span></div>`;
      } else {
        bodyHtml = `<div class="tx-desc-main">${escapeHtml(tx.details || '-')}</div>`;
      }
      return `
        <article class="m-tx-card ${isInc ? 'is-income' : 'is-expense'}">
          <div class="m-tx-top">
            <div class="m-tx-meta">
              <span class="pill-type ${isInc ? 'pill-income' : 'pill-expense'}">${pillLabel}</span>
              <span class="m-tx-cat">${escapeHtml(tx.category || '-')}</span>
              <span class="m-tx-date">${escapeHtml(formatThaiDate(tx.date))}</span>
            </div>
            <div class="m-tx-amount ${isInc ? 'amount-income' : 'amount-expense'}">${isInc ? '+' : '-'}${formatCurrency(tx.amount)}</div>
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

  /* ==================== Dedicated Chart Range & Grouping ==================== */
  function populateChartYearDropdowns(years) {
    const html = years.map((y) => `<option value="${y}">ปี ${Number(y) + 543} (${y})</option>`).join('');
    if ($('chartYearSelect')) {
      $('chartYearSelect').innerHTML = html;
      if (!years.includes(state.chartYear)) state.chartYear = years[0];
      $('chartYearSelect').value = state.chartYear;
    }
    if ($('chartHalfYearSelect')) {
      $('chartHalfYearSelect').innerHTML = html;
      if (!years.includes(state.chartHalfYear)) state.chartHalfYear = years[0];
      $('chartHalfYearSelect').value = state.chartHalfYear;
    }
  }

  function getChartRangeAndList(fallbackPeriodList) {
    const now = new Date();
    const fmt = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    let start = '', end = '', rangeLabel = '';

    if (state.chartPreset === 'sync') {
      const r = getPeriodRange();
      return { list: fallbackPeriodList, start: r.start, end: r.end, label: `ตามด้านบน (${r.label})` };
    }
    if (state.chartPreset === 'month') {
      const val = state.chartMonth || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      const [yy, mm] = val.split('-').map(Number);
      start = fmt(new Date(yy, mm - 1, 1));
      end = fmt(new Date(yy, mm, 0));
      rangeLabel = `รายเดือน (${formatThaiDate(start)} – ${formatThaiDate(end)})`;
    } else if (state.chartPreset === 'half_year') {
      const y = parseInt(state.chartHalfYear, 10) || now.getFullYear();
      if (state.chartHalfMode === 'h1') {
        start = `${y}-01-01`; end = `${y}-06-30`; rangeLabel = `ครึ่งปีแรก ${y + 543} (ม.ค.–มิ.ย.)`;
      } else if (state.chartHalfMode === 'h2') {
        start = `${y}-07-01`; end = `${y}-12-31`; rangeLabel = `ครึ่งปีหลัง ${y + 543} (ก.ค.–ธ.ค.)`;
      } else {
        start = fmt(new Date(now.getFullYear(), now.getMonth() - 5, 1));
        end = fmt(new Date(now.getFullYear(), now.getMonth() + 1, 0));
        rangeLabel = `6 เดือนล่าสุด (${formatThaiDate(start)} – ${formatThaiDate(end)})`;
      }
    } else if (state.chartPreset === 'year') {
      const y = parseInt(state.chartYear, 10) || now.getFullYear();
      start = `${y}-01-01`; end = `${y}-12-31`; rangeLabel = `รายปี ${y + 543} (${y})`;
    } else if (state.chartPreset === 'custom') {
      start = state.chartStart || '';
      end = state.chartEnd || '';
      rangeLabel = (start || end) ? `${start ? formatThaiDate(start) : 'เริ่มต้น'} – ${end ? formatThaiDate(end) : 'ปัจจุบัน'}` : 'กำหนดวันเริ่ม-สิ้นสุด';
    } else {
      rangeLabel = 'ทั้งหมดทุกช่วงเวลา';
    }

    const filtered = getBusinessTransactions().filter((tx) => {
      const d = String(tx.date || '').slice(0, 10);
      if (start && d < start) return false;
      if (end && d > end) return false;
      return true;
    });
    return { list: filtered, start, end, label: rangeLabel };
  }

  function renderCharts(periodList) {
    if (typeof window.Chart === 'undefined') return;

    const { list, label } = getChartRangeAndList(periodList);
    const incTotal = round2(list.filter((t) => t.type === 'income').reduce((s, t) => s + (Number(t.amount) || 0), 0));
    const expTotal = round2(list.filter((t) => t.type === 'expense').reduce((s, t) => s + (Number(t.amount) || 0), 0));
    if ($('chartRangeSummary')) {
      $('chartRangeSummary').textContent = `${label} • รับ ${formatCurrency(incTotal)} / จ่าย ${formatCurrency(expTotal)}`;
    }

    const dates = list.map((t) => String(t.date || '').slice(0, 10)).filter(Boolean).sort();
    let groupMode = state.chartGroup;
    if (groupMode === 'auto') {
      if (state.chartPreset === 'all' && dates.length > 1 && daysBetween(dates[0], dates[dates.length - 1]) > 500) {
        groupMode = 'month';
      } else if (state.chartPreset === 'half_year' || state.chartPreset === 'year' || state.period === 'half_year' || state.period === 'this_year' || state.period === 'all' || (dates.length > 1 && daysBetween(dates[0], dates[dates.length - 1]) > 45)) {
        groupMode = 'month';
      } else {
        groupMode = 'day';
      }
    }

    $('trendChartHint').textContent = groupMode === 'year' ? 'สรุปรายปี' : groupMode === 'month' ? 'สรุปรายเดือน' : 'สรุปรายวัน';

    const buckets = new Map();
    for (const tx of list) {
      const d = String(tx.date || '').slice(0, 10);
      if (!d) continue;
      const key = groupMode === 'year' ? d.slice(0, 4) : groupMode === 'month' ? d.slice(0, 7) : d;
      if (!buckets.has(key)) buckets.set(key, { income: 0, expense: 0 });
      const b = buckets.get(key);
      if (tx.type === 'income') b.income += Number(tx.amount) || 0;
      else b.expense += Number(tx.amount) || 0;
    }

    const sortedKeys = Array.from(buckets.keys()).sort();
    const mNames = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    const labels = sortedKeys.map((k) => {
      if (groupMode === 'year') return `ปี ${parseInt(k, 10) + 543}`;
      if (groupMode === 'month') {
        const [yy, mm] = k.split('-');
        return `${mNames[parseInt(mm, 10) - 1] || mm} ${(parseInt(yy, 10) + 543) % 100}`;
      }
      const [, mm, dd] = k.split('-');
      return `${parseInt(dd, 10)}/${parseInt(mm, 10)}`;
    });

    const incLabel = state.activeBusiness === 'palm' ? 'รายรับปาล์ม' : state.activeBusiness === 'all' ? 'รายรับรวม' : 'รายรับ (IN_Car)';
    const expLabel = state.activeBusiness === 'palm' ? 'รายจ่ายปาล์ม' : state.activeBusiness === 'all' ? 'รายจ่ายรวม' : 'รายจ่าย (EX_Car)';

    if (state.trendChart) state.trendChart.destroy();
    state.trendChart = new Chart($('trendChart'), {
      type: 'bar',
      data: {
        labels: labels.length ? labels : ['ไม่มีข้อมูล'],
        datasets: [
          { label: incLabel, data: labels.length ? sortedKeys.map((k) => buckets.get(k).income) : [0], backgroundColor: '#10b981', borderRadius: 6, maxBarThickness: 28 },
          { label: expLabel, data: labels.length ? sortedKeys.map((k) => buckets.get(k).expense) : [0], backgroundColor: '#f43f5e', borderRadius: 6, maxBarThickness: 28 }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'top', align: 'end' },
          tooltip: { callbacks: { label: (ctx) => `${ctx.dataset.label}: ${formatCurrency(ctx.raw)}` } }
        },
        scales: { y: { beginAtZero: true, ticks: { callback: (v) => '฿' + Number(v).toLocaleString('th-TH') } } }
      }
    });

    const emptyEl = $('categoryEmptyMsg');
    if (state.categoryChart) { state.categoryChart.destroy(); state.categoryChart = null; }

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

    if (pieValues.length === 0) { emptyEl.classList.remove('hidden'); return; }
    emptyEl.classList.add('hidden');

    state.categoryChart = new Chart($('categoryChart'), {
      type: 'doughnut',
      data: { labels: pieLabels, datasets: [{ data: pieValues, backgroundColor: pieColors, borderWidth: 2, borderColor: '#ffffff' }] },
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
    const isPalm = state.formBusiness === 'palm';

    $('typeIncomeBtn').className = `type-btn ${isInc ? 'active-income' : ''}`;
    $('typeExpenseBtn').className = `type-btn ${!isInc ? 'active-expense' : ''}`;
    $('typeIncomeBtn').textContent = isPalm ? '+ รายรับ (IN_Palm)' : '+ รายรับ (IN_Car)';
    $('typeExpenseBtn').textContent = isPalm ? '- รายจ่าย (EX_Palm)' : '- รายจ่าย (EX_Car)';

    $('txAmountLabel').textContent = isPalm
      ? (isInc ? 'จำนวนเงินสุทธิบนใบชั่ง (บาท)' : 'จำนวนเงินรายจ่ายปาล์ม (บาท)')
      : (isInc ? 'ยอดรายรับรวม (Total Income)' : 'ราคา / จำนวนเงิน (Price)');
    $('txAmount').min = (!isPalm && isInc) ? '0' : '0.01';

    $('palmIncomeFields').classList.toggle('hidden', !(isPalm && isInc));
    $('incomeSplitPreview').classList.toggle('hidden', !(!isPalm && isInc));
    $('detailsGroup').classList.toggle('hidden', isInc);
    $('txDetails').required = !isInc;
    $('txDetails').placeholder = isPalm
      ? 'เช่น จ้างตัดปาล์มรอบ ธ.ค. / ซื้อปุ๋ยสูตร 15-15-15'
      : 'เช่น น้ำยาสลายคราบ 30 ลิตร / ค่าไฟฟ้า / ค่าแรง';

    // Hide generic category chips when Palm Income is active (uses Larn field instead)
    const catWrap = $('categoryChips') ? $('categoryChips').closest('.form-group') : null;
    if (catWrap) catWrap.classList.toggle('hidden', isPalm && isInc);
    $('txCategory').required = !(isPalm && isInc);

    populateCategorySelectAndChips(state.formType);
    updateIncomeSplitPreview();
    checkExistingIncomeForSelectedDate();
    updateSubmitBtnLabel();
  }

  function populateCategorySelectAndChips(type, preferredValue) {
    const isPalm = state.formBusiness === 'palm';
    const cfgKey = isPalm ? (type === 'income' ? 'palmIncome' : 'palmExpense') : type;
    const baseList = (window.APP_CONFIG && window.APP_CONFIG.CATEGORIES[cfgKey]) || [];
    const seen = new Set(baseList);
    const dynamic = state.transactions
      .filter((t) => (t.business || 'carcare') === state.formBusiness && t.type === type && t.category && !seen.has(t.category))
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
    if (state.formBusiness === 'palm' || state.formType !== 'income' || state.editingId) { box.classList.add('hidden'); return; }
    const chosenDate = $('txDate').value;
    const existing = state.transactions.find((t) => (t.business || 'carcare') === 'carcare' && t.type === 'income' && t.date === chosenDate);
    if (!existing) { box.classList.add('hidden'); return; }
    $('existingIncomeText').textContent = `วันที่ ${formatThaiDate(chosenDate)} มียอดใน IN_Car อยู่แล้ว ${formatCurrency(existing.amount)}`;
    box.classList.remove('hidden');
  }

  function updateSubmitBtnLabel() {
    const btn = $('txSubmitBtn');
    const isInc = state.formType === 'income';
    const sheetName = state.formBusiness === 'palm'
      ? (isInc ? 'IN_Palm' : 'EX_Palm')
      : (isInc ? 'IN_Car' : 'EX_Car');
    btn.className = `btn btn-full btn-lg ${isInc ? 'btn-income' : 'btn-expense'}`;
    if (state.editingId) btn.textContent = 'บันทึกการแก้ไข';
    else btn.textContent = `บันทึก${isInc ? 'รายรับ' : 'รายจ่าย'}ลง ${sheetName}`;
  }

  /* ==================== Export & Demo Tools ==================== */
  function exportFilteredCsv() {
    const list = getFilteredTableTransactions(getPeriodTransactions());
    if (list.length === 0) return showToast('ไม่มีรายการสำหรับส่งออก', 'error');

    const headers = ['Date', 'Sheet', 'Category', 'Details', 'Amount', 'Income_CEO (60%)', 'Income_Manager (30%)', 'Income_Team (10%)', 'Remark'];
    const csvCell = (val) => `"${String(val == null ? '' : val).replace(/"/g, '""')}"`;
    const rows = list.map((tx) => {
      const isInc = tx.type === 'income';
      return [
        tx.date, isInc ? 'IN_Car' : 'EX_Car', tx.category, isInc ? '' : tx.details, tx.amount,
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
    updateBiometricUI();
    updateOcrStatusUI();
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
      const ver = Array.isArray(json.features) && json.features.includes('biometric') ? ' (รองรับลายนิ้วมือ + OCR แล้ว)' : ' (เวอร์ชันเดิม — อัปเดต Code.gs เพื่อใช้ลายนิ้วมือ/OCR บนเซิร์ฟเวอร์)';
      box.textContent = `เชื่อมต่อสำเร็จ! พบชีต "${incName}" และ "${expName}"${ver}`;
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
    updateBiometricUI();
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
    // Login & Biometric + Interactive Car Reactions
    $('loginForm').addEventListener('submit', handleLoginSubmit);
    $('loginUsername').addEventListener('focus', () => setCarStageMode('rev', 'สตาร์ทเครื่อง • กำลังกรอกชื่อผู้ใช้'));
    $('loginUsername').addEventListener('input', () => setCarStageMode('rev', 'เร่งเครื่องเบาๆ • กำลังกรอกชื่อผู้ใช้'));
    $('loginUsername').addEventListener('blur', () => {
      if (state.carMode === 'rev') setCarStageMode('idle', 'พร้อมออกตัว • 9/1 คาร์แคร์');
    });
    $('loginPassword').addEventListener('focus', () => setCarStageMode('privacy', 'โหมดส่วนตัว • กำลังกรอกรหัสผ่าน'));
    $('loginPassword').addEventListener('blur', () => {
      if (state.carMode === 'privacy') setCarStageMode('idle', 'พร้อมออกตัว • 9/1 คาร์แคร์');
    });
    $('biometricLoginBtn').addEventListener('click', () => {
      setCarStageMode('rev', 'กำลังสแกนลายนิ้วมือ...');
      loginWithBiometric();
    });
    $('enableBioBtn').addEventListener('click', enableBiometricOnThisDevice);
    $('promoEnableBioBtn').addEventListener('click', enableBiometricOnThisDevice);
    $('dismissBioPromoBtn').addEventListener('click', () => {
      localStorage.setItem(STORAGE_KEYS.BIO_PROMO_DISMISSED, '1');
      updateBiometricUI();
    });
    $('disableBioBtn').addEventListener('click', disableBiometricOnThisDevice);
    $('revokeAllBioBtn').addEventListener('click', revokeAllBiometrics);
    $('lockAppBtn').addEventListener('click', () => {
      logout('');
      showToast('ล็อกหน้าจอแล้ว แตะสแกนลายนิ้วมือเพื่อเข้าใช้งานต่อได้ทันที', 'info');
    });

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
      updateBiometricUI();
      showToast(u ? 'บันทึก URL เชื่อมต่อ Google Sheets แล้ว' : 'เปลี่ยนเป็นโหมดในเครื่องแล้ว', 'success');
    });

    // Topbar
    $('connectionPill').addEventListener('click', openSettingsModal);
    $('openSettingsBtn').addEventListener('click', openSettingsModal);
    $('syncBtn').addEventListener('click', () => loadTransactions());
    $('logoutBtn').addEventListener('click', () => logout());
    $('topbarOcrJumpBtn').addEventListener('click', () => {
      $('ocrSection').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    // Business Switcher + Entry Form Business Switcher + OCR Mode Toggle
    $('businessSwitcher').addEventListener('click', (e) => {
      const btn = e.target.closest('.biz-btn');
      if (!btn) return;
      setActiveBusiness(btn.dataset.biz);
    });
    $('formBizSwitch').addEventListener('click', (e) => {
      const btn = e.target.closest('.form-biz-btn');
      if (!btn || btn.disabled) return;
      setFormBusiness(btn.dataset.formBiz);
    });
    $('ocrModeTabs').addEventListener('click', (e) => {
      const btn = e.target.closest('.ocr-mode-btn');
      if (!btn) return;
      setOcrMode(btn.dataset.ocrMode);
    });

    // Palm Weight × Price auto-calc
    const autoCalcPalmTotal = () => {
      const kg = parseFloat($('txPalmWeight').value) || 0;
      const p = parseFloat($('txPalmPriceKg').value) || 0;
      if (kg > 0 && p > 0) $('txAmount').value = Math.round(kg * p);
    };
    $('txPalmWeight').addEventListener('input', autoCalcPalmTotal);
    $('txPalmPriceKg').addEventListener('input', autoCalcPalmTotal);

    // Palm OCR Events
    $('ocrPalmGalleryInput').addEventListener('change', (e) => handlePalmImagesSelected(e.target.files));
    $('ocrPalmCameraInput').addEventListener('change', (e) => handlePalmImagesSelected(e.target.files));
    $('runPalmOcrBtn').addEventListener('click', runPalmOcrAnalysis);
    $('clearPalmOcrBtn').addEventListener('click', clearPalmOcrWorkspace);
    $('ocrPalmCutFee').addEventListener('input', updatePalmOcrTotalsOnly);
    $('ocrPalmAddBillBtn').addEventListener('click', () => {
      state.ocrPalmBills.push({ date: todayIso(), billNo: '', larn: 'บ่าว-ฝน ลานเท', weightKg: 0, pricePerKg: 0, totalAmount: 0, remark: '' });
      renderPalmOcrResults();
    });
    $('ocrPalmBillsList').addEventListener('input', (e) => {
      const card = e.target.closest('.ocr-item-card');
      if (!card) return;
      const idx = parseInt(card.dataset.palmIdx, 10);
      const field = e.target.dataset.palmField;
      if (isNaN(idx) || !field || !state.ocrPalmBills[idx]) return;
      if (field === 'weightKg' || field === 'pricePerKg' || field === 'totalAmount') {
        state.ocrPalmBills[idx][field] = round2(parseFloat(e.target.value) || 0);
      } else {
        state.ocrPalmBills[idx][field] = e.target.value;
      }
      updatePalmOcrTotalsOnly();
    });
    $('ocrPalmBillsList').addEventListener('click', (e) => {
      const del = e.target.closest('[data-palm-del]');
      if (!del) return;
      const idx = parseInt(del.dataset.palmDel, 10);
      if (!isNaN(idx)) { state.ocrPalmBills.splice(idx, 1); renderPalmOcrResults(); }
    });
    $('ocrPalmBatchSaveBtn').addEventListener('click', savePalmOcrBatch);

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
    $('quickOcrScanBtn').addEventListener('click', () => setMobileTab('ocr'));

    // OCR Events
    $('ocrGalleryInput').addEventListener('change', (e) => handleOcrImageSelected(e.target.files[0]));
    $('ocrCameraInput').addEventListener('change', (e) => handleOcrImageSelected(e.target.files[0]));
    $('runOcrBtn').addEventListener('click', runOcrAnalysis);
    $('clearOcrBtn').addEventListener('click', clearOcrWorkspace);
    $('openOcrSettingsShortcut').addEventListener('click', openSettingsModal);
    $('saveGeminiKeyBtn').addEventListener('click', saveGeminiKeyFromSettings);
    $('clearGeminiKeyBtn').addEventListener('click', clearGeminiKeyFromSettings);
    $('ocrIncludeRemark').addEventListener('change', renderOcrResults);
    document.querySelectorAll('input[name="ocrMergeMode"]').forEach((r) => r.addEventListener('change', renderOcrResults));
    $('ocrAddRowBtn').addEventListener('click', () => {
      const lastDate = state.ocrItems.length ? state.ocrItems[state.ocrItems.length - 1].date : todayIso();
      state.ocrItems.push({ uid: `ocr-${Date.now()}`, date: lastDate, item: 'ล้างอัดฉีด', cars: 1, cash: 0, transfer: 0 });
      renderOcrResults();
    });
    $('ocrItemsList').addEventListener('input', (e) => {
      const card = e.target.closest('.ocr-item-card');
      if (!card) return;
      const idx = parseInt(card.dataset.ocrIdx, 10);
      const field = e.target.dataset.ocrField;
      if (isNaN(idx) || !field || !state.ocrItems[idx]) return;
      if (field === 'cars') state.ocrItems[idx].cars = Math.max(1, parseInt(e.target.value, 10) || 1);
      else if (field === 'cash' || field === 'transfer') state.ocrItems[idx][field] = round2(parseFloat(e.target.value) || 0);
      else state.ocrItems[idx][field] = e.target.value;

      // Update row total inline without destroying input focus
      const rowTotal = round2((Number(state.ocrItems[idx].cash) || 0) + (Number(state.ocrItems[idx].transfer) || 0));
      const totalEl = card.querySelector('.ocr-row-total');
      if (totalEl) totalEl.textContent = `รวม ${formatCurrency(rowTotal)}`;
      updateOcrSummaryOnly();
    });
    $('ocrItemsList').addEventListener('click', (e) => {
      const del = e.target.closest('[data-ocr-del]');
      if (!del) return;
      const idx = parseInt(del.dataset.ocrDel, 10);
      if (!isNaN(idx)) {
        state.ocrItems.splice(idx, 1);
        renderOcrResults();
      }
    });
    $('ocrBatchSaveBtn').addEventListener('click', saveOcrBatchToSheets);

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
    $('annualYearSelect').addEventListener('change', (e) => {
      state.selectedAnnualYear = e.target.value;
      renderAnnualSummary();
    });

    // Clickable Annual Summary Rows -> Open Month Detail Modal
    $('annualTableBody').addEventListener('click', (e) => {
      const row = e.target.closest('tr[data-drill-prefix]');
      if (!row) return;
      openMonthDetailModal(row.dataset.drillPrefix, row.dataset.drillTitle, 'expense');
    });
    $('monthDetailTabs').addEventListener('click', (e) => {
      const btn = e.target.closest('.filter-tab');
      if (!btn) return;
      state.monthDetailTab = btn.dataset.mdTab;
      $('monthDetailTabs').querySelectorAll('.filter-tab').forEach((b) => b.classList.toggle('active', b === btn));
      renderMonthDetailModal();
    });
    $('monthDetailList').addEventListener('click', (e) => {
      const editBtn = e.target.closest('[data-md-edit]');
      if (editBtn) {
        $('monthDetailModal').classList.add('hidden');
        return startEditTx(editBtn.dataset.mdEdit);
      }
      const delBtn = e.target.closest('[data-md-del]');
      if (delBtn) {
        $('monthDetailModal').classList.add('hidden');
        return openDeleteModal(delBtn.dataset.mdDel);
      }
    });

    // Dedicated Chart Time Range & Grouping Events
    $('chartPresetTabs').addEventListener('click', (e) => {
      const btn = e.target.closest('.chart-preset-btn');
      if (!btn) return;
      state.chartPreset = btn.dataset.chartPreset;
      $('chartPresetTabs').querySelectorAll('.chart-preset-btn').forEach((b) => b.classList.toggle('active', b === btn));
      $('chartCustomControls').classList.toggle('hidden', state.chartPreset !== 'custom');
      $('chartMonthPickerWrap').classList.toggle('hidden', state.chartPreset !== 'month');
      $('chartHalfYearWrap').classList.toggle('hidden', state.chartPreset !== 'half_year');
      $('chartYearPickerWrap').classList.toggle('hidden', state.chartPreset !== 'year');
      renderCharts(getPeriodTransactions());
    });
    $('chartGroupToggle').addEventListener('click', (e) => {
      const btn = e.target.closest('.mini-toggle-btn');
      if (!btn) return;
      state.chartGroup = btn.dataset.chartGroup;
      $('chartGroupToggle').querySelectorAll('.mini-toggle-btn').forEach((b) => b.classList.toggle('active', b === btn));
      renderCharts(getPeriodTransactions());
    });
    $('chartStartDate').addEventListener('change', (e) => { state.chartStart = e.target.value; renderCharts(getPeriodTransactions()); });
    $('chartEndDate').addEventListener('change', (e) => { state.chartEnd = e.target.value; renderCharts(getPeriodTransactions()); });
    $('chartMonthInput').addEventListener('change', (e) => { state.chartMonth = e.target.value; renderCharts(getPeriodTransactions()); });
    $('chartHalfSelect').addEventListener('change', (e) => { state.chartHalfMode = e.target.value; renderCharts(getPeriodTransactions()); });
    $('chartHalfYearSelect').addEventListener('change', (e) => { state.chartHalfYear = e.target.value; renderCharts(getPeriodTransactions()); });
    $('chartYearSelect').addEventListener('change', (e) => { state.chartYear = e.target.value; renderCharts(getPeriodTransactions()); });

    // Prevent Chrome Password Manager from autofilling "admin" into #searchInput
    const unlockSearch = () => $('searchInput').removeAttribute('readonly');
    $('searchInput').addEventListener('focus', unlockSearch);
    $('searchInput').addEventListener('pointerdown', unlockSearch);
    $('resetFilterBtn').addEventListener('click', () => {
      state.search = '';
      state.filterCategory = 'all';
      $('searchInput').value = '';
      $('filterCategory').value = 'all';
      $('resetFilterBtn').classList.add('hidden');
      renderTableAndMobileCards(getFilteredTableTransactions(getPeriodTransactions()));
    });

    // 120-Minute Idle Auto-Logout Activity Tracking (like Banking Apps)
    const onUserActivity = () => { if (state.session) touchActivity(false); };
    ['pointerdown', 'keydown', 'touchstart', 'click', 'scroll'].forEach((evt) => {
      window.addEventListener(evt, onUserActivity, { passive: true });
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') checkIdleAndExpire();
    });

    // Entry Form
    $('typeIncomeBtn').addEventListener('click', () => setFormType('income'));
    $('typeExpenseBtn').addEventListener('click', () => setFormType('expense'));
    $('txAmount').addEventListener('input', updateIncomeSplitPreview);
    $('txDate').addEventListener('change', checkExistingIncomeForSelectedDate);

    $('quickAmountChips').addEventListener('click', (e) => {
      const chip = e.target.closest('.amt-chip');
      if (!chip) return;
      const act = chip.dataset.add;
      if (act === 'clear') $('txAmount').value = '';
      else $('txAmount').value = round2((parseFloat($('txAmount').value) || 0) + parseFloat(act));
      updateIncomeSplitPreview();
    });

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

    // History Filters & Actions
    $('filterTypeTabs').addEventListener('click', (e) => {
      const btn = e.target.closest('.filter-tab');
      if (!btn) return;
      state.filterType = btn.dataset.filterType;
      $('filterTypeTabs').querySelectorAll('.filter-tab').forEach((b) => b.classList.toggle('active', b === btn));
      renderTableAndMobileCards(getFilteredTableTransactions(getPeriodTransactions()));
    });
    $('searchInput').addEventListener('input', (e) => {
      state.search = e.target.value;
      $('resetFilterBtn').classList.toggle('hidden', !state.search);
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
      if (isSheetsMode()) { showToast('การนำเข้า JSON ใช้ได้เฉพาะโหมดในเครื่อง', 'error'); e.target.value = ''; return; }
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
      if (!isSheetsMode()) { state.transactions = []; renderAll(); }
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

  function updateOcrSummaryOnly() {
    let totalCars = 0, totalCash = 0, totalTransfer = 0;
    for (const r of state.ocrItems) {
      totalCars += Math.max(1, parseInt(r.cars, 10) || 1);
      totalCash = round2(totalCash + (Number(r.cash) || 0));
      totalTransfer = round2(totalTransfer + (Number(r.transfer) || 0));
    }
    const grandTotal = round2(totalCash + totalTransfer);

    $('ocrTotalCars').textContent = `${totalCars.toLocaleString('th-TH')} คัน`;
    $('ocrTotalCash').textContent = formatCurrency(totalCash);
    $('ocrTotalTransfer').textContent = formatCurrency(totalTransfer);
    $('ocrGrandTotal').textContent = formatCurrency(grandTotal);

    const banner = $('ocrVerifyBanner');
    const w = state.ocrWritten;
    if (w.grand > 0) {
      const diff = round2(grandTotal - w.grand);
      if (Math.abs(diff) < 0.01) {
        banner.className = 'ocr-verify-banner ok';
        banner.textContent = `ยอดตรงกับในสมุดเป๊ะ! รวม ${formatCurrency(grandTotal)} (สมุดเขียน = ${formatCurrency(w.grand)})`;
      } else {
        banner.className = 'ocr-verify-banner warn';
        banner.textContent = `ยอดที่อ่านได้ (${formatCurrency(grandTotal)}) ต่างจากยอดท้ายสมุด (${formatCurrency(w.grand)}) อยู่ ${formatCurrency(Math.abs(diff))}`;
      }
    }

    const dailyGroups = buildOcrDailyGroups();
    const dailyBox = $('ocrDailySummaryList');
    $('ocrBatchSaveBtn').disabled = dailyGroups.length === 0;
    $('ocrBatchSaveBtn').textContent = dailyGroups.length
      ? `บันทึกทั้งหมดลงชีต IN_Car (${dailyGroups.length} วัน • รวม ${formatCurrency(grandTotal)})`
      : 'บันทึกทั้งหมดลงชีต IN_Car';

    dailyBox.innerHTML = dailyGroups.map((g) => {
      const existing = state.transactions.find((t) => t.type === 'income' && t.date === g.date);
      const ceo = round2(g.total * 0.6);
      const mgr = round2(g.total * 0.3);
      const team = round2(g.total * 0.1);
      return `
        <div class="ocr-day-card">
          <div class="ocr-day-top">
            <div>
              <strong>${escapeHtml(formatThaiDate(g.date))}</strong>
              <span class="m-tx-cat" style="margin-left:6px;">${g.cars} คัน • สด ${formatCurrency(g.cash)} / โอน ${formatCurrency(g.transfer)}</span>
            </div>
            <div class="ocr-day-amount">+${formatCurrency(g.total)}</div>
          </div>
          <div class="split-inline">
            <span class="split-chip">CEO 60%: ${formatCurrency(ceo)}</span>
            <span class="split-chip">Mgr 30%: ${formatCurrency(mgr)}</span>
            <span class="split-chip">Team 10%: ${formatCurrency(team)}</span>
          </div>
          ${g.remark ? `<div class="m-tx-remark">Remark: ${escapeHtml(g.remark)}</div>` : ''}
          ${existing ? `<div class="ocr-day-warn">วันเดิมใน IN_Car มียอดอยู่แล้ว ${formatCurrency(existing.amount)}</div>` : ''}
        </div>
      `;
    }).join('');
  }

  async function init() {
    const cfg = window.APP_CONFIG;
    $('loginAppName').textContent = cfg.APP_NAME;
    $('loginAppSubtitle').textContent = cfg.APP_SUBTITLE;
    $('topbarAppName').textContent = cfg.APP_NAME;

    $('openIncomeSheetLink').href = cfg.SHEETS.INCOME_URL;
    $('openExpenseSheetLink').href = cfg.SHEETS.EXPENSE_URL;
    $('modalIncomeSheetLink').href = cfg.SHEETS.INCOME_URL;
    $('modalExpenseSheetLink').href = cfg.SHEETS.EXPENSE_URL;
    if ($('modalPalmIncomeSheetLink')) $('modalPalmIncomeSheetLink').href = cfg.SHEETS.PALM_INCOME_URL;
    if ($('modalPalmExpenseSheetLink')) $('modalPalmExpenseSheetLink').href = cfg.SHEETS.PALM_EXPENSE_URL;

    state.apiUrl = getEffectiveApiUrl();
    state.bioData = loadBiometricData();
    $('loginApiUrlInput').value = state.apiUrl;
    $('txDate').value = todayIso();

    const savedModel = localStorage.getItem(STORAGE_KEYS.OCR_MODEL);
    if (savedModel && $('ocrModelSelect')) $('ocrModelSelect').value = savedModel;

    setFormType('income');
    bindEvents();
    updateConnectionIndicators();
    await checkBiometricSupport();

    const savedSession = loadSavedSession();
    const expectedMode = isSheetsMode() ? 'sheets' : 'local';
    if (savedSession && savedSession.mode === expectedMode) {
      state.session = savedSession;
      enterApp();
    } else {
      $('loginView').classList.remove('hidden');
      $('appView').classList.add('hidden');
      setCarStageMode('idle', 'พร้อมออกตัว • 9/1 คาร์แคร์');
      startSmokeEngine();
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
