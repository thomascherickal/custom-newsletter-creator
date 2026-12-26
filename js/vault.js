/* Custom Newsletter Creator - encrypted vault, one folder per user, on this device only.
   Each user has a random AES-256 data key. It is stored twice: wrapped by the 8-digit PIN and by a
   random 8-digit reset PIN (PBKDF2-SHA-256). The email, PIN and reset PIN are never written down.
   Files live in IndexedDB as users/<hash of email>/<name>, or in localStorage where IndexedDB is off. */
window.NL = window.NL || {};

NL.vault = (function () {
  const ITERATIONS = 310000, DB = 'cnc-vault', LS = 'cnc-vault/';
  const PIN = /^\d{8}$/;
  let session = null; // { id, email, key, unlock }

  /* ---------- bytes ---------- */
  const rand = n => crypto.getRandomValues(new Uint8Array(n));
  function b64(buf) { const a = new Uint8Array(buf); let s = ''; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode.apply(null, a.subarray(i, i + 8192)); return btoa(s); }
  function unb64(s) { const bin = atob(s), out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; }
  function needCrypto() { if (!window.crypto || !crypto.subtle) throw new Error('This browser blocks encryption here. Open the app over https or on localhost.'); }

  /* ---------- keys ---------- */
  async function secretKey(secret, salt, iterations) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  const importKey = raw => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
  async function wrap(raw, secret) {
    const salt = rand(16), iv = rand(12), key = await secretKey(secret, salt, ITERATIONS);
    return { salt: b64(salt), iv: b64(iv), data: b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, raw)), iterations: ITERATIONS };
  }
  /* Rejects when the secret is wrong. */
  async function unwrap(w, secret) {
    const key = await secretKey(secret, unb64(w.salt), w.iterations);
    return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(w.iv) }, key, unb64(w.data)));
  }
  async function userId(email) {
    const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(email.trim().toLowerCase()));
    return Array.from(new Uint8Array(d).slice(0, 16), b => b.toString(16).padStart(2, '0')).join('');
  }
  /* Eight random digits. Bytes of 250 and over are redrawn so every digit is equally likely. */
  function randomPin() {
    let s = '';
    while (s.length < 8) s += Array.from(rand(8), b => (b < 250 ? String(b % 10) : '')).join('');
    return s.slice(0, 8);
  }
  function weakPin(pin) {
    const steps = new Set(); for (let i = 1; i < 8; i++) steps.add((+pin[i] - +pin[i - 1] + 10) % 10);
    if (steps.size === 1) return true;                                   // 11111111, 12345678, 87654321
    return /^(\d{2})\1{3}$/.test(pin) || /^(\d{4})\1$/.test(pin);        // 12121212, 20262026
  }

  /* ---------- files ---------- */
  let dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise(resolve => {
      try {
        const rq = indexedDB.open(DB, 1);
        rq.onupgradeneeded = () => rq.result.createObjectStore('files');
        rq.onsuccess = () => resolve(rq.result);
        rq.onerror = rq.onblocked = () => resolve(null);
      } catch (e) { resolve(null); }
    });
    return dbp;
  }
  async function tx(mode, fn) {
    const d = await db(); if (!d) return { off: true };
    return new Promise((resolve, reject) => {
      const t = d.transaction('files', mode), rq = fn(t.objectStore('files'));
      t.oncomplete = () => resolve({ value: rq.result });
      t.onerror = t.onabort = () => reject(t.error || new Error('Storage refused the change.'));
    });
  }
  const files = {
    async read(path) { const r = await tx('readonly', s => s.get(path)); if (!r.off) return r.value == null ? null : r.value; return localStorage.getItem(LS + path); },
    async write(path, text) { const r = await tx('readwrite', s => s.put(text, path)); if (r.off) localStorage.setItem(LS + path, text); },
    async remove(path) { const r = await tx('readwrite', s => s.delete(path)); if (r.off) localStorage.removeItem(LS + path); },
    async list(prefix) {
      const r = await tx('readonly', s => s.getAllKeys());
      const all = r.off ? Object.keys(localStorage).filter(k => k.startsWith(LS)).map(k => k.slice(LS.length)) : r.value;
      return all.filter(k => k.startsWith(prefix));
    }
  };

  /* ---------- accounts ---------- */
  const accountPath = id => 'users/' + id + '/account.json';
  const users = async () => (await files.list('users/')).filter(p => p.endsWith('/account.json')).map(p => p.split('/')[1]);
  const hasUsers = async () => (await users()).length > 0;
  function checkPin(pin) {
    /* Any 8 digits are allowed, simple ones such as 11111111 or 12345678 included (owner's choice, Dec 2026).
       weakPin() is still used so the generated reset PIN is never a simple pattern. */
    if (!PIN.test(pin)) throw new Error('Choose a PIN of exactly 8 digits.');
  }
  async function readAccount(email) {
    const id = await userId(email), text = await files.read(accountPath(id));
    if (!text) throw new Error('No user with that email on this device.');
    return { id, account: JSON.parse(text) };
  }
  async function open(id, email, raw, account) { session = { id, email: email.trim(), key: await importKey(raw), unlock: account.pin }; }
  /* The reset PIN must differ from the PIN and must not reset any other user on this device. */
  async function uniqueResetPin(id, pin) {
    for (;;) {
      const c = randomPin(); if (c === pin || weakPin(c)) continue;
      let clash = false;
      for (const other of await users()) {
        if (other === id) continue;
        const a = JSON.parse(await files.read(accountPath(other)));
        if (await unwrap(a.recovery, c).then(() => true, () => false)) clash = true;
      }
      if (!clash) return c;
    }
  }
  async function saveAccount(id, email, raw, pin) {
    const reset = await uniqueResetPin(id, pin);
    const account = { format: 'CNC-ACCOUNT-V1', pin: await wrap(raw, pin), recovery: await wrap(raw, reset) };
    await files.write(accountPath(id), JSON.stringify(account));
    await open(id, email, raw, account);
    return reset;
  }
  /* Each of these returns the new secret reset PIN, shown once. */
  async function create(email, pin) {
    needCrypto();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) throw new Error('Enter a valid email address.');
    checkPin(pin);
    const id = await userId(email);
    if (await files.read(accountPath(id))) throw new Error('That email already has a PIN on this device.');
    const reset = await saveAccount(id, email, rand(32), pin);
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* optional */ }
    return reset;
  }
  async function resetPin(email, code, pin) {
    needCrypto(); checkPin(pin);
    const { id, account } = await readAccount(email);
    const raw = await unwrap(account.recovery, String(code).replace(/\D/g, '')).catch(() => { throw new WrongSecret('That reset PIN does not match.'); });
    return saveAccount(id, email, raw, pin);
  }
  async function changePin(current, pin) {
    checkPin(pin);
    const { id, email } = need(), account = JSON.parse(await files.read(accountPath(id)));
    const raw = await unwrap(account.pin, current).catch(() => { throw new WrongSecret('Your current PIN is not right.'); });
    return saveAccount(id, email, raw, pin);
  }
  async function signIn(email, pin) {
    needCrypto();
    const { id, account } = await readAccount(email);
    const raw = await unwrap(account.pin, pin).catch(() => { throw new WrongSecret('Wrong PIN.'); });
    await open(id, email, raw, account);
  }
  async function removeUser(pin) {
    const { id } = need(), account = JSON.parse(await files.read(accountPath(id)));
    await unwrap(account.pin, pin).catch(() => { throw new WrongSecret('That PIN is not right.'); });
    for (const p of await files.list('users/' + id + '/')) await files.remove(p);
    session = null;
  }
  function WrongSecret(message) { const e = new Error(message); e.wrongSecret = true; return e; }
  function need() { if (!session) throw new Error('Sign in first.'); return session; }

  /* ---------- encrypted content ---------- */
  async function encrypt(key, text) { const iv = rand(12); return { iv: b64(iv), ct: b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(text))) }; }
  async function decrypt(key, env) { return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(env.iv) }, key, unb64(env.ct))); }
  const pathOf = name => 'users/' + need().id + '/' + name;

  async function writeJSON(name, value) { const s = need(); await files.write(pathOf(name), JSON.stringify(await encrypt(s.key, JSON.stringify(value)))); }
  /* null when the file does not exist. A damaged file throws with e.damaged set; a storage failure throws without it. */
  async function readJSON(name) {
    const s = need(), raw = await files.read(pathOf(name)); if (!raw) return null;
    try { return JSON.parse(await decrypt(s.key, JSON.parse(raw))); }
    catch (x) { const e = new Error('The saved file ' + name + ' is damaged.'); e.damaged = true; throw e; }
  }
  const removeFile = name => files.remove(pathOf(name));
  /* Erases everything this user has stored (drafts, library, ideas, keys, lists). The sign-in itself stays. */
  async function wipeUserData() { const s = need(), pre = 'users/' + s.id + '/'; for (const p of await files.list(pre)) if (p !== accountPath(s.id)) await files.remove(p); }

  /* For files that leave the app. The PIN-wrapped key travels with them so another device can open them. */
  async function seal(value) {
    const s = need();
    return JSON.stringify(Object.assign({ format: 'CNC-SEALED-V1', savedAt: new Date().toISOString(), unlock: s.unlock }, await encrypt(s.key, JSON.stringify(value))), null, 2);
  }
  const isSealed = env => !!env && env.format === 'CNC-SEALED-V1';
  async function unseal(env, askPin) {
    try { return JSON.parse(await decrypt(need().key, env)); } catch (e) { /* made by another user or device */ }
    const pin = await askPin('This file was locked with another PIN. Enter the PIN that was in use when it was saved.');
    if (!pin) throw new Error('A PIN is needed to open that file.');
    let raw; try { raw = await unwrap(env.unlock, String(pin).trim()); } catch (e) { throw new Error('That PIN did not open the file.'); }
    return JSON.parse(await decrypt(await importKey(raw), env));
  }

  return {
    create, signIn, resetPin, changePin, removeUser, hasUsers, weakPin, randomPin,
    readJSON, writeJSON, removeFile, wipeUserData, seal, unseal, isSealed, files,
    get user() { return session ? { id: session.id, email: session.email } : null; }
  };
})();
