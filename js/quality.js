/* Custom Newsletter Creator - issue score and subject ideas. Rules of thumb worked out on this device, no AI. */
window.NL = window.NL || {};
NL.ext = NL.ext || [];

NL.contrast = function (a, b) { const x = NL.luma(a), y = NL.luma(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

NL.quality = (function () {
  const included = s => s.topics.filter(t => t.include !== false).map(t => ({ t, subs: t.subs.filter(x => x.include !== false) }));
  const plain = s => String(s || '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[*_]/g, '').replace(/^\s*-\s+/gm, '');
  const words = s => plain(s).match(/[\p{L}\p{N}'’-]+/gu) || [];
  function syllables(w) {
    w = w.toLowerCase().replace(/[^a-z]/g, ''); if (w.length <= 3) return 1;
    return Math.max(1, (w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '').match(/[aeiouy]{1,2}/g) || []).length);
  }
  /* Flesch reading ease: 60 to 70 is plain English, below 30 is academic. English text only. */
  function readingEase(text) {
    const w = words(text), s = plain(text).split(/[.!?]+\s|\n+/).filter(x => /\p{L}/u.test(x)).length || 1;
    if (w.length < 30) return null;
    return Math.max(0, Math.min(100, Math.round(206.835 - 1.015 * w.length / s - 84.6 * w.reduce((n, x) => n + syllables(x), 0) / w.length)));
  }
  function review(state) {
    const inc = included(state), m = state.meta, out = [], subj = (m.subject || '').trim();
    const add = (ok, points, good, fix) => out.push({ ok: !!ok, points, text: ok ? good : fix });
    const bodies = [m.intro].concat(...inc.map(x => x.subs.map(s => s.body))), text = bodies.filter(Boolean).join('\n\n');
    add(subj.length >= 20 && subj.length <= 60, 20, 'Subject length fits most inboxes', subj ? 'Subject is ' + subj.length + ' characters. Aim for 20 to 60 so phones show all of it.' : 'Write a subject line.');
    add(subj && subj !== subj.toUpperCase() && !/!!|\?\?/.test(subj), 10, 'Subject reads calmly', 'Avoid all capitals and repeated punctuation in the subject.');
    const pre = (m.preheader || '').trim();
    add(pre.length >= 30 && pre.toLowerCase() !== subj.toLowerCase(), 10, 'Preheader adds something new', 'Give the preheader 30 or more characters that the subject does not already say.');
    const ease = readingEase(text);
    add(ease === null || ease >= 45, 15, ease === null ? 'Too little text to judge reading ease yet' : 'Reading ease ' + ease + ' of 100', 'Reading ease is ' + ease + ' of 100. Shorter sentences and plainer words would help.');
    const long = [].concat(...inc.map(x => x.subs)).filter(s => String(s.body || '').split(/\n\s*\n/).some(p => !/^\s*[-*]\s/m.test(p) && words(p).length > 90));
    add(!long.length, 10, 'Paragraphs are short', 'Split the long paragraph in "' + (long[0] || {}).title + '".');
    const n = words(text).length;
    add(n >= 100 && n <= 1200, 10, n + ' words, a comfortable read', n < 100 ? 'Only ' + n + ' words so far. Most issues need 100 or more.' : n + ' words is long. Consider moving a section to the next issue.');
    const links = [].concat(...inc.map(x => x.subs)).filter(s => s.link || /\]\(https?:/.test(s.body || '')).length;
    add(links > 0, 10, links + (links === 1 ? ' section has' : ' sections have') + ' a link to follow', 'Add at least one link, so readers have somewhere to go next.');
    const modes = state.theme.mode === 'auto' ? ['light', 'dark'] : [state.theme.mode];
    const dim = modes.some(v => { const c = NL.palette(state, v); return NL.contrast(c.text, c.surface) < 4.5 || NL.contrast(c.muted, c.surface) < 4.5 || NL.contrast(c.accent, c.surface) < 3; });
    add(!dim, 15, 'Newsletter colours are easy to read', 'Some text is too close in colour to its background. Reset the colours in stage 5 or pick another palette.');
    return { items: out, score: out.reduce((a, x) => a + (x.ok ? x.points : 0), 0), ease };
  }
  /* Subject ideas made only from words already in the issue. */
  function subjects(state) {
    const inc = included(state), heads = [].concat(...inc.map(x => x.subs.map(s => plain(s.title).trim()))).filter(Boolean), topics = inc.map(x => x.t.title), m = state.meta;
    if (!heads.length) return [];
    const lower = s => /^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s, rest = heads.length - 1;
    const pre = heads.slice(1, 4).join(', ');
    return [
      [heads[0], rest ? 'Plus ' + lower(pre) : m.tagline],
      rest ? [heads[0] + ', and ' + rest + ' more', pre] : null,
      [topics[0] + ': ' + lower(heads[0]), rest ? 'Also inside: ' + lower(pre) : m.tagline],
      topics.length > 1 ? [topics.slice(0, 2).join(' and ') + ' in one read', heads.slice(0, 3).join(', ')] : null,
      [m.name + ' #' + m.issue + ': ' + lower(heads[heads.length - 1]), heads.slice(0, 3).join(', ')]
    ].filter(Boolean).map(([subject, preheader]) => ({ subject: subject.slice(0, 150), preheader: String(preheader || '').slice(0, 200) }))
      .filter((o, i, a) => a.findIndex(x => x.subject === o.subject) === i);
  }
  /* Accessibility checks: things screen-reader and low-vision readers trip over. Advice only, no points. */
  const VAGUE = /^(click here|here|read more|more|learn more|link|this|go|details|continue)$/i;
  function access(state) {
    const inc = included(state), out = [], subs = [].concat(...inc.map(x => x.subs));
    const sp = NL.sponsorFor(state);
    const imgs = [state.hero, state.logo].concat(inc.map(x => x.t.image), subs.map(x => x.image), sp ? [sp.logo, sp.productImage] : []).filter(i => i && i.src);
    const noAlt = imgs.filter(i => !String(i.alt || '').trim()).length;
    if (noAlt) out.push(noAlt + (noAlt === 1 ? ' image has' : ' images have') + ' no alt text. Screen readers will skip it or read the file name.');
    const labels = subs.filter(x => x.link).map(x => String(x.linkLabel || 'Read more').trim());
    subs.forEach(x => String(x.body || '').replace(/\[([^\]]+)\]\(https?:[^)]+\)/g, (m, t) => labels.push(t.trim())));
    const vague = {}; labels.filter(l => VAGUE.test(l)).forEach(l => { const k = l.toLowerCase(); vague[k] = (vague[k] || 0) + 1; });
    Object.keys(vague).forEach(k => { if (/^(click here|here|link|this|go)$/.test(k) || vague[k] > 1) out.push(vague[k] + (vague[k] === 1 ? ' link says' : ' links say') + ' "' + k + '". Name what each link opens, for example "Read the full report".'); });
    const shout = inc.map(x => x.t.title).concat(subs.map(x => x.title)).filter(t => /[A-Z]/.test(t || '') && t.length > 4 && t === t.toUpperCase());
    if (shout.length) out.push('"' + shout[0] + '"' + (shout.length > 1 ? ' and ' + (shout.length - 1) + ' more headings are' : ' is') + ' in capitals. Some screen readers spell capitals out letter by letter.');
    if ((Number(state.style.baseSize) || 16) < 14) out.push('Body text is under 14px. Phones may shrink it further, so 15 or 16px reads better.');
    if ((Number(state.style.lineHeight) || 1.6) < 1.4) out.push('Line spacing under 1.4 makes long paragraphs hard to follow.');
    if (inc.length > 1 && state.layout !== 'letter' && state.style.showToc === false) out.push('With several topics, the "In this issue" list helps readers jump ahead. Turn it on in stage 5.');
    return out;
  }
  return { review, subjects, readingEase, access };
})();

NL.ui = NL.ui || {};
NL.ui.scoreCard = function (state) {
  const r = NL.quality.review(state), todo = r.items.filter(x => !x.ok).sort((a, b) => b.points - a.points), ok = r.items.filter(x => x.ok);
  return '<h2>Issue score</h2><p class="hint">Rules of thumb for a clear email, checked on this device. A guide, not a forecast of opens.</p><div class="score"><b>' + r.score + '</b><div class="meter" role="img" aria-label="' + r.score + ' out of 100"><i style="width:' + r.score + '%"></i></div></div>'
    + '<ul class="checklist">' + todo.map(x => '<li class="warn">' + NL.esc(x.text) + '</li>').join('') + ok.map(x => '<li>' + NL.esc(x.text) + '</li>').join('') + '</ul>'
    + NL.ui.accessCard(state);
};
NL.ui.accessCard = function (state) {
  const a = NL.quality.access(state);
  return '<h3 style="margin:14px 0 6px">Accessibility</h3><ul class="checklist" id="accessList">' + (a.length ? a.map(x => '<li class="warn">' + NL.esc(x) + '</li>').join('') : '<li>No accessibility problems found: images are described, links are named and text is a readable size.</li>') + '</ul>';
};
