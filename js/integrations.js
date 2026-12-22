/* Custom Newsletter Creator - AI providers, Kit v4 API, webhook */
window.NL = window.NL || {};

/* ---------------- AI ---------------- */
NL.ai = {
  sampleFn: null,          // set when opened as a claude.ai artifact with the "sample" capability
  manualHandler: null,     // set by the app: (prompt) => Promise<string>

  system: 'You are an expert newsletter editor. Write clear, warm, skimmable copy. Use plain language, short paragraphs and concrete details. ' +
    'Never invent statistics, quotes, people, events or URLs. If you are not certain a link exists, leave the link empty. Reply with JSON only when asked for JSON.',

  async complete(prompt, cfg) {
    const p = cfg.provider || 'manual';
    const def = NL.aiProviders.find(x => x.id === p) || {};
    const base = (cfg.base || def.base || '').replace(/\/$/, '');
    const model = cfg.model || def.model;
    if (p === 'manual') {
      if (!NL.ai.manualHandler) throw new Error('Manual mode is not available.');
      return NL.ai.manualHandler(NL.ai.system + '\n\n' + prompt);
    }
    if (p === 'claude-artifact') {
      if (!NL.ai.sampleFn) throw new Error('Built-in Claude is only available when this app is opened on claude.ai. Pick another provider in AI settings.');
      const r = await NL.ai.sampleFn(NL.ai.system + '\n\n' + prompt, { modelTier: 'default' });
      return r.text;
    }
    if (p === 'chrome') return NL.ai.chrome(prompt);
    if (def.key && !cfg.apiKey) throw new Error('Add an API key for ' + def.name + ' in AI settings.');
    let res, data;
    if (p === 'anthropic') {
      res = await fetch(base + '/messages', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': cfg.apiKey, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
        body: JSON.stringify({ model, max_tokens: 3000, system: NL.ai.system, messages: [{ role: 'user', content: prompt }] })
      });
      data = await NL.ai._json(res);
      return (data.content || []).map(b => b.text || '').join('');
    }
    if (p === 'gemini') {
      res = await fetch(base + '/models/' + encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(cfg.apiKey), {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: NL.ai.system }] }, contents: [{ role: 'user', parts: [{ text: prompt }] }] })
      });
      data = await NL.ai._json(res);
      return ((data.candidates || [])[0] || { content: { parts: [] } }).content.parts.map(x => x.text || '').join('');
    }
    /* OpenAI-compatible: OpenAI, OpenRouter, Ollama, LM Studio, custom */
    const headers = { 'content-type': 'application/json' };
    if (cfg.apiKey) headers.authorization = 'Bearer ' + cfg.apiKey;
    if (p === 'openrouter') { headers['HTTP-Referer'] = location.origin; headers['X-Title'] = 'Custom Newsletter Creator'; }
    res = await fetch(base + '/chat/completions', {
      method: 'POST', headers,
      body: JSON.stringify({ model, temperature: 0.7, messages: [{ role: 'system', content: NL.ai.system }, { role: 'user', content: prompt }] })
    });
    data = await NL.ai._json(res);
    return ((data.choices || [])[0] || { message: { content: '' } }).message.content;
  },

  /* Chrome's on-device model. Free, private, and works offline once Chrome has downloaded it. */
  async chrome(prompt) {
    const LM = window.LanguageModel, opts = { expectedInputs: [{ type: 'text', languages: ['en'] }], expectedOutputs: [{ type: 'text', languages: ['en'] }] };
    const ready = LM ? await LM.availability(opts) : 'unavailable';
    if (ready === 'unavailable') throw new Error('This browser has no built-in AI. Use a recent desktop Chrome, or pick another free option in AI settings.');
    const s = await LM.create(Object.assign({ initialPrompts: [{ role: 'system', content: NL.ai.system }] }, opts));
    try { return await s.prompt(prompt); } finally { s.destroy(); }
  },

  async _json(res) {
    const text = await res.text();
    let data; try { data = JSON.parse(text); } catch (e) { data = { raw: text }; }
    if (!res.ok) {
      const msg = (data.error && (data.error.message || data.error)) || data.message || data.raw || res.statusText;
      throw new Error('AI request failed (' + res.status + '): ' + String(msg).slice(0, 300));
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

  agentBrief(state, html) {
    const subs = NL.lists.sendable(state).map(s => s.email).join(', ');
    return '# Newsletter hand-off: ' + state.meta.name + ' - Issue ' + state.meta.issue + '\n\n' +
      'Please send the newsletter below using your email tools (for example a Gmail, Outlook or Kit connector).\n\n' +
      '- Subject: ' + state.meta.subject + '\n- Preheader: ' + state.meta.preheader + '\n' +
      '- From name: ' + (state.meta.fromName || state.meta.name) + '\n' +
      '- Send time: ' + (state.delivery.sendAt || 'now, after I confirm') + '\n' +
      '- Recipients with confirmed permission (' + NL.lists.sendable(state).length + '), send each person their own copy or use BCC, never expose the list: ' + subs + '\n\n' +
      'Before sending: show me the recipient count and the subject, and wait for my confirmation. Send the HTML version, with the plain-text version as the alternative part.\n\n' +
      '## HTML version\n\n```html\n' + html + '\n```\n\n## Plain-text version\n\n```text\n' + NL.toText(state) + '```\n';
  }
};

/* ---------------- Kit v4 API (CORS is allowed by api.kit.com) ---------------- */
NL.kit = {
  base: 'https://api.kit.com/v4',
  async req(cfg, path, body) {
    if (!cfg.apiKey) throw new Error('Add your Kit v4 API key first (Kit: Settings > Developer > V4 Keys).');
    const res = await fetch(NL.kit.base + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json', 'X-Kit-Api-Key': cfg.apiKey },
      body: JSON.stringify(body)
    });
    const text = await res.text();
    let data; try { data = JSON.parse(text); } catch (e) { data = { raw: text }; }
    if (!res.ok) throw new Error('Kit ' + res.status + ': ' + ((data.errors && data.errors.join('; ')) || data.raw || res.statusText));
    return data;
  },
  async get(cfg, path) {
    if (!cfg.apiKey) throw new Error('Add your Kit v4 API key first (Kit: Settings > Developer > V4 Keys).');
    const res = await fetch(NL.kit.base + path, { headers: { 'Accept': 'application/json', 'X-Kit-Api-Key': cfg.apiKey } });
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
