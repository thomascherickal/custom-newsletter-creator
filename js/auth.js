/* Custom Newsletter Creator - client-side login gate (PBKDF2-SHA-256).
   Only the salt and derived hash are stored; the plaintext password is never stored. */
window.NL = window.NL || {};

(function () {
  const KEY = 'cnc_auth_v1';
  const SALT_HEX = '2d9cc7e1bbe6093bf85533f38892a94d';
  const HASH_HEX = 'ec18f0f18cde63d3be1cb53c780b3d8fb7cb236eca91618c8441c4f30993b889';
  const ITERATIONS = 100000;

  function hexToBytes(hex) {
    const out = new Uint8Array(hex.length / 2);
    for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    return out;
  }

  function bytesToHex(buf) {
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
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

  function isUnlocked() {
    try {
      return safeEq(sessionStorage.getItem(KEY) || '', HASH_HEX) || safeEq(localStorage.getItem(KEY) || '', HASH_HEX);
    } catch (e) {
      return false;
    }
  }

  function unlock(remember) {
    try {
      sessionStorage.setItem(KEY, HASH_HEX);
      if (remember) localStorage.setItem(KEY, HASH_HEX);
      else localStorage.removeItem(KEY);
    } catch (e) { /* storage disabled */ }
    document.body.removeAttribute('data-locked');
    const gate = document.getElementById('authGate');
    if (gate) gate.hidden = true;
    const err = document.getElementById('authErr');
    if (err) err.textContent = '';
    if (typeof NL.auth.onUnlock === 'function') NL.auth.onUnlock();
  }

  function lock() {
    try {
      sessionStorage.removeItem(KEY);
      localStorage.removeItem(KEY);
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
    if (isUnlocked()) { unlock(false); return; }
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
            pass.value = '';
            unlock(!!(remember && remember.checked));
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

  NL.auth = { lock, isUnlocked };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
