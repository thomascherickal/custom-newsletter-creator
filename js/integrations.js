/* Custom Newsletter Creator - AI over API keys only, the OpenRouter model list, the local key store, Kit v4 API, webhook.
   Every AI call is an API request authorised by the user's own API key (or a local server such as Ollama).
   Nothing here uses a chat subscription, a plan allowance, a browser's built-in model or copy-and-paste into a chat app. */
window.NL = window.NL || {};

/* ---------------- Key slots: one per provider ---------------- */
/* vendor: the part before "/" in an OpenRouter model id that this provider serves directly.
   kind: how requests are shaped (openai = OpenAI-compatible chat completions). optional: a local server where the key is optional. */
NL.keySlots = [
  { id: 'openrouter', name: 'OpenRouter', base: 'https://openrouter.ai/api/v1', kind: 'openai', test: '/key', note: 'One key for every model in the list.' },
  { id: 'openai', name: 'OpenAI', base: 'https://api.openai.com/v1', kind: 'openai', vendor: 'openai' },
  { id: 'anthropic', name: 'Anthropic', base: 'https://api.anthropic.com/v1', kind: 'anthropic', vendor: 'anthropic' },
  { id: 'gemini', name: 'Google Gemini', base: 'https://generativelanguage.googleapis.com/v1beta', kind: 'gemini', vendor: 'google' },
  { id: 'mistral', name: 'Mistral', base: 'https://api.mistral.ai/v1', kind: 'openai', vendor: 'mistralai' },
  { id: 'groq', name: 'Groq', base: 'https://api.groq.com/openai/v1', kind: 'openai', note: 'Use with a Groq model ID under "Use a model from one of your keys".' },
  { id: 'xai', name: 'xAI', base: 'https://api.x.ai/v1', kind: 'openai', vendor: 'x-ai' },
  { id: 'deepseek', name: 'DeepSeek', base: 'https://api.deepseek.com/v1', kind: 'openai', vendor: 'deepseek' },
  { id: 'together', name: 'Together AI', base: 'https://api.together.xyz/v1', kind: 'openai', note: 'Use with a Together model ID under "Use a model from one of your keys".' },
  { id: 'ollama', name: 'Ollama (on your computer)', base: 'http://localhost:11434/v1', kind: 'openai', optional: true, local: true, note: 'The key is optional. Start Ollama with OLLAMA_ORIGINS set to allow this page.' },
  { id: 'lmstudio', name: 'LM Studio (on your computer)', base: 'http://localhost:1234/v1', kind: 'openai', optional: true, local: true, note: 'The key is optional. Turn on CORS in LM Studio\'s server settings.' },
  { id: 'custom', name: 'Custom OpenAI-compatible endpoint', base: '', kind: 'openai', custom: true, note: 'Any server that speaks the OpenAI chat completions API. Add its base URL and key.' }
];
NL.keySlot = id => NL.keySlots.find(s => s.id === id) || null;
/* Kept for older code and tests: every cloud provider needs a key; only local servers do not. */
NL.aiProviders = NL.keySlots.map(s => ({ id: s.id, name: s.name, base: s.base, model: '', key: !s.optional, cost: s.optional ? 'free' : 'billed' }));
NL.aiCost = {
  free: 'Runs on your own computer. Nothing is billed.',
  billed: 'Billed by the provider to your own API key. Some offer a free tier. The app itself never charges.'
};
(NL.deliveryMethods || []).forEach(d => {
  if (d.id === 'ai') Object.assign(d, { name: 'AI automation (API key)', desc: 'Hand the finished issue to an automation or agent you run with your own API key, such as an n8n workflow or your own script.' });
  if (d.id === 'kit') d.name = 'Kit (formerly ConvertKit)';
});

/* ---------------- The key store: inside the signed-in user's encrypted vault ---------------- */
/* keys.json holds { <slot id>: { key, base?, account? } }. It is never written to localStorage, the draft,
   the library, project files, backups, webhooks or hand-off files. */
