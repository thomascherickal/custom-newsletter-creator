/* Custom Newsletter Creator - library of saved issues, and the ideas inbox. Both are encrypted. */
window.NL = window.NL || {};
NL.ext = NL.ext || [];

NL.library = (function () {
  const V = () => NL.vault, fileOf = id => 'library/' + id + '.json';
  const list = async () => (await V().readJSON('library.json')) || [];
  /* The issue is written before the index, so the index never points at a missing issue. */
  async function save(state, note, id) {
    const m = state.meta, entry = { id: id || Date.now().toString(36) + NL.uid(), name: m.name, issue: m.issue, subject: m.subject || '', note: note || '', words: NL.wordCount(state), savedAt: new Date().toISOString() };
    await V().writeJSON(fileOf(entry.id), NL.keys.scrub(NL.persist.withoutKeys(state)));
    await V().writeJSON('library.json', [entry].concat((await list()).filter(x => x.id !== entry.id)));
    return entry;
  }
  const load = id => V().readJSON(fileOf(id));
  async function remove(id) { await V().writeJSON('library.json', (await list()).filter(x => x.id !== id)); await V().removeFile(fileOf(id)); }
  return { list, save, load, remove };
})();

NL.ideas = (function () {
  const list = async () => (await NL.vault.readJSON('ideas.json')) || [];
  const write = all => NL.vault.writeJSON('ideas.json', all);
  /* Splits "Interesting piece https://site/x" into its text and its first link. */
  function parse(text) {
    const m = String(text).match(/https?:\/\/[^\s<>"]+/), url = m ? m[0].replace(/[).,;]+$/, '') : '';
    return { text: String(text).replace(url, '').replace(/\s+/g, ' ').trim(), url };
  }
  async function add(text) { const p = parse(text); if (!p.text && !p.url) return null; const idea = Object.assign({ id: NL.uid() + NL.uid(), at: new Date().toISOString() }, p); await write([idea].concat(await list())); return idea; }
  const remove = async id => write((await list()).filter(x => x.id !== id));
  const toSection = i => ({ id: NL.uid(), include: true, title: (i.text || i.url.replace(/^https?:\/\/(www\.)?/, '')).split(/(?<=[.!?])\s/)[0].slice(0, 80), body: i.text, link: i.url, linkLabel: i.url ? 'Read more' : '', image: null });
  return { list, write, add, remove, parse, toSection };
})();

NL.ext.push(function (ctx) {
  const esc = NL.esc, A = ctx.A, when = iso => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  const box = () => document.querySelector('.scrim .modal');
  const fail = e => ctx.toast(e.message, true);

  /* Puts another issue on the desk. AI settings stay as they are, and so does the do-not-email
     list: an older issue must never bring back someone who has since unsubscribed. API keys live only in the
     encrypted key store, so any key field in an opened file is dropped. */
  ctx.replaceState = function (next) {
    const cur = ctx.state;
    next.suppress = Array.from(new Set((Array.isArray(next.suppress) ? next.suppress : []).concat(cur.suppress || []).map(x => String(x).trim().toLowerCase()).filter(Boolean)));
    const stop = new Set(next.suppress);
    if (next.subscribers) next.subscribers = next.subscribers.filter(x => !stop.has(String(x.email).toLowerCase()));
    next.ai = cur.ai; next.kit = Object.assign({}, next.kit); NL.keys.scrub(next);
    ctx.state = ctx.merge(NL.sampleState(), next);
    ctx.go(ctx.state.stage || 1);
    /* Undo must not step back into the draft that was just put away (needs ctx.resetUndo from app.js). */
    if (ctx.resetUndo) ctx.resetUndo();
  };
  async function drawLibrary() {
    const el = box().querySelector('#libList'), all = await NL.library.list();
    el.innerHTML = all.length ? all.map(x => '<li data-id="' + esc(x.id) + '"><div><b>' + esc(x.name) + ', issue ' + esc(x.issue) + '</b><br><small>' + esc(x.subject || 'No subject yet') + '<br>' + (x.note ? esc(x.note) + ', ' : '') + esc(when(x.savedAt)) + ', ' + (Number(x.words) || 0) + ' words</small></div><button class="btn sm pri" data-lib="open">Open</button><button class="btn sm ghost" data-lib="remove" aria-label="Delete ' + esc(x.name) + ' issue ' + esc(x.issue) + '">Delete</button></li>').join('') : '<li class="muted">Nothing saved yet. Shipped issues are added here for you.</li>';
  }
  A.openLibrary = async function () {
    const p = ctx.modal('Library', '<p class="small muted">Keep finished issues, templates or a second newsletter. Opening one saves your current draft here first.</p><button class="btn pri" id="libSave" style="margin-top:12px">Save current draft</button><ul class="items" id="libList"></ul>', [{ id: 'close', label: 'Close' }]);
    const m = box();
    m.addEventListener('click', async e => {
      const b = e.target.closest('[data-lib]');
      try {
        if (e.target.id === 'libSave') { e.target.disabled = true; await NL.library.save(ctx.state, 'Saved by hand'); e.target.disabled = false; await drawLibrary(); }
        if (!b) return;
        const id = b.closest('li').dataset.id; b.disabled = true;
        if (b.dataset.lib === 'remove') {
          if (b.dataset.sure) { await NL.library.remove(id); await drawLibrary(); } else { b.dataset.sure = '1'; b.textContent = 'Delete for good?'; b.disabled = false; }
          return;
        }
        const next = await NL.library.load(id);
        if (!next) throw new Error('That issue could not be found.');
        await NL.library.save(ctx.state, 'Draft before opening another issue');
        m.closest('.scrim')._close('opened'); ctx.replaceState(next); ctx.toast('Opened. Your earlier draft is in the library.');
      } catch (x) { fail(x); if (b) b.disabled = false; }
    });
    drawLibrary().catch(fail);
    await p;
  };

  ctx.refreshIdeas = async () => { const n = (await NL.ideas.list()).length, el = document.getElementById('ideaCount'); if (el) el.textContent = n || ''; };
  async function drawIdeas() {
    const all = await NL.ideas.list(), topics = ctx.state.topics;
    box().querySelector('#ideaList').innerHTML = all.length ? all.map(i => '<li data-id="' + esc(i.id) + '"><div>' + esc(i.text || 'Saved link') + (i.url ? '<br><a href="' + esc(i.url) + '" target="_blank" rel="noopener noreferrer">' + esc(i.url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 60)) + '</a>' : '') + '<br><small>' + when(i.at) + '</small></div>'
      + (topics.length ? '<select aria-label="Topic to add this to" style="width:auto">' + topics.map((t, k) => '<option value="' + k + '">' + esc(t.title) + '</option>').join('') + '</select><button class="btn sm pri" data-idea="use">Add as section</button>' : '') + '<button class="btn sm ghost" data-idea="remove">Delete</button></li>').join('') : '<li class="muted">No ideas yet. Paste a link or jot a line above.</li>';
    ctx.refreshIdeas();
  }
  A.openIdeas = async function () {
    const p = ctx.modal('Ideas', '<form id="ideaForm"><label class="field"><span>A link, a quote or a half-formed thought</span><textarea id="ideaText" rows="3"></textarea></label><button class="btn pri">Keep it</button></form><p class="small muted" style="margin-top:10px">On a phone, install the app and it appears in the Share menu, so you can send pages straight here.</p><ul class="items" id="ideaList"></ul>', [{ id: 'close', label: 'Close' }]);
    const m = box();
    m.querySelector('#ideaForm').addEventListener('submit', async e => { e.preventDefault(); const t = m.querySelector('#ideaText'); try { if (await NL.ideas.add(t.value)) t.value = ''; await drawIdeas(); t.focus(); } catch (x) { fail(x); } });
    m.addEventListener('click', async e => {
      const b = e.target.closest('[data-idea]'); if (!b) return;
      const li = b.closest('li'), id = li.dataset.id; b.disabled = true;
      try {
        if (b.dataset.idea === 'use') {
          const idea = (await NL.ideas.list()).find(x => x.id === id), t = ctx.state.topics[+li.querySelector('select').value];
          t.subs.push(NL.ideas.toSection(idea)); ctx.save(); ctx.renderStage(); ctx.toast('Added to "' + t.title + '"');
        }
        await NL.ideas.remove(id); await drawIdeas();
      } catch (x) { fail(x); }
    });
    drawIdeas().catch(fail);
    await p;
  };
  /* Pages sent from the phone's Share menu arrive as ?title=&text=&url= */
  ctx.takeShared = async function () {
    const q = new URLSearchParams(location.search), parts = ['title', 'text', 'url'].map(k => q.get(k)).filter(Boolean);
    if (!parts.length) return;
    await NL.ideas.add(Array.from(new Set(parts)).join(' '));
    history.replaceState(null, '', location.pathname + location.hash);
    ctx.toast('Kept in Ideas');
  };
});
