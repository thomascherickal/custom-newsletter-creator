/* Custom Newsletter Creator - brings in work saved by versions before PIN sign-in:
   plain state in localStorage, and store/stage-1..6.json encrypted with the old shared password. */
window.NL = window.NL || {};

NL.legacy = (function () {
  const PLAIN = 'cnc-state-v1', KEYS = ['cnc_auth_v1', 'cnc_enc_v1'], SALT = '7a4f19c20e8b4d63a15c9e02f384b716';
  const name = n => 'stage-' + n + '.json';
  const hex = h => new Uint8Array(h.match(/../g).map(x => parseInt(x, 16)));
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const get = k => { try { return localStorage.getItem(k) || sessionStorage.getItem(k); } catch (e) { return null; } };

  async function dir() {
    try { return await (await navigator.storage.getDirectory()).getDirectoryHandle('store'); } catch (e) { return null; }
  }
  async function find() {
    const stages = {}, d = await dir();
    for (let n = 1; n <= 6; n++) {
      let raw = null;
      if (d) { try { raw = await (await (await d.getFileHandle(name(n))).getFile()).text(); } catch (e) { /* not there */ } }
      raw = raw || get('store/' + name(n));
      if (raw) stages[n] = raw;
    }
    const plain = get(PLAIN);
    return Object.keys(stages).length || plain ? { stages, plain } : null;
  }
  const isLocked = env => !!env && env.alg === 'AES-GCM' && !!env.ct && !env.format;
  async function storedKey() {
    const b = get('cnc_enc_v1'); if (!b) return null;
    try { return await crypto.subtle.importKey('raw', unb64(b), 'AES-GCM', false, ['decrypt']); } catch (e) { return null; }
  }
  async function passwordKey(password) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: hex(SALT), iterations: 100000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  }
  async function openEnvelope(env, key) {
    return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: hex(env.iv) }, key, unb64(env.ct))));
  }

  /* Moves old work into the signed-in user's vault. Returns 'none', 'done' or 'password' (old password needed).
     An old copy is deleted only after its new copy has been read back. */
  async function migrate(password) {
    const found = await find(); if (!found) return 'none';
    const key = password ? await passwordKey(password) : await storedKey();
    const opened = {}; let locked = 0;
    for (const n of Object.keys(found.stages)) {
      try { const env = JSON.parse(found.stages[n]); opened[n] = isLocked(env) ? await openEnvelope(env, key) : env; }
      catch (e) { locked++; }
    }
    const count = Object.keys(opened).length;
    if (!count && locked) return 'password';
    if (count) await NL.persist.savePayloads(opened);
    else await NL.persist.saveStages(Object.assign(NL.sampleState(), JSON.parse(found.plain)));
    const back = await NL.persist.loadStages();
    const kept = n => !!back.stages[n];
    if (count ? !Object.keys(opened).every(kept) : !kept(1)) throw new Error('The copy could not be checked, so your earlier work was left as it was.');
    await clear(count ? Object.keys(opened) : [], !locked);
    return 'done';
  }
  async function clear(ns, all) {
    const d = await dir();
    for (const n of ns) {
      try { localStorage.removeItem('store/' + name(n)); } catch (e) { /* storage off */ }
      if (d) { try { await d.removeEntry(name(n)); } catch (e) { /* not there */ } }
    }
    if (all) [PLAIN].concat(KEYS).forEach(k => { try { localStorage.removeItem(k); sessionStorage.removeItem(k); } catch (e) { /* storage off */ } });
  }
  async function openFile(env, ask) {
    const k = await storedKey();
    if (k) { try { return await openEnvelope(env, k); } catch (e) { /* ask instead */ } }
    const pw = await ask('This file is from before PIN sign-in. Enter the old app password.');
    if (!pw) throw new Error('The old password is needed to open that file.');
    try { return await openEnvelope(env, await passwordKey(pw)); } catch (e) { throw new Error('That password did not open the file.'); }
  }
  return { find, migrate, isLocked, openFile };
})();