NL.keys = (function () {
  const FILE = 'keys.json';
  let cache = null, owner = null;
  const who = () => (NL.vault && NL.vault.user ? NL.vault.user.id : null);
  async function load() {
    const u = who();
    if (!u) { cache = null; owner = null; return {}; }
    if (owner !== u || !cache) { cache = (await NL.vault.readJSON(FILE)) || {}; owner = u; }
    return cache;
  }
  /* What is loaded for the signed-in user, without waiting. */
  const all = () => (cache && owner && owner === who() ? cache : {});
  const get = id => all()[id] || null;
  const key = id => String((get(id) || {}).key || '');
  const has = id => !!key(id);
  async function write(next) { await NL.vault.writeJSON(FILE, next); cache = next; owner = who(); return next; }
  async function set(id, patch) {
    const next = Object.assign({}, await load());
    const e = Object.assign({}, next[id], patch);
    Object.keys(e).forEach(k => { if (e[k] === '' || e[k] == null) delete e[k]; });
    if (Object.keys(e).length) next[id] = e; else delete next[id];
    await write(next);
    return next[id] || null;
  }
  async function remove(id) { const next = Object.assign({}, await load()); delete next[id]; await write(next); }
  /* Removes key fields from a state object (or a copy of one) before it is saved or leaves the app. */
  function scrub(s) {
    if (s && s.kit && typeof s.kit === 'object') { delete s.kit.apiKey; delete s.kit.remember; }
    if (s && s.ai && typeof s.ai === 'object') { delete s.ai.apiKey; delete s.ai.remember; delete s.ai.base; }
    return s;
  }
  /* Moves keys saved by older versions (state.kit.apiKey, state.ai.apiKey) into the vault, then removes them from the state. */
  async function absorb(s) {
    const moves = {}, ai = (s && s.ai) || {}, kit = (s && s.kit) || {};
    if (kit.apiKey) moves.kit = { key: String(kit.apiKey).trim() };
    const slot = NL.keySlot(ai.provider);
    if (slot) {
      const m = {};
      if (ai.apiKey) m.key = String(ai.apiKey).trim();
      if (ai.base && (slot.custom || (slot.local && ai.base !== slot.base))) m.base = String(ai.base).trim();
      if (Object.keys(m).length) moves[slot.id] = m;
    }
    scrub(s);
    const ids = Object.keys(moves);
    if (!ids.length || !who()) return 0;
    const next = Object.assign({}, await load());
    ids.forEach(id => { next[id] = Object.assign({}, moves[id], next[id]); });   // a key already in the vault wins
    await write(next);
    return ids.length;
  }
  const mask = k => (k ? '\u2022\u2022\u2022\u2022' + String(k).slice(-4) : '');
  /* A cheap authenticated call. Resolves with a short description, rejects with the provider's error. */
  async function test(id, entry) {
    entry = entry || get(id) || {};
    if (id === 'kit') {
      const r = await NL.kit.get({ apiKey: entry.key }, '/account'), a = r.account || {};
      return { account: a.name || (r.user && r.user.email) || '' };
    }
    const slot = NL.keySlot(id); if (!slot) throw new Error('Unknown provider.');
    const base = String(entry.base || slot.base || '').replace(/\/$/, '');
    if (!base) throw new Error('Add the base URL first.');
    if (!slot.optional && !entry.key) throw new Error('Add an API key for ' + slot.name + ' first.');
    const res = await fetch(base + (slot.test || '/models'), { headers: NL.ai.headers(slot.kind, entry.key, id) });
    const data = await NL.ai._json(res);
    if (id === 'openrouter') { const d = data.data || {}; return { info: d.label ? 'Key "' + d.label + '"' : 'Key accepted' }; }
    return { info: Array.isArray(data.data) ? data.data.length + ' models available' : (Array.isArray(data.models) ? data.models.length + ' models available' : 'Key accepted') };
  }
  return { load, all, get, key, has, set, remove, scrub, absorb, mask, test };
})();

