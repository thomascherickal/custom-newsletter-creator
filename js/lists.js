/* Custom Newsletter Creator - email list import review and permission (consent) tracking.
   Every import is checked before anything is added, and every reader carries a permission status:
   confirmed (can be sent to), requested (asked, waiting) or unknown (ask first). */
window.NL = window.NL || {};
NL.ext = NL.ext || [];

NL.lists = {
  role: ['admin', 'administrator', 'info', 'contact', 'sales', 'support', 'help', 'office', 'billing', 'accounts', 'hr', 'jobs', 'careers', 'marketing', 'team', 'hello', 'enquiries', 'inquiries', 'webmaster', 'postmaster', 'abuse', 'noreply', 'no-reply', 'donotreply', 'do-not-reply', 'mailer-daemon', 'root', 'security', 'privacy', 'legal', 'press', 'media', 'newsletter', 'list', 'all', 'everyone', 'staff'],
  disposable: ['mailinator.com', 'guerrillamail.com', 'guerrillamail.net', 'sharklasers.com', '10minutemail.com', 'tempmail.com', 'temp-mail.org', 'tempmail.net', 'yopmail.com', 'trashmail.com', 'getnada.com', 'dispostable.com', 'maildrop.cc', 'throwawaymail.com', 'fakeinbox.com', 'mintemail.com', 'emailondeck.com', 'moakt.com', 'tempail.com', 'burnermail.io', 'mohmal.com', 'mailnesia.com', 'spamgourmet.com', 'mytemp.email', 'tempr.email', 'discard.email', 'mailcatch.com', 'inboxkitten.com'],
  typos: { 'gmial.com': 'gmail.com', 'gmal.com': 'gmail.com', 'gmaill.com': 'gmail.com', 'gamil.com': 'gmail.com', 'gnail.com': 'gmail.com', 'gmail.co': 'gmail.com', 'gmail.con': 'gmail.com', 'gmail.cm': 'gmail.com', 'gmai.com': 'gmail.com',
    'hotmial.com': 'hotmail.com', 'hotmal.com': 'hotmail.com', 'hotmail.co': 'hotmail.com', 'hotmail.con': 'hotmail.com', 'homtail.com': 'hotmail.com',
    'yahooo.com': 'yahoo.com', 'yaho.com': 'yahoo.com', 'yahoo.co': 'yahoo.com', 'yahoo.con': 'yahoo.com', 'yhoo.com': 'yahoo.com',
    'outlok.com': 'outlook.com', 'outllok.com': 'outlook.com', 'outlook.co': 'outlook.com', 'outlook.con': 'outlook.com',
    'iclod.com': 'icloud.com', 'icloud.co': 'icloud.com', 'icoud.com': 'icloud.com', 'protonmal.com': 'protonmail.com', 'rediffmal.com': 'rediffmail.com' },
  valid: e => /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[a-z]{2,}$/i.test(e),
  yes: v => /^(y|yes|true|1|opted[ -]?in|subscribed|confirmed|granted|consent(ed)?)$/i.test(String(v || '').trim()),
  no: v => /^(n|no|false|0|opted[ -]?out|unsubscribed|declined|denied|revoked)$/i.test(String(v || '').trim()),

  /* Parse pasted text or CSV into rows: {email, first_name, consent, source, date, raw} */
  parse(text) {
    const lines = String(text || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const rows = [];
    let cols = null;
    const splitCsv = line => { const out = []; let cur = '', q = false; for (const ch of line) { if (ch === '"') q = !q; else if ((ch === ',' || ch === ';' || ch === '\t') && !q) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out.map(c => c.trim()); };
    if (lines.length && /e-?mail/i.test(lines[0]) && !/@/.test(lines[0])) cols = splitCsv(lines.shift()).map(h => h.toLowerCase());
    const idx = re => cols ? cols.findIndex(c => re.test(c)) : -1;
    const ei = idx(/^(e-?mail|email[_ ]?address)$/), fi = idx(/^(first[_ ]?name|firstname|given[_ ]?name)$/), ni = idx(/^(name|full[_ ]?name)$/);
    const ci = idx(/(consent|opt[_ -]?in|subscribed|permission|gdpr|marketing)/), si = idx(/^(source|signup[_ ]?source|origin)$/), di = idx(/(consent[_ ]?date|opt[_ -]?in[_ ]?date|signup[_ ]?date|date)/);
    lines.forEach(line => {
      if (cols) {
        const c = splitCsv(line);
        rows.push({ email: (c[ei] || '').toLowerCase(), first_name: fi >= 0 ? c[fi] || '' : (ni >= 0 ? (c[ni] || '').split(' ')[0] : ''),
          consent: ci >= 0 ? (NL.lists.yes(c[ci]) ? 'yes' : NL.lists.no(c[ci]) ? 'no' : '') : '', source: si >= 0 ? c[si] || '' : '', date: di >= 0 ? c[di] || '' : '', raw: line });
        return;
      }
      line.split(/;|,(?=[^,]*@)/).forEach(part => {
        part = part.trim(); if (!part) return;
        const m = part.match(/([^\s,;<>"]+@[^\s,;<>"]+)/);
        const name = m ? part.replace(m[0], '').replace(/[<>",]/g, ' ').trim().split(/\s+/)[0] || '' : '';
        rows.push({ email: m ? m[1].toLowerCase().replace(/[.)]+$/, '') : '', first_name: name, consent: '', source: '', date: '', raw: part });
      });
    });
    return rows;
  },

  /* Classify every row before import */
  analyze(rows, state) {
    const have = new Set(state.subscribers.map(s => s.email));
    const supp = new Set((state.suppress || []).map(s => s.toLowerCase()));
    const seen = new Set();
    const g = { ok: [], typo: [], role: [], disposable: [], dup: [], existing: [], suppressed: [], invalid: [], declined: [] };
    rows.forEach(r => {
      if (!r.email || !NL.lists.valid(r.email)) { g.invalid.push(r); return; }
      const [local, domain] = r.email.split('@');
      const fix = NL.lists.typos[domain];
      if (fix) r.suggest = local + '@' + fix;
      const key = r.suggest || r.email;
      if (seen.has(key)) { g.dup.push(r); return; }
      seen.add(key);
      if (have.has(key)) { g.existing.push(r); return; }
      if (supp.has(key)) { g.suppressed.push(r); return; }
      if (r.consent === 'no') { g.declined.push(r); return; }
      if (NL.lists.disposable.includes(domain)) { g.disposable.push(r); return; }
      if (NL.lists.role.includes(local.replace(/[._-]?\d+$/, ''))) { g.role.push(r); return; }
      if (fix) { g.typo.push(r); return; }
      g.ok.push(r);
    });
    return g;
  },

  sendable: state => state.subscribers.filter(s => s.consent === 'confirmed'),

  permissionEmail(state) {
    const m = state.meta;
    const topics = state.topics.filter(t => t.include !== false).map(t => t.title).slice(0, 4).join(', ');
    return {
      subject: 'Would you like to receive ' + m.name + '?',
      body: 'Hi,\n\nI am starting ' + m.name + (m.tagline ? ' - ' + m.tagline.charAt(0).toLowerCase() + m.tagline.slice(1) : '') + '. It is a ' + (state.delivery.frequency === 'one-off' ? 'short' : state.delivery.frequency) + ' email' + (topics ? ' about ' + topics : '') + '.\n\n'
        + 'I will only send it if you say yes. ' + (m.subscribeUrl ? 'To join, confirm here: ' + m.subscribeUrl + '\nOr simply reply "Yes" to this email.' : 'To join, simply reply "Yes" to this email.') + '\n\n'
        + 'If you would rather not, just ignore this message. I will not add you or email you about it again.\n\n'
        + 'Thank you,\n' + (m.fromName || m.author || m.name)
    };
  }
};

NL.ext.push(function (ctx) {
  const esc = NL.esc, L = NL.lists, A = ctx.A;
  const today = () => new Date().toISOString().slice(0, 10);
  const badge = c => c === 'confirmed' ? '<span class="badge ok">Confirmed</span>' : c === 'requested' ? '<span class="badge wait">Asked</span>' : '<span class="badge no">No permission yet</span>';

  /* ---------- Import review ---------- */
  NL.ui.reviewImport = async function (text, origin) {
    const st = ctx.state;
    const rows = L.parse(text);
    if (!rows.length) { ctx.toast('Paste at least one address.'); return; }
    const g = L.analyze(rows, st);
    const hasConsentCol = rows.some(r => r.consent);
    const list = (arr, f) => arr.length ? '<details><summary class="small">' + arr.length + ' shown</summary><p class="small muted" style="overflow-wrap:anywhere">' + arr.slice(0, 40).map(f || (r => esc(r.email || r.raw))).join(', ') + (arr.length > 40 ? ' ...' : '') + '</p></details>' : '';
    const stat = (cls, n, label) => '<div class="' + cls + '"><b>' + n + '</b>' + esc(label) + '</div>';
    const html = '<p class="small muted">' + rows.length + ' rows read from ' + esc(origin) + '. Nothing is added until you confirm.' + (hasConsentCol ? ' A permission column was found and is used for each row.' : '') + '</p>'
      + '<div class="grid-stats">' + stat('ok', g.ok.length, 'ready') + stat('wait', g.typo.length, 'likely typos') + stat('wait', g.role.length, 'role addresses') + stat('no', g.disposable.length, 'disposable')
      + stat('', g.dup.length, 'duplicates in file') + stat('', g.existing.length, 'already on list') + stat('no', g.suppressed.length, 'on do-not-email list') + stat('no', g.declined.length, 'said no') + stat('no', g.invalid.length, 'invalid') + '</div>'
      + (g.typo.length ? '<label class="check"><input type="checkbox" name="fixTypos" checked><span class="small">Fix likely typos (' + g.typo.slice(0, 3).map(r => esc(r.email) + ' &rarr; ' + esc(r.suggest)).join(', ') + (g.typo.length > 3 ? ' ...' : '') + ')</span></label><br>' : '')
      + (g.role.length ? '<label class="check"><input type="checkbox" name="incRole"><span class="small">Include role addresses such as info@ and sales@. They often reach many people and get more complaints.</span></label>' + list(g.role) : '')
      + (g.disposable.length ? '<label class="check"><input type="checkbox" name="incDisp"><span class="small">Include disposable addresses (not recommended)</span></label>' + list(g.disposable) : '')
      + (g.invalid.length ? '<p class="small" style="margin-top:6px">Invalid rows skipped:</p>' + list(g.invalid, r => esc(r.raw)) : '')
      + (g.suppressed.length ? '<p class="small" style="margin-top:6px">Skipped because they are on your do-not-email list:</p>' + list(g.suppressed) : '')
      + (g.declined.length ? '<p class="small" style="margin-top:6px">Skipped because the file says they did not agree:</p>' + list(g.declined) : '')
      + '<hr><h3 style="margin-bottom:6px">Permission</h3><p class="small muted">Email laws such as GDPR, CAN-SPAM and India\'s DPDP Act expect you to have permission and to be able to show where it came from.</p>'
      + '<label class="field"><span>How did these people agree to hear from you?</span><select name="basis">'
      + '<option value="form">They signed up through my website or a signup form</option>'
      + '<option value="optin">They are customers or contacts who explicitly opted in to emails</option>'
      + '<option value="event">They ticked a box or signed a sheet at an event</option>'
      + '<option value="unknown" selected>I am not sure, I need to ask them first</option></select></label>'
      + '<div class="fields"><label class="field"><span>Source (kept in your consent log)</span><input type="text" name="source" value="' + esc(origin === 'pasted text' ? '' : origin) + '" placeholder="For example: website form, June meetup"></label>'
      + '<label class="field"><span>Date they agreed</span><input type="date" name="date" value="' + today() + '"></label></div>'
      + '<label class="check"><input type="checkbox" name="attest"><span class="small">I confirm these people agreed to receive this newsletter and I can show proof if asked. Required for any choice except "I am not sure".</span></label>';
    const r = await ctx.modal('Review import', html, [{ id: 'cancel', label: 'Cancel' }, { id: 'ok', label: 'Import', primary: true }]);
    if (r.id !== 'ok') return;
    const v = r.el._values;
    const confirmedBasis = v.basis !== 'unknown';
    if (confirmedBasis && !v.attest) { ctx.toast('Tick the confirmation, or choose "I am not sure" to import them as needing permission.', true); return NL.ui.reviewImport(text, origin); }
    let take = g.ok.slice();
    if (v.fixTypos) take = take.concat(g.typo.map(x => Object.assign({}, x, { email: x.suggest }))); else take = take.concat(g.typo);
    if (v.incRole) take = take.concat(g.role);
    if (v.incDisp) take = take.concat(g.disposable);
    const now = new Date().toISOString();
    take.forEach(x => st.subscribers.push({
      email: x.email, first_name: x.first_name || '',
      consent: x.consent === 'yes' || confirmedBasis ? 'confirmed' : 'unknown',
      source: x.source || v.source || ({ form: 'Signup form', optin: 'Opted-in customer or contact', event: 'Event signup', unknown: 'Imported, not yet confirmed' }[v.basis]),
      consentDate: x.consent === 'yes' || confirmedBasis ? (x.date || v.date || today()) : '', addedAt: now,
      role: g.role.includes(x) || undefined
    }));
    ctx.save(); ctx.renderStage();
    const unk = take.filter(x => !(x.consent === 'yes' || confirmedBasis)).length;
    ctx.toast(take.length + ' added' + (unk ? ', ' + unk + ' need permission before you can email them' : ''));
  };

  /* ---------- List card for stage 3 ---------- */
  let filter = '', status = 'all';
  NL.ui.listCard = function () {
    const st = ctx.state, subs = st.subscribers;
    const n = k => subs.filter(s => (s.consent || 'unknown') === k).length;
    const shown = subs.map((s, i) => ({ s, i })).filter(x => (status === 'all' || (x.s.consent || 'unknown') === status) && (!filter || (x.s.email + ' ' + (x.s.first_name || '') + ' ' + (x.s.source || '')).toLowerCase().includes(filter.toLowerCase())));
    return '<section class="card" style="margin-top:16px"><h2>Email list</h2><p class="hint">Paste addresses (one per line, or "Name &lt;email&gt;") or import a CSV. A CSV can include first name, consent or opt-in, source and date columns. Every import is checked before anything is added.</p>'
      + '<div class="grid2"><div><textarea id="bulk" aria-label="Paste email addresses" placeholder="asha@example.com&#10;Ben Kumar &lt;ben@example.com&gt;&#10;cara@example.com, Cara"></textarea>'
      + '<div class="row" style="margin-top:8px"><button class="btn pri" data-act="addEmails">Check and add</button><button class="btn" data-act="importCsv">Import CSV</button><button class="btn" data-act="openSuppress">Do-not-email list (' + (st.suppress || []).length + ')</button></div>'
      + '<div class="row" style="margin-top:8px"><button class="btn sm mag" data-act="askPermission"' + (n('unknown') ? '' : ' disabled') + '>Ask ' + n('unknown') + (n('unknown') === 1 ? ' person' : ' people') + ' for permission</button><button class="btn sm" data-act="confirmRequested"' + (n('requested') ? '' : ' disabled') + '>Mark replies as confirmed</button>'
      + '<button class="btn sm" data-act="exportConsent"' + (subs.length ? '' : ' disabled') + '>Export consent log</button><button class="btn sm ghost" data-act="removeUnconfirmed"' + (n('unknown') + n('requested') ? '' : ' disabled') + '>Remove those without permission</button><button class="btn sm ghost" data-act="clearList"' + (subs.length ? '' : ' disabled') + '>Clear list</button></div>'
      + '<p class="small muted" style="margin-top:10px">Only readers with confirmed permission are sent to Kit, your email app, a webhook or an AI agent. Readers who have not confirmed are kept here so you can ask them.</p></div>'
      + '<div><div class="grid-stats"><div><b>' + subs.length + '</b>on the list</div><div class="ok"><b>' + n('confirmed') + '</b>confirmed</div><div class="wait"><b>' + n('requested') + '</b>asked, waiting</div><div class="no"><b>' + n('unknown') + '</b>need permission</div></div>'
      + '<div class="row" style="margin-bottom:8px"><input type="search" id="filter3" placeholder="Filter by email, name or source" aria-label="Filter the list" value="' + esc(filter) + '" style="flex:2 1 160px">'
      + '<select id="status3" aria-label="Filter by permission" style="flex:1 1 120px;width:auto">' + [['all', 'Everyone'], ['confirmed', 'Confirmed'], ['requested', 'Asked'], ['unknown', 'Need permission']].map(o => '<option value="' + o[0] + '"' + (status === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select></div>'
      + '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Email</th><th>First name</th><th>Permission</th><th><span class="sr">Remove</span></th></tr></thead><tbody>'
      + (shown.length ? shown.slice(0, 300).map(x => '<tr><td class="em">' + esc(x.s.email) + (x.s.role ? ' <span class="badge wait" title="Role address">role</span>' : '') + '<br><span class="small muted">' + esc(x.s.source || '') + (x.s.consentDate ? ', ' + esc(x.s.consentDate) : '') + '</span></td>'
        + '<td><input type="text" aria-label="First name for ' + esc(x.s.email) + '" data-bind="subscribers.' + x.i + '.first_name" value="' + esc(x.s.first_name || '') + '" style="min-height:32px;padding:4px 8px;font-size:14px"></td>'
        + '<td>' + badge(x.s.consent) + '<br><select data-consent="' + x.i + '" aria-label="Permission for ' + esc(x.s.email) + '"><option value="confirmed"' + (x.s.consent === 'confirmed' ? ' selected' : '') + '>Confirmed</option><option value="requested"' + (x.s.consent === 'requested' ? ' selected' : '') + '>Asked</option><option value="unknown"' + (!x.s.consent || x.s.consent === 'unknown' ? ' selected' : '') + '>Need permission</option></select></td>'
        + '<td><button class="btn sm icon ghost" data-act="removeEmail" data-i="' + x.i + '" aria-label="Remove ' + esc(x.s.email) + '">&times;</button></td></tr>').join('')
        : '<tr><td colspan="4" class="muted">' + (subs.length ? 'No match.' : 'Your list is empty.') + '</td></tr>')
      + '</tbody></table></div>' + (shown.length > 300 ? '<p class="small muted">Showing 300 of ' + shown.length + '.</p>' : '') + '</div></div></section>';
  };

  document.addEventListener('input', e => {
    if (e.target.id === 'filter3') { filter = e.target.value; const pos = e.target.selectionStart; ctx.renderStage(); const f = document.getElementById('filter3'); if (f) { f.focus(); f.setSelectionRange(pos, pos); } }
  });
  document.addEventListener('change', async e => {
    if (e.target.id === 'status3') { status = e.target.value; ctx.renderStage(); }
    const ci = e.target.dataset && e.target.dataset.consent;
    if (ci !== undefined) {
      const s = ctx.state.subscribers[+ci], v = e.target.value;
      if (v === 'confirmed' && s.consent !== 'confirmed') {
        const r = await ctx.modal('Confirm permission for ' + s.email + '?', '<p>Only mark this if the person agreed to receive your newsletter, for example by replying yes or signing up.</p><label class="field"><span>How they agreed</span><input type="text" name="src" value="Replied yes" ></label>', [{ id: 'cancel', label: 'Cancel' }, { id: 'ok', label: 'Confirm', primary: true }]);
        if (r.id !== 'ok') { ctx.renderStage(); return; }
        s.source = r.el._values.src || s.source; s.consentDate = today();
      }
      s.consent = v; if (v !== 'confirmed') s.consentDate = s.consentDate && v === 'confirmed' ? s.consentDate : '';
      ctx.save(); ctx.renderStage();
    }
  });

  /* ---------- Actions ---------- */
  A.addEmails = () => NL.ui.reviewImport(document.getElementById('bulk').value, 'pasted text');
  A.askPermission = async () => {
    const st = ctx.state, who = st.subscribers.filter(s => !s.consent || s.consent === 'unknown');
    const em = L.permissionEmail(st);
    const r = await ctx.modal('Ask ' + who.length + (who.length === 1 ? ' person' : ' people') + ' for permission', '<p class="small muted">Send this one-off message from your own email, with everyone in BCC. When people reply yes, mark them as confirmed. Tip: add a Kit signup form link as the "Subscribe link" in stage 6 so people can confirm with one click (double opt-in).</p>'
      + '<label class="field"><span>Subject</span><input type="text" name="subj" value="' + esc(em.subject) + '"></label><label class="field"><span>Message</span><textarea name="body" rows="10">' + esc(em.body) + '</textarea></label>'
      + '<p class="small"><b>BCC (' + who.length + '):</b> <span class="muted" style="overflow-wrap:anywhere">' + esc(who.slice(0, 20).map(s => s.email).join(', ')) + (who.length > 20 ? ' ...' : '') + '</span></p>',
    [{ id: 'cancel', label: 'Cancel' }, { id: 'copy', label: 'Copy message and addresses' }, { id: 'mail', label: 'Open email app', primary: true }]);
    if (r.id === 'cancel') return;
    const v = r.el._values, bcc = who.map(s => s.email).join(',');
    if (r.id === 'copy') ctx.copy('BCC: ' + bcc + '\nSubject: ' + v.subj + '\n\n' + v.body, 'Permission request');
    if (r.id === 'mail') { const a = document.createElement('a'); a.href = 'mailto:?bcc=' + encodeURIComponent(bcc) + '&subject=' + encodeURIComponent(v.subj) + '&body=' + encodeURIComponent(v.body); a.target = '_blank'; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove(); }
    const c = await ctx.modal('Did you send it?', '<p>Mark these ' + who.length + ' people as "Asked" so you can track replies.</p>', [{ id: 'cancel', label: 'Not yet' }, { id: 'ok', label: 'Yes, mark as asked', primary: true }]);
    if (c.id === 'ok') { who.forEach(s => { s.consent = 'requested'; s.askedAt = today(); }); ctx.save(); ctx.renderStage(); }
  };
  A.confirmRequested = async () => {
    const st = ctx.state, req = st.subscribers.filter(s => s.consent === 'requested');
    const r = await ctx.modal('Who said yes?', '<p class="small muted">Tick the people who replied yes or signed up. Everyone else stays as "Asked".</p><div class="stack" style="gap:2px;max-height:50vh;overflow:auto">'
      + req.map((s, k) => '<label class="check"><input type="checkbox" name="c' + k + '"><span class="small">' + esc(s.email) + (s.first_name ? ' (' + esc(s.first_name) + ')' : '') + '</span></label>').join('') + '</div>',
    [{ id: 'cancel', label: 'Cancel' }, { id: 'ok', label: 'Confirm ticked', primary: true }]);
    if (r.id !== 'ok') return;
    let n = 0; req.forEach((s, k) => { if (r.el._values['c' + k]) { s.consent = 'confirmed'; s.consentDate = today(); s.source = (s.source ? s.source + '; ' : '') + 'confirmed by reply'; n++; } });
    ctx.save(); ctx.renderStage(); ctx.toast(n + ' confirmed');
  };
  A.removeUnconfirmed = async () => {
    const st = ctx.state, n = st.subscribers.filter(s => s.consent !== 'confirmed').length;
    const r = await ctx.modal('Remove ' + n + ' people without permission?', '<p>They are removed from this app only.</p>', [{ id: 'cancel', label: 'Cancel' }, { id: 'ok', label: 'Remove', primary: true }]);
    if (r.id === 'ok') { st.subscribers = st.subscribers.filter(s => s.consent === 'confirmed'); ctx.save(); ctx.renderStage(); }
  };
  A.exportConsent = () => {
    const q = v => '"' + String(v || '').replace(/"/g, '""') + '"';
    ctx.download(NL.slug(ctx.state.meta.name) + '-consent-log.csv', 'text/csv', 'email,first_name,permission,source,consent_date,asked_at,added_at\n'
      + ctx.state.subscribers.map(s => [s.email, s.first_name, s.consent || 'unknown', s.source, s.consentDate, s.askedAt, s.addedAt].map(q).join(',')).join('\n') + '\n');
  };
  A.openSuppress = async () => {
    const st = ctx.state;
    const r = await ctx.modal('Do-not-email list', '<p class="small muted">People who unsubscribed, bounced or asked not to be contacted. They are removed from your list now and skipped in every future import.</p><label class="field"><span>One address per line</span><textarea name="list" rows="10">' + esc((st.suppress || []).join('\n')) + '</textarea></label>',
      [{ id: 'cancel', label: 'Cancel' }, { id: 'ok', label: 'Save', primary: true }]);
    if (r.id !== 'ok') return;
    st.suppress = Array.from(new Set(String(r.el._values.list).split(/[\s,;]+/).map(x => x.trim().toLowerCase()).filter(L.valid)));
    const before = st.subscribers.length; const set = new Set(st.suppress);
    st.subscribers = st.subscribers.filter(s => !set.has(s.email));
    ctx.save(); ctx.renderStage(); ctx.toast(st.suppress.length + ' on the do-not-email list' + (before - st.subscribers.length ? ', ' + (before - st.subscribers.length) + ' removed from your list' : ''));
  };
});
