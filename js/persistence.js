/* Custom Newsletter Creator - encrypted per-stage JSON storage in `store/`
   (store/stage-1.json .. store/stage-6.json). Uses OPFS `store` directory with
   localStorage fallback, encrypting upon save and decrypting upon load. */
window.NL = window.NL || {};

NL.persist = (function () {
  const STAGES = [1, 2, 3, 4, 5, 6];
  const STORE_DIR = 'store';
  const lsKey = n => STORE_DIR + '/stage-' + n + '.json';
  const fileName = n => 'stage-' + n + '.json';

  function clone(v) { return JSON.parse(JSON.stringify(v)); }

  function stagePayloads(state) {
    const s = clone(state);
    if (s.kit && !s.kit.remember) s.kit.apiKey = '';
    if (s.ai && !s.ai.remember) s.ai.apiKey = '';
    const m = s.meta || {};
    return {
      1: {
        stageFile: 1,
        savedAt: new Date().toISOString(),
        stage: s.stage,
        meta: { name: m.name, tagline: m.tagline, author: m.author, issue: m.issue, date: m.date },
        theme: s.theme,
        logo: s.logo,
        hero: s.hero,
        topics: s.topics
      },
      2: {
        stageFile: 2,
        savedAt: new Date().toISOString(),
        topics: s.topics,
        cta: s.cta
      },
      3: {
        stageFile: 3,
        savedAt: new Date().toISOString(),
        layout: s.layout,
        delivery: s.delivery,
        subscribers: s.subscribers,
        suppress: s.suppress
      },
      4: {
        stageFile: 4,
        savedAt: new Date().toISOString(),
        sponsors: s.sponsors,
        sponsorCfg: s.sponsorCfg
      },
      5: {
        stageFile: 5,
        savedAt: new Date().toISOString(),
        style: s.style,
        meta: {
          greetingOn: m.greetingOn, greeting: m.greeting, signoff: m.signoff, signature: m.signature,
          intro: m.intro, footer: m.footer, webUrl: m.webUrl, subscribeUrl: m.subscribeUrl, unsubscribeUrl: m.unsubscribeUrl
        }
      },
      6: {
        stageFile: 6,
        savedAt: new Date().toISOString(),
        meta: { subject: m.subject, preheader: m.preheader, fromName: m.fromName, fromEmail: m.fromEmail, address: m.address },
        kit: s.kit,
        ai: s.ai,
        webhook: s.webhook,
        social: s.social,
        history: s.history
      }
    };
  }

  async function getStoreDir(create) {
    if (!navigator.storage || typeof navigator.storage.getDirectory !== 'function') return null;
    try {
      const root = await navigator.storage.getDirectory();
      return await root.getDirectoryHandle(STORE_DIR, { create: !!create });
    } catch (e) { return null; }
  }

  async function encryptPayload(obj) {
    const json = JSON.stringify(obj, null, 2);
    if (NL.auth && typeof NL.auth.encryptText === 'function') {
      return await NL.auth.encryptText(json);
    }
    return json;
  }

  async function decryptPayload(raw) {
    const parsed = JSON.parse(raw);
    if (parsed && parsed.alg === 'AES-GCM' && parsed.ct) {
      if (!NL.auth || typeof NL.auth.decryptText !== 'function') throw new Error('Cannot decrypt store without auth.');
      const pt = await NL.auth.decryptText(parsed);
      return JSON.parse(pt);
    }
    return parsed;
  }

  async function saveStages(state) {
    const payloads = stagePayloads(state);
    const dir = await getStoreDir(true);
    let lsOk = true;
    for (const n of STAGES) {
      const encrypted = await encryptPayload(payloads[n]);
      try { localStorage.setItem(lsKey(n), encrypted); } catch (e) { lsOk = false; }
      if (dir) {
        try {
          const fh = await dir.getFileHandle(fileName(n), { create: true });
          const wr = await fh.createWritable();
          await wr.write(encrypted);
          await wr.close();
        } catch (e) { /* ignore OPFS write error, localStorage fallback already attempted */ }
      }
    }
    return lsOk || !!dir;
  }

  async function loadStages() {
    const stages = {};
    let found = false;
    const dir = await getStoreDir(false);
    for (const n of STAGES) {
      let raw = null;
      if (dir) {
        try {
          const fh = await dir.getFileHandle(fileName(n));
          const f = await fh.getFile();
          raw = await f.text();
        } catch (e) { /* not in OPFS store/ */ }
      }
      if (!raw) {
        try { raw = localStorage.getItem(lsKey(n)); } catch (e) { raw = null; }
      }
      if (raw) {
        try {
          stages[n] = await decryptPayload(raw);
          found = true;
        } catch (e) { /* ignore unreadable or locked entry */ }
      }
    }
    return { found, stages };
  }

  async function clearStages() {
    for (const n of STAGES) {
      try { localStorage.removeItem(lsKey(n)); } catch (e) { /* ignore */ }
    }
    const dir = await getStoreDir(false);
    if (dir) {
      for (const n of STAGES) {
        try { await dir.removeEntry(fileName(n)); } catch (e) { /* ignore */ }
      }
    }
  }

  function applyStages(baseState, stages, mergeFn) {
    let out = clone(baseState);
    for (const n of STAGES) {
      const p = stages[n];
      if (!p || typeof p !== 'object') continue;
      if (p.meta && typeof p.meta === 'object') out.meta = Object.assign({}, out.meta, p.meta);
      Object.keys(p).forEach(k => {
        if (k === 'stageFile' || k === 'savedAt' || k === 'meta') return;
        out[k] = mergeFn ? mergeFn(out[k], p[k]) : p[k];
      });
    }
    return out;
  }

  async function downloadStages(state, downloadFn, prefix) {
    const payloads = stagePayloads(state);
    const base = (prefix || 'newsletter') + '-';
    for (let idx = 0; idx < STAGES.length; idx++) {
      const n = STAGES[idx];
      const encrypted = await encryptPayload(payloads[n]);
      setTimeout(() => {
        downloadFn(base + fileName(n), 'application/json', encrypted);
      }, idx * 120);
    }
  }

  return { STAGES, STORE_DIR, stagePayloads, saveStages, loadStages, clearStages, applyStages, downloadStages, decryptPayload };
})();