/* New drafts never carry key fields, and start with no model chosen. */
(function () {
  const base = NL.sampleState;
  if (typeof base !== 'function') return;
  NL.sampleState = function () { const s = base.apply(this, arguments); NL.keys.scrub(s); s.ai = { provider: 'auto', model: '', via: '' }; return s; };
})();

/* ---------------- The OpenRouter model list ---------------- */
/* Fetched live from OpenRouter's public list (no key needed), cached on this device for a day, with a bundled copy
   (data/openrouter-models.json) for offline use and for hosts that block the request.
   Prices are kept as US dollars per million tokens; null means the price varies. */
NL.models = (function () {
  const LIVE = 'https://openrouter.ai/api/v1/models', BUNDLED = 'data/openrouter-models.json', CACHE = 'cnc-models-v1', DAY = 864e5;
  let mem = null;
  const perMillion = v => { if (v == null || v === '') return null; const x = Number(v); return isFinite(x) && x >= 0 ? Math.round(x * 1e10) / 1e4 : null; };
  const price = v => (v == null || v === '' || !isFinite(Number(v)) || Number(v) < 0 ? null : Number(v));
  const vendorOf = id => String(id).split('/')[0].replace(/^~/, '');
  const byVendorName = (a, b) => vendorOf(a.id).toLowerCase().localeCompare(vendorOf(b.id).toLowerCase()) || a.name.toLowerCase().localeCompare(b.name.toLowerCase());
  function compact(raw) {
    const list = Array.isArray(raw) ? raw : (raw && (raw.data || raw.models)) || [];
    return list.filter(m => m && typeof m.id === 'string' && m.id).map(m => {
      const p = m.pricing && typeof m.pricing === 'object';
      return {
        id: m.id, name: String(m.name || m.id), context_length: Number(m.context_length) || 0,
        prompt: p ? perMillion(m.pricing.prompt) : price(m.prompt), completion: p ? perMillion(m.pricing.completion) : price(m.completion)
      };
    }).sort(byVendorName);
  }
  const isFree = m => m.prompt === 0 && m.completion === 0;
  /* [{ vendor, label, models }] in vendor order. The label is the name before ":" in OpenRouter's names. */
  function group(list) {
    const out = [], at = {};
    list.forEach(m => {
      const v = vendorOf(m.id);
      if (!at[v]) { at[v] = { vendor: v, label: (String(m.name).match(/^([^:]{1,40}):\s/) || [0, v])[1], models: [] }; out.push(at[v]); }
      at[v].models.push(m);
    });
    return out.sort((a, b) => a.vendor.toLowerCase().localeCompare(b.vendor.toLowerCase()));
  }
  function search(list, q, freeOnly) {
    const w = String(q || '').toLowerCase().split(/\s+/).filter(Boolean);
    return list.filter(m => (!freeOnly || isFree(m)) && w.every(x => (m.id + ' ' + m.name).toLowerCase().includes(x)));
  }
  function readCache() { try { const c = JSON.parse(localStorage.getItem(CACHE)); return c && Array.isArray(c.models) && c.models.length ? c : null; } catch (e) { return null; } }
  function writeCache(c) { try { localStorage.setItem(CACHE, JSON.stringify(c)); } catch (e) { /* storage full or off: the bundled copy still works */ } }
  async function live() {
    const res = await fetch(LIVE, { headers: { accept: 'application/json' } });
    if (!res.ok) throw new Error('OpenRouter answered ' + res.status);
    const models = compact(await res.json());
    if (!models.length) throw new Error('OpenRouter sent an empty list');
    const c = { models, savedAt: new Date().toISOString() }; writeCache(c);
    return Object.assign({ source: 'live' }, c);
  }
  async function bundled() {
    const res = await fetch(BUNDLED);
    if (!res.ok) throw new Error('The bundled model list is missing');
    const j = await res.json();
    return { models: compact(j), savedAt: j.savedAt || '', source: 'bundled' };
  }
  /* Fresh cache first, then OpenRouter, then an older cache, then the bundled copy. refresh skips the cache. */
  async function load(opts) {
    const refresh = !!(opts && opts.refresh);
    if (!refresh) {
      if (mem && mem.models.length) return mem;
      const c = readCache();
      if (c && Date.now() - Date.parse(c.savedAt) < DAY) return (mem = Object.assign({ source: 'cache' }, c));
    }
    let why = '';
    try { return (mem = await live()); } catch (e) { why = e.message || 'blocked'; }
    const c = readCache();
    if (c) return (mem = Object.assign({ source: 'cache', error: why }, c));
    try { return (mem = Object.assign(await bundled(), { error: why })); }
    catch (e) { return { models: [], savedAt: '', source: 'none', error: why + '; ' + e.message }; }
  }
  const find = id => (mem ? mem.models.find(m => m.id === id) : null) || null;
  const current = () => mem;
  return { load, compact, group, search, isFree, vendorOf, find, current, LIVE, BUNDLED };
})();

