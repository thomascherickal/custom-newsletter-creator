/* Custom Newsletter Creator - client-side login gate (PBKDF2-SHA-256)
   and AES-256-GCM encryption key management for the encrypted store/.
   Only the salt and derived auth hash are stored; the plaintext password is never stored. */
window.NL = window.NL || {};

(function () {
  const KEY = 'cnc_auth_v1';
  const ENC_KEY = 'cnc_enc_v1';
  const SALT_HEX = '2d9cc7e1bbe6093bf85533f38892a94d';
  const ENC_SALT_HEX = '7a4f19c20e8b4d63a15c9e02f384b716';
  const HASH_HEX = 'ec18f0f18cde63d3be1cb53c780b3d8fb7cb236eca91618c8441c4f30993b889';
  const ITERATIONS = 100000;
  let aesKey = null;

  function hexToBytes(hex) {
    const out = new Uint8Array(hex.length / 2);
    for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    return out;
  }

  function bytesToHex(buf) {
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
  }

  function bytesToB64(buf) {
    const bytes = new Uint8Array(buf);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function b64ToBytes(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function safeEq(a, b) {
    if (a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
  }

  async function deriveHex(password) {
    if (!window.crypto || !window.crypto.subtle) {
      throw new Error('Web Crypto is unavailable. Open this app over HTTPS or localhost.');
    }
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: hexToBytes(SALT_HEX), iterations: ITERATIONS, hash: 'SHA-256' },
      key,
      256
    );
    return bytesToHex(bits);
  }

  async function deriveAesKey(password) {
    const enc = new TextEncoder();
    const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: hexToBytes(ENC_SALT_HEX), iterations: ITERATIONS, hash: 'SHA-256' },
      base,
      { name: 'AES-GCM', length: 256 },
      true,
      ['encrypt', 'decrypt']
    );
  }

  async function loadStoredAesKey() {
    if (aesKey) return aesKey;
    if (!window.crypto || !window.crypto.subtle) return null;
    try {
      const b64 = sessionStorage.getItem(ENC_KEY) || localStorage.getItem(ENC_KEY);
      if (!b64) return null;
      aesKey = await crypto.subtle.importKey('raw', b64ToBytes(b64), { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
      return aesKey;
    } catch (e) {
      return null;
    }
  }

  async function encryptText(plaintext) {
    const k = await loadStoredAesKey();
    if (!k) throw new Error('Encryption key unavailable. Unlock the app first.');
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(String(plaintext)));
    return JSON.stringify({ v: 1, alg: 'AES-GCM', store: 'store', iv: bytesToHex(iv), ct: bytesToB64(ct) }, null, 2);
  }

  async function decryptText(raw) {
    const env = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!env || env.alg !== 'AES-GCM' || !env.iv || !env.ct) throw new Error('Invalid encrypted store envelope.');
    const k = await loadStoredAesKey();
    if (!k) throw new Error('Decryption key unavailable. Unlock the app first.');
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: hexToBytes(env.iv) }, k, b64ToBytes(env.ct));
    return new TextDecoder().decode(pt);
  }

  function isUnlocked() {
    try {
      return safeEq(sessionStorage.getItem(KEY) || '', HASH_HEX) || safeEq(localStorage.getItem(KEY) || '', HASH_HEX);
    } catch (e) {
      return false;
    }
  }

  async function unlock(remember, keyObj) {
    if (keyObj) aesKey = keyObj;
    try {
      sessionStorage.setItem(KEY, HASH_HEX);
      if (remember) localStorage.setItem(KEY, HASH_HEX);
      else localStorage.removeItem(KEY);
      if (aesKey) {
        const rawB64 = bytesToB64(await crypto.subtle.exportKey('raw', aesKey));
        sessionStorage.setItem(ENC_KEY, rawB64);
        if (remember) localStorage.setItem(ENC_KEY, rawB64);
        else localStorage.removeItem(ENC_KEY);
      }
    } catch (e) { /* storage disabled */ }
    document.body.removeAttribute('data-locked');
    const gate = document.getElementById('authGate');
    if (gate) gate.hidden = true;
    const err = document.getElementById('authErr');
    if (err) err.textContent = '';
    if (typeof NL.auth.onUnlock === 'function') NL.auth.onUnlock();
  }

  function lock() {
    aesKey = null;
    try {
      sessionStorage.removeItem(KEY);
      localStorage.removeItem(KEY);
      sessionStorage.removeItem(ENC_KEY);
      localStorage.removeItem(ENC_KEY);
    } catch (e) { /* storage disabled */ }
    document.body.setAttribute('data-locked', 'true');
    const gate = document.getElementById('authGate');
    const pass = document.getElementById('authPass');
    const err = document.getElementById('authErr');
    if (err) err.textContent = '';
    if (pass) { pass.value = ''; pass.type = 'password'; }
    const tog = document.getElementById('authToggle');
    if (tog) { tog.textContent = 'Show'; tog.setAttribute('aria-pressed', 'false'); }
    if (gate) { gate.hidden = false; }
    if (pass) setTimeout(() => pass.focus(), 0);
  }

  function init() {
    if (isUnlocked()) { loadStoredAesKey().then(() => unlock(false)); return; }
    const gate = document.getElementById('authGate');
    const form = document.getElementById('authForm');
    const pass = document.getElementById('authPass');
    const remember = document.getElementById('authRemember');
    const err = document.getElementById('authErr');
    const submit = document.getElementById('authSubmit');
    const tog = document.getElementById('authToggle');
    if (gate) gate.hidden = false;

    if (tog && pass) {
      tog.addEventListener('click', () => {
        const show = pass.type === 'password';
        pass.type = show ? 'text' : 'password';
        tog.textContent = show ? 'Hide' : 'Show';
        tog.setAttribute('aria-pressed', String(show));
        pass.focus();
      });
    }

    if (form && pass) {
      form.addEventListener('submit', async e => {
        e.preventDefault();
        const val = pass.value;
        if (!val) { if (err) err.textContent = 'Enter your password.'; pass.focus(); return; }
        if (submit) { submit.disabled = true; submit.textContent = 'Checking...'; }
        if (err) err.textContent = '';
        try {
          const derived = await deriveHex(val);
          if (safeEq(derived, HASH_HEX)) {
            const keyObj = await deriveAesKey(val);
            pass.value = '';
            await unlock(!!(remember && remember.checked), keyObj);
          } else {
            if (err) err.textContent = 'Incorrect password. Please try again.';
            pass.select();
            pass.focus();
          }
        } catch (ex) {
          if (err) err.textContent = ex.message || 'Could not verify password.';
        } finally {
          if (submit) { submit.disabled = false; submit.textContent = 'Unlock'; }
        }
      });
      setTimeout(() => pass.focus(), 0);
    }
  }

  NL.auth = { lock, isUnlocked, encryptText, decryptText, deriveAesKey };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
