/* Custom Newsletter Creator - the current draft, saved as six encrypted stage files
   (store/stage-1.json .. store/stage-6.json) in the signed-in user's vault. */
window.NL = window.NL || {};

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
    return {
      1: { stageFile: 1, savedAt, stage: s.stage, meta: pick(['name', 'tagline', 'author', 'issue', 'date']), theme: s.theme, logo: s.logo, hero: s.hero, topics: s.topics },
      2: { stageFile: 2, savedAt, topics: s.topics, cta: s.cta },
      3: { stageFile: 3, savedAt, layout: s.layout, delivery: s.delivery, subscribers: s.subscribers, suppress: s.suppress },
      4: { stageFile: 4, savedAt, sponsors: s.sponsors, sponsorCfg: s.sponsorCfg },
      5: { stageFile: 5, savedAt, style: s.style, previewed: s.previewed, meta: pick(['greetingOn', 'greeting', 'signoff', 'signature', 'intro', 'footer', 'webUrl', 'subscribeUrl', 'unsubscribeUrl']) },
      6: { stageFile: 6, savedAt, meta: pick(['subject', 'preheader', 'fromName', 'fromEmail', 'address']), kit: s.kit, ai: s.ai, webhook: s.webhook, social: s.social, history: s.history }
    };
  }

  /* Saves run one after another so an older save can never finish last. */
  let queue = Promise.resolve();
  function savePayloads(payloads) {
    const run = async () => { for (const n of Object.keys(payloads)) await NL.vault.writeJSON('store/' + fileName(n), payloads[n]); };
    queue = queue.then(run, run);
    return queue;
  }
  const saveStages = state => savePayloads(stagePayloads(state));

  async function loadStages() {
    const stages = {}, broken = [];
    for (const n of STAGES) {
      try { const p = await NL.vault.readJSON('store/' + fileName(n)); if (p) stages[n] = p; }
      catch (e) { if (!e.damaged) throw e; broken.push(n); }
    }
    return { found: Object.keys(stages).length > 0, stages, broken };
  }

  async function clearStages() { for (const n of STAGES) await NL.vault.removeFile('store/' + fileName(n)); }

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

  return { STAGES, withoutKeys, stagePayloads, savePayloads, saveStages, loadStages, clearStages, applyStages, downloadStages, openFile };
})();