/* ---------------- AI ---------------- */
NL.ai = {
  system: 'You are an expert newsletter editor. Write clear, warm, skimmable copy. Use plain language, short paragraphs and concrete details. ' +
    'Never invent statistics, quotes, people, events or URLs. If you are not certain a link exists, leave the link empty. Reply with JSON only when asked for JSON.',

  /* Auth headers per request shape. API keys only: a bearer key, Anthropic's x-api-key or Google's x-goog-api-key. */
  headers(kind, key, provider) {
    if (kind === 'anthropic') return { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' };
    if (kind === 'gemini') return { 'content-type': 'application/json', 'x-goog-api-key': key };
    const h = { 'content-type': 'application/json' };
    if (key) h.authorization = 'Bearer ' + key;
    if (provider === 'openrouter') { h['HTTP-Referer'] = location.origin; h['X-Title'] = 'Custom Newsletter Creator'; }
    return h;
  },

  /* OpenRouter ids are vendor/model. A direct API takes the part after the slash; Anthropic writes versions with "-" not ".". */
  directModel(provider, id) {
    const m = String(id).slice(String(id).indexOf('/') + 1);
    return provider === 'anthropic' ? m.replace(/(\d)\.(\d)/g, '$1-$2') : m;
  },

  /* Where a request goes, worked out from the chosen model and the keys on this device. Never calls anything.
     ai: { provider: 'auto' | slot id, model, via: '' | 'openrouter' }. keys: NL.keys.all(). */
  routeWith(ai, keys) {
    ai = ai || {}; keys = keys || {};
    const model = String(ai.model || '').trim(), p = ai.provider || 'auto', k = id => String((keys[id] || {}).key || '');
    if (!model) return { ok: false, reason: 'Choose a model in AI settings.' };
    if (p !== 'auto') {
      const slot = NL.keySlot(p);
      if (!slot) return { ok: false, reason: 'Choose a model in AI settings.' };
      const base = String((keys[p] || {}).base || slot.base || '').replace(/\/$/, '');
      if (!base) return { ok: false, need: p, reason: 'Add the base URL and API key for your custom endpoint in API keys.' };
      if (!slot.optional && !k(p)) return { ok: false, need: p, reason: 'Add an API key for ' + slot.name + ' in API keys.' };
      return { ok: true, provider: p, kind: slot.kind, base, key: k(p), model, label: slot.local ? 'on your computer with ' + slot.name.replace(/ \(.*\)$/, '') : 'direct to ' + slot.name };
    }
    const vendor = NL.models.vendorOf(model), direct = NL.keySlots.find(s => s.vendor && s.vendor === vendor);
    if (direct && k(direct.id) && ai.via !== 'openrouter' && model.indexOf('/') > 0 && !/^~|:/.test(model)) {
      return { ok: true, provider: direct.id, kind: direct.kind, base: direct.base, key: k(direct.id), model: NL.ai.directModel(direct.id, model), label: 'direct to ' + direct.name };
    }
    if (k('openrouter')) return { ok: true, provider: 'openrouter', kind: 'openai', base: NL.keySlot('openrouter').base, key: k('openrouter'), model, label: 'via OpenRouter' };
    return { ok: false, need: 'openrouter', reason: 'Add an API key: an OpenRouter key works for every model' + (direct ? ', or add a ' + direct.name + ' key' : '') + '.' };
  },
  async route(ai) { await NL.keys.load(); return NL.ai.routeWith(ai, NL.keys.all()); },

  /* Older drafts: the copy-and-paste mode, Chrome's built-in model and the built-in Claude option are gone. */
  normalize(ai) {
    if (!ai || typeof ai !== 'object') return { provider: 'auto', model: '', via: '' };
    const p = ai.provider;
    if (p === 'openrouter') ai.provider = 'auto';
    else if (!p || p === 'auto') ai.provider = 'auto';
    else if (!NL.keySlot(p)) { ai.provider = 'auto'; ai.model = ''; }
    if (ai.model == null) ai.model = '';
    if (ai.via == null) ai.via = '';
    delete ai.base;
    return ai;
  },

  async complete(prompt, ai) {
    const r = await NL.ai.route(ai);
    if (!r.ok) throw new Error(r.reason);
    return NL.ai.call(r, prompt);
  },

  /* One API request on a resolved route. */
  async call(r, prompt) {
    let res, data;
    const headers = NL.ai.headers(r.kind, r.key, r.provider);
    if (r.kind === 'anthropic') {
      res = await fetch(r.base + '/messages', { method: 'POST', headers, body: JSON.stringify({ model: r.model, max_tokens: 3000, system: NL.ai.system, messages: [{ role: 'user', content: prompt }] }) });
      data = await NL.ai._json(res);
      return (data.content || []).map(b => b.text || '').join('');
    }
    if (r.kind === 'gemini') {
      res = await fetch(r.base + '/models/' + encodeURIComponent(r.model) + ':generateContent', { method: 'POST', headers, body: JSON.stringify({ systemInstruction: { parts: [{ text: NL.ai.system }] }, contents: [{ role: 'user', parts: [{ text: prompt }] }] }) });
      data = await NL.ai._json(res);
      return ((data.candidates || [])[0] || { content: { parts: [] } }).content.parts.map(x => x.text || '').join('');
    }
    res = await fetch(r.base + '/chat/completions', { method: 'POST', headers, body: JSON.stringify({ model: r.model, temperature: 0.7, messages: [{ role: 'system', content: NL.ai.system }, { role: 'user', content: prompt }] }) });
    data = await NL.ai._json(res);
    return ((data.choices || [])[0] || { message: { content: '' } }).message.content;
  },

  async _json(res) {
    const text = await res.text();
    let data; try { data = JSON.parse(text); } catch (e) { data = { raw: text }; }
    if (!res.ok) {
      const msg = (data.error && (data.error.message || data.error)) || data.message || data.raw || res.statusText;
      throw new Error('Request failed (' + res.status + '): ' + String(typeof msg === 'object' ? JSON.stringify(msg) : msg).slice(0, 300));
    }
    return data;
  },

  parseJSON(text) {
    const t = String(text || '').replace(/```json|```/g, '');
    const a = t.indexOf('{'), b = t.lastIndexOf('}');
    if (a < 0 || b < a) throw new Error('The AI reply did not contain JSON.');
    return JSON.parse(t.slice(a, b + 1));
  },

  ctx(state) {
    const m = state.meta;
    return 'Newsletter: "' + m.name + '"' + (m.tagline ? ' - ' + m.tagline : '') + '. Issue ' + (m.issue || 1) + '. Sending frequency: ' + state.delivery.frequency + '.';
  },

  topicPrompt(state, t) {
    return NL.ai.ctx(state) + '\n\nWrite the "' + t.title + '" part of this issue.' +
      (t.subs.length ? '\nKeep these subdivision titles and improve or write their bodies: ' + t.subs.map(s => '"' + s.title + '"').join(', ') + '.' : '\nChoose 3 or 4 useful subdivisions (for example top story, quick hits, tool of the week, further reading).') +
      '\nEach body is 40 to 90 words. You may use **bold**, *italic*, "- " bullet lines and [text](https://url) links.' +
      '\nReturn JSON only: {"intro":"one sentence","subs":[{"title":"","body":"","link":"","linkLabel":""}]}';
  },

  issuePrompt(state) {
    const ts = state.topics.filter(t => t.include !== false);
    return NL.ai.ctx(state) + '\n\nDraft a complete issue covering these topics: ' + ts.map(t => '"' + t.title + '"' + (t.subs.length ? ' (subdivisions: ' + t.subs.map(s => s.title).join(', ') + ')' : '')).join('; ') + '.' +
      '\nWrite a short editor\'s note, then 2 to 4 subdivisions per topic, each body 40 to 90 words, markdown allowed (**bold**, "- " bullets, [text](https://url)).' +
      '\nAlso suggest a subject line (under 60 characters) and a preheader (under 90 characters).' +
      '\nReturn JSON only: {"intro":"","subject":"","preheader":"","topics":[{"title":"","intro":"","subs":[{"title":"","body":"","link":"","linkLabel":""}]}]}';
  },

  subjectPrompt(state) {
    return NL.ai.ctx(state) + '\n\nThis issue covers: ' + state.topics.filter(t => t.include !== false).map(t => t.title + ' (' + t.subs.filter(s => s.include !== false).map(s => s.title).join(', ') + ')').join('; ') +
      '\nSuggest 5 subject lines (under 60 characters, no clickbait, no all caps) each with a matching preheader under 90 characters.' +
      '\nReturn JSON only: {"options":[{"subject":"","preheader":""}]}';
  },

  polishPrompt(state) {
    return NL.ai.ctx(state) + '\n\nHere is the issue in Markdown:\n\n' + NL.toMarkdown(state) +
      '\nImprove the editor\'s note so it previews the issue in 2 to 3 sentences, and tighten the subject and preheader. Do not add facts.' +
      '\nCurrent subject: "' + state.meta.subject + '". Current preheader: "' + state.meta.preheader + '".' +
      '\nReturn JSON only: {"intro":"","subject":"","preheader":""}';
  },

  /* Hand-off files for an automation or agent the user runs with their own API key (an n8n workflow, their own script).
     They carry the issue and the confirmed recipients, never a key. */
  handoff(state, html) {
    return Object.assign({ kind: 'newsletter-handoff', note: 'For an automation or agent you run with your own API key. Send each recipient their own copy or use BCC, and confirm the count and subject before sending. Contains no API keys.' }, NL.webhookPayload(state, html));
  },
  agentBrief(state, html) {
    const list = NL.lists.sendable(state), subs = list.map(s => s.email).join(', ');
    return '# Newsletter hand-off: ' + state.meta.name + ' - Issue ' + state.meta.issue + '\n\n' +
      'For an automation or agent that you run with your own API key, such as an n8n workflow or your own script. It contains no API keys.\n\n' +
      '- Subject: ' + state.meta.subject + '\n- Preheader: ' + state.meta.preheader + '\n' +
      '- From name: ' + (state.meta.fromName || state.meta.name) + '\n' +
      '- Send time: ' + (state.delivery.sendAt || 'now, after confirmation') + '\n' +
      '- Recipients with confirmed permission (' + list.length + '), send each person their own copy or use BCC, never expose the list: ' + subs + '\n\n' +
      'Before sending: confirm the recipient count and the subject. Send the HTML version, with the plain-text version as the alternative part.\n\n' +
      '## HTML version\n\n```html\n' + html + '\n```\n\n## Plain-text version\n\n```text\n' + NL.toText(state) + '```\n';
  }
};

/* ---------------- Kit v4 API (CORS is allowed by api.kit.com) ---------------- */
NL.kit = {
  base: 'https://api.kit.com/v4',
  /* The key comes from cfg.apiKey when one is being tested, otherwise from the Kit API key section (the vault). */
  async key(cfg) {
    const k = (cfg && cfg.apiKey) || (await NL.keys.load(), NL.keys.key('kit'));
    if (!k) throw new Error('Add your Kit V4 API key in the Kit API key section first (Kit: Settings > Developer > V4 Keys).');
    return k;
  },
  async req(cfg, path, body) {
    const key = await NL.kit.key(cfg);
    const res = await fetch(NL.kit.base + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json', 'X-Kit-Api-Key': key },
      body: JSON.stringify(body)
    });
    const text = await res.text();
    let data; try { data = JSON.parse(text); } catch (e) { data = { raw: text }; }
    if (!res.ok) throw new Error('Kit ' + res.status + ': ' + ((data.errors && data.errors.join('; ')) || data.raw || res.statusText));
    return data;
  },
  async get(cfg, path) {
    const key = await NL.kit.key(cfg);
    const res = await fetch(NL.kit.base + path, { headers: { 'Accept': 'application/json', 'X-Kit-Api-Key': key } });
    const text = await res.text();
    let data; try { data = JSON.parse(text); } catch (e) { data = { raw: text }; }
    if (!res.ok) throw new Error('Kit ' + res.status + ': ' + ((data.errors && data.errors.join('; ')) || data.raw || res.statusText));
    return data;
  },
  subscriberBody(s) { return { email_address: s.email, first_name: s.first_name || null }; },
  broadcastBody(state, html) {
    const k = state.kit;
    const body = {
      subject: state.meta.subject,
      preview_text: state.meta.preheader || '',
      description: state.meta.name + ' - Issue ' + state.meta.issue,
      content: html,
      public: !!k.isPublic,
      published_at: new Date().toISOString(),
      send_at: k.sendAt ? new Date(k.sendAt).toISOString() : null
    };
    if (k.templateId) body.email_template_id = Number(k.templateId);
    if (state.meta.fromEmail) body.email_address = state.meta.fromEmail;
    const ids = String(k.tagIds || '').split(/[\s,]+/).map(Number).filter(Boolean);
    if (ids.length) body.subscriber_filter = [{ any: [{ type: 'tag', ids }] }];
    return body;
  },
  curl(path, body) {
    return "curl --request POST \\\n  --url " + NL.kit.base + path + " \\\n  --header 'Content-Type: application/json' \\\n  --header 'X-Kit-Api-Key: YOUR_KIT_V4_KEY' \\\n  --data @- <<'JSON'\n" + JSON.stringify(body, null, 2) + "\nJSON";
  }
};

/* ---------------- Webhook ---------------- */
NL.webhookPayload = function (state, html) {
  return {
    app: 'custom-newsletter-creator', version: 1,
    newsletter: state.meta.name, issue: state.meta.issue, date: state.meta.date,
    subject: state.meta.subject, preheader: state.meta.preheader,
    from_name: state.meta.fromName, from_email: state.meta.fromEmail,
    send_at: state.delivery.sendAt || null, frequency: state.delivery.frequency,
    html, text: NL.toText(state), markdown: NL.toMarkdown(state),
    recipients: NL.lists.sendable(state).map(s => ({ email: s.email, first_name: s.first_name, consent_source: s.source, consent_date: s.consentDate }))
  };
};
