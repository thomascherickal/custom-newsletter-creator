/* Custom Newsletter Creator - the current draft, saved as six encrypted stage files
   (store/stage-1.json .. store/stage-6.json) in the signed-in user's vault. */
window.NL = window.NL || {};
NL.ext = NL.ext || [];

NL.persist = (function () {
  const STAGES = [1, 2, 3, 4, 5, 6];
  const fileName = n => 'stage-' + n + '.json';
  const clone = v => JSON.parse(JSON.stringify(v));

  function withoutKeys(state) {
    const s = clone(state);
    if (s.kit) s.kit.apiKey = '';
    if (s.ai) s.ai.apiKey = '';
    return s;
  }

  function stagePayloads(state) {
    const s = clone(state), m = s.meta || {}, savedAt = new Date().toISOString();
    if (s.kit && !s.kit.remember) s.kit.apiKey = '';
    if (s.ai && !s.ai.remember) s.ai.apiKey = '';
    const pick = keys => keys.reduce((o, k) => { o[k] = m[k]; return o; }, {});
    return withRest(s, {
      1: { stageFile: 1, savedAt, stage: s.stage, meta: pick(['name', 'tagline', 'author', 'issue', 'date']), theme: s.theme, logo: s.logo, hero: s.hero, topics: s.topics },
      2: { stageFile: 2, savedAt, topics: s.topics, cta: s.cta },
      3: { stageFile: 3, savedAt, layout: s.layout, delivery: s.delivery, subscribers: s.subscribers, suppress: s.suppress },
      4: { stageFile: 4, savedAt, sponsors: s.sponsors, sponsorCfg: s.sponsorCfg },
      5: { stageFile: 5, savedAt, style: s.style, previewed: s.previewed, meta: pick(['greetingOn', 'greeting', 'signoff', 'signature', 'intro', 'footer', 'webUrl', 'subscribeUrl', 'unsubscribeUrl']) },
      6: { stageFile: 6, savedAt, meta: pick(['subject', 'preheader', 'fromName', 'fromEmail', 'address']), kit: s.kit, ai: s.ai, webhook: s.webhook, social: s.social, history: s.history }
    });
  }
  /* Any field that no stage file names (a new setting, or one added by a later version) goes into stage 6,
     so it is never dropped on save. applyStages() reads it back like any other key. */
  /* Secrets are never kept this way: a field named like a key, token, secret or password must be saved on purpose. */
  const SECRET = /^(api_?)?keys?$|apikey|secret|token|passw|pin$/i;
  const scrub = v => Array.isArray(v) ? v.map(scrub) : (v && typeof v === 'object') ? Object.keys(v).reduce((o, k) => { if (!SECRET.test(k)) o[k] = scrub(v[k]); return o; }, {}) : v;
  function withRest(s, payloads) {
    const taken = new Set(['stageFile', 'savedAt']), metaTaken = new Set();
    Object.values(payloads).forEach(p => Object.keys(p).forEach(k => { taken.add(k); if (k === 'meta') Object.keys(p.meta).forEach(x => metaTaken.add(x)); }));
    Object.keys(s).forEach(k => { if (!taken.has(k) && !SECRET.test(k)) payloads[6][k] = scrub(s[k]); });
    Object.keys(s.meta || {}).forEach(k => { if (!metaTaken.has(k) && !SECRET.test(k)) payloads[6].meta[k] = scrub(s.meta[k]); });
    return payloads;
  }

  /* Saves run one after another so an older save can never finish last. */
  let queue = Promise.resolve(), written = {};
  const sig = p => { const c = Object.assign({}, p); delete c.savedAt; return JSON.stringify(c); };
  const who = () => (NL.vault.user || {}).id || '';
  function savePayloads(payloads) {
    const run = async () => { for (const n of Object.keys(payloads)) { delete written[n]; await NL.vault.writeJSON('store/' + fileName(n), payloads[n]); } };
    queue = queue.then(run, run);
    return queue;
  }
  /* Only stage files that changed since the last save are encrypted and written again, so typing in one
     field does not re-encrypt every image in the draft. The check runs inside the queue, against what is really on disk. */
  function saveStages(state) {
    const payloads = stagePayloads(state);
    const run = async () => {
      let wrote = false;
      for (const n of STAGES) {
        const key = who() + ':' + n, s = sig(payloads[n]);
        if (written[key] === s) continue;
        await NL.vault.writeJSON('store/' + fileName(n), payloads[n]);
        written[key] = s; wrote = true;
      }
      if (wrote) announce('save');
    };
    queue = queue.then(run, run);
    return queue;
  }

  /* Two tabs with the same draft would overwrite each other's stage files. Each tab says when it saves,
     and a tab that hears another tab of the same user warns once a minute. */
  const TAB = Math.random().toString(36).slice(2);
  let chan = null, warnedAt = 0;
  function channel() {
    if (chan !== null) return chan;
    try { chan = typeof BroadcastChannel === 'function' ? new BroadcastChannel('cnc-draft') : false; } catch (e) { chan = false; }
    if (chan) chan.onmessage = e => {
      const d = e.data || {};
      if (!d.user || d.user !== who() || d.tab === TAB) return;
      if (d.kind === 'save') announce('here');
      if (Date.now() - warnedAt > 60000 && NL.persist.onOtherTab) { warnedAt = Date.now(); NL.persist.onOtherTab(); }
    };
    return chan;
  }
  function announce(kind) { const c = channel(); if (c && who()) { try { c.postMessage({ kind, user: who(), tab: TAB }); } catch (e) { /* closed */ } } }

  async function loadStages() {
    const stages = {}, broken = [];
    for (const n of STAGES) {
      try { const p = await NL.vault.readJSON('store/' + fileName(n)); if (p) stages[n] = p; }
      catch (e) { if (!e.damaged) throw e; broken.push(n); }
    }
    return { found: Object.keys(stages).length > 0, stages, broken };
  }

  async function clearStages() { written = {}; for (const n of STAGES) await NL.vault.removeFile('store/' + fileName(n)); }

  function applyStages(baseState, stages, mergeFn) {
    const out = clone(baseState);
    STAGES.forEach(n => {
      const p = stages[n];
      if (!p || typeof p !== 'object') return;
      if (p.meta) out.meta = Object.assign({}, out.meta, p.meta);
      Object.keys(p).forEach(k => {
        if (k === 'stageFile' || k === 'savedAt' || k === 'meta') return;
        out[k] = mergeFn ? mergeFn(out[k], p[k]) : p[k];
      });
    });
    return out;
  }

  async function downloadStages(state, downloadFn, prefix) {
    const payloads = stagePayloads(withoutKeys(state));
    for (const n of STAGES) {
      await downloadFn((prefix || 'newsletter') + '-' + fileName(n), 'application/json', await NL.vault.seal(payloads[n]));
      await new Promise(r => setTimeout(r, 120));
    }
  }

  /* Reads any file this app has ever written: sealed, old password format, or plain JSON. */
  async function openFile(text, ask) {
    const env = JSON.parse(text);
    if (NL.vault.isSealed(env)) return NL.vault.unseal(env, ask);
    if (NL.legacy.isLocked(env)) return NL.legacy.openFile(env, ask);
    return env;
  }

  return { STAGES, withoutKeys, stagePayloads, savePayloads, saveStages, loadStages, clearStages, applyStages, downloadStages, openFile, onOtherTab: null };
})();

NL.ext.push(function (ctx) {
  NL.persist.onOtherTab = () => ctx.toast('This draft is also open in another tab or window. Changes in one can overwrite the other, so keep only one open.', true);
});
