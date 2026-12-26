/* Custom Newsletter Creator - account panel: PIN, auto-lock, encrypted backup, earlier work, removal. */
window.NL = window.NL || {};
NL.ext = NL.ext || [];

NL.backup = (function () {
  const KIND = 'cnc-backup';
  async function make(state) {
    const library = [];
    for (const e of await NL.library.list()) { const s = await NL.library.load(e.id); if (s) library.push({ entry: e, state: NL.keys.scrub(NL.persist.withoutKeys(s)) }); }
    /* API keys stay in the key store on this device: they are never part of a backup. */
    return NL.vault.seal({ kind: KIND, version: 1, draft: NL.keys.scrub(NL.persist.withoutKeys(state)), library, ideas: await NL.ideas.list() });
  }
  const is = v => !!v && v.kind === KIND;
  /* Adds what is missing here. Nothing already on this device is replaced or removed. */
  async function merge(data) {
    const have = await NL.library.list(), ids = new Set(have.map(x => x.id)); let added = 0;
    const fresh = data.library.filter(x => !ids.has(x.entry.id));
    for (const x of fresh) { await NL.vault.writeJSON('library/' + x.entry.id + '.json', NL.keys.scrub(x.state)); added++; }
    if (fresh.length) await NL.vault.writeJSON('library.json', have.concat(fresh.map(x => x.entry)).sort((a, b) => b.savedAt.localeCompare(a.savedAt)));
    const ideas = await NL.ideas.list(), known = new Set(ideas.map(x => x.id)), more = data.ideas.filter(x => !known.has(x.id));
    if (more.length) await NL.ideas.write(ideas.concat(more));
    return { issues: added, ideas: more.length };
  }
  return { make, is, merge };
})();

NL.ext.push(function (ctx) {
  const esc = NL.esc, A = ctx.A;
  const pin = (name, label, auto) => '<label class="field"><span>' + label + '</span><input class="pin" type="password" inputmode="numeric" maxlength="8" name="' + name + '" autocomplete="' + auto + '"></label>';
  const LOCK = [[5, '5 minutes'], [15, '15 minutes'], [60, '1 hour'], [0, 'Never']];
  NL.auth.idleMinutes = () => (ctx.prefs.autoLock == null ? 15 : ctx.prefs.autoLock);

  /* Used when opening a file that needs another PIN or the old password. */
  ctx.askSecret = async msg => { const r = await ctx.modal('Unlock this file', '<p>' + esc(msg) + '</p><label class="field" style="margin-top:12px"><span>PIN or password</span><input type="password" name="v" autocomplete="off"></label>', [{ id: 'cancel', label: 'Cancel' }, { id: 'ok', label: 'Open', primary: true }]); return r.id === 'ok' ? r.el._values.v : null; };

  A.dlBackup = async () => { try { await ctx.download(NL.slug(ctx.state.meta.name) + '-backup-' + new Date().toISOString().slice(0, 10) + '.json', 'application/json', await NL.backup.make(ctx.state)); } catch (e) { ctx.toast(e.message, true); } };

  async function changePin() {
    const r = await ctx.modal('Change PIN', pin('now', 'Current PIN', 'current-password') + pin('next', 'New 8-digit PIN', 'new-password') + pin('again', 'Repeat the new PIN', 'new-password') + '<p class="small muted">You also get a new secret reset PIN. The old one stops working.</p>', [{ id: 'cancel', label: 'Cancel' }, { id: 'ok', label: 'Change PIN', primary: true }]);
    if (r.id !== 'ok') return;
    const v = r.el._values;
    try {
      if (v.next !== v.again) throw new Error('The two new PINs do not match.');
      const code = await NL.vault.changePin(v.now, v.next);
      await ctx.modal('Your new secret reset PIN', '<p>Write it down now. It is not shown again.</p><output class="reset-pin" style="margin-top:14px">' + code.slice(0, 4) + ' ' + code.slice(4) + '</output>', [{ id: 'ok', label: 'I have written it down', primary: true }]);
    } catch (e) { ctx.toast(e.message, true); }
  }
  async function removeUser() {
    const r = await ctx.modal('Delete this user?', '<p>This erases your drafts, library, ideas and saved keys from this device. It cannot be undone. Save a backup first if you may want them.</p><div style="margin-top:12px">' + pin('pin', 'Enter your PIN to confirm', 'off') + '</div>', [{ id: 'cancel', label: 'Keep it' }, { id: 'ok', label: 'Delete for good', primary: true }]);
    if (r.id !== 'ok') return;
    try { await ctx.flush(); await NL.vault.removeUser(r.el._values.pin); try { localStorage.removeItem('cnc-last-email'); } catch (e) { /* storage off */ } NL.auth.reload(); }
    catch (e) { ctx.toast(e.message, true); }
  }
  async function bringOld() {
    const pw = await ctx.askSecret('Enter the old app password to bring in your earlier newsletter. Your current draft is saved to the library first.');
    if (!pw) return;
    try {
      await ctx.flush(); await NL.library.save(ctx.state, 'Draft before bringing in earlier work');
      if (await NL.legacy.migrate(pw) !== 'done') throw new Error('That password did not open it.');
      const res = await NL.persist.loadStages(); ctx.replaceState(NL.persist.applyStages(NL.sampleState(), res.stages)); ctx.toast('Your earlier newsletter is open');
    } catch (e) { ctx.toast(e.message, true); }
  }
  A.openAccount = async function () {
    const old = await NL.legacy.find(), mins = NL.auth.idleMinutes();
    const r = await ctx.modal('Account', '<p>Signed in as <b>' + esc((NL.vault.user || {}).email) + '</b></p><p class="small muted">Everything is encrypted on this device with your PIN. An 8-digit PIN keeps out anyone who picks up this device, but a determined attacker with a copy of the files could work through every PIN, so keep the device itself locked too.</p>'
      + '<label class="field" style="margin-top:14px"><span>Lock the app when idle for</span><select id="autoLock">' + LOCK.map(x => '<option value="' + x[0] + '"' + (x[0] === mins ? ' selected' : '') + '>' + x[1] + '</option>').join('') + '</select></label>'
      + '<div class="row"><button class="btn" data-mbtn="pin">Change PIN</button><button class="btn" data-mbtn="backup">Save encrypted backup</button><button class="btn" data-mbtn="restore">Restore a backup</button>' + (old ? '<button class="btn" data-mbtn="old">Bring in earlier work</button>' : '') + '<button class="btn ghost" data-mbtn="remove">Delete this user</button></div>',
      [{ id: 'lock', label: 'Lock' }, { id: 'close', label: 'Done', primary: true }]);
    ({ pin: changePin, backup: A.dlBackup, restore: () => document.getElementById('fileJson').click(), old: bringOld, remove: removeUser, lock: () => A.lockApp() }[r.id] || (() => {}))();
  };
  document.addEventListener('change', e => { if (e.target.id === 'autoLock') { ctx.prefs.autoLock = Number(e.target.value); ctx.savePrefs(); } });
});
