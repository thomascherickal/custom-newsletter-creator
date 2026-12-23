/* Custom Newsletter Creator - sign-in screen: email and 8-digit PIN, on this device only.
   A forgotten PIN is reset with the secret 8-digit reset PIN shown once when the PIN is set. */
window.NL = window.NL || {};

(function () {
  const TRIES = 'cnc-tries', MAX_TRIES = 5, COOL_DOWN = 30000, LAST_EMAIL = 'cnc-last-email';
  const $ = id => document.getElementById(id);
  const COPY = {
    login: { title: 'Sign in', hint: 'Enter your email and 8-digit PIN.', go: 'Sign in' },
    create: { title: 'Set up your PIN', hint: 'Pick an 8-digit PIN. It encrypts everything you save here.', go: 'Create my PIN' },
    forgot: { title: 'Reset your PIN', hint: 'Use the secret reset PIN you wrote down. Your work is kept.', go: 'Reset my PIN' }
  };
  let mode = 'login', busy = false, waitTimer = null;

  /* ---------- wrong-try cool-down, kept across reloads ---------- */
  const tries = () => { try { return JSON.parse(localStorage.getItem(TRIES)) || { n: 0, until: 0 }; } catch (e) { return { n: 0, until: 0 }; } };
  const setTries = t => { try { t ? localStorage.setItem(TRIES, JSON.stringify(t)) : localStorage.removeItem(TRIES); } catch (e) { /* storage off */ } };
  function wrongTry() {
    const t = tries(); t.n++;
    if (t.n % MAX_TRIES === 0) t.until = Date.now() + COOL_DOWN * Math.min(20, Math.pow(2, t.n / MAX_TRIES - 1));
    setTries(t);
  }
  function showWait() {
    clearTimeout(waitTimer);
    const left = Math.ceil((tries().until - Date.now()) / 1000), b = $('authSubmit');
    if (left <= 0) { if (b && !busy) b.disabled = false; return false; }
    if (b) b.disabled = true;
    error('Too many wrong tries. Wait ' + left + ' seconds.');
    waitTimer = setTimeout(() => { if (!showWait()) error(''); }, 1000);
    return true;
  }
  const error = m => { const e = $('authErr'); if (e) e.textContent = m; };

  /* ---------- screens ---------- */
  const pinField = (id, label, auto) => '<label class="field"><span>' + label + '</span><input class="pin" type="password" id="' + id + '" inputmode="numeric" maxlength="8" required autocomplete="' + auto + '"></label>';
  function brand(title, hint) {
    return '<div class="auth-brand"><img src="icons/icon.svg" alt="" width="56" height="56"><div><p class="small muted">Custom Newsletter Creator</p><h1 id="authTitle">' + title + '</h1></div></div><p class="auth-hint">' + hint + '</p>';
  }
  function show(next) {
    mode = next;
    const c = COPY[mode]; let email = ''; try { email = ($('authEmail') && $('authEmail').value) || localStorage.getItem(LAST_EMAIL) || ''; } catch (e) { /* storage off */ }
    $('authCard').innerHTML = '<form id="authForm" novalidate>' + brand(c.title, c.hint)
      + '<label class="field"><span>Email</span><input type="email" id="authEmail" autocomplete="username" required value="' + NL.esc(email) + '"></label>'
      + (mode === 'forgot' ? pinField('authCode', 'Secret reset PIN', 'off') : '')
      + pinField('authPin', mode === 'login' ? 'PIN' : 'New 8-digit PIN', mode === 'login' ? 'current-password' : 'new-password')
      + (mode === 'login' ? '' : pinField('authAgain', 'Repeat the new PIN', 'new-password'))
      + '<p id="authErr" class="auth-err" role="alert"></p>'
      + '<button type="submit" class="btn pri" id="authSubmit">' + c.go + '</button>'
      + '<div class="auth-links">' + (mode === 'login' ? '<button type="button" data-mode="forgot">Forgot PIN?</button><button type="button" data-mode="create">Add another user</button>' : '<button type="button" data-mode="login" id="authBack">Back to sign in</button>') + '</div>'
      + '<p class="small muted">Your email only names your folder on this device. Nothing is sent anywhere, and there is nothing to pay for.</p></form><div class="strip auth-strip" role="group" aria-label="App theme">' + NL.ui.themeStrip() + '</div>';
    NL.vault.hasUsers().then(yes => { const b = $('authBack'); if (b) b.hidden = !yes; });
    ($(email ? (mode === 'forgot' ? 'authCode' : 'authPin') : 'authEmail')).focus();
    showWait();
  }
  function showReset(code, done) {
    $('authCard').innerHTML = brand('Your secret reset PIN', 'Write it down and keep it somewhere safe. It is shown only now. If you lose both PINs, nobody can open your work.')
      + '<output class="reset-pin" id="resetPin">' + code.slice(0, 4) + ' ' + code.slice(4) + '</output>'
      + '<label class="check"><input type="checkbox" id="resetSaved"><span>I have written it down</span></label>'
      + '<button type="button" class="btn pri" id="resetDone" disabled>Continue</button>';
    $('resetSaved').addEventListener('change', e => { $('resetDone').disabled = !e.target.checked; });
    $('resetDone').addEventListener('click', done);
    $('resetSaved').focus();
  }
  function showOldPassword() {
    return new Promise(resolve => {
      $('authCard').innerHTML = '<form id="oldForm">' + brand('Bring in your earlier work', 'We found newsletters saved with the old app password. Enter it once to move them into your PIN-protected folder.')
        + '<label class="field"><span>Old password</span><input type="password" id="oldPass" autocomplete="off" required></label><p id="authErr" class="auth-err" role="alert"></p>'
        + '<button type="submit" class="btn pri" id="authSubmit">Bring it in</button><div class="auth-links"><button type="button" id="oldSkip">Skip for now</button></div>'
        + '<p class="small muted">If you skip, the old copy stays where it is. You can bring it in later from Account.</p></form>';
      $('oldSkip').addEventListener('click', () => resolve());
      $('oldForm').addEventListener('submit', async e => {
        e.preventDefault(); $('authSubmit').disabled = true;
        try { if (await NL.legacy.migrate($('oldPass').value) !== 'password') { resolve(); return; } error('That password did not open it.'); }
        catch (x) { error(x.message); }
        $('authSubmit').disabled = false;
      });
      $('oldPass').focus();
    });
  }

  async function submit(e) {
    e.preventDefault();
    if (busy || showWait()) return;
    const v = id => ($(id) ? $(id).value.trim() : ''), email = v('authEmail'), pin = v('authPin');
    if (mode !== 'login' && pin !== v('authAgain')) { error('The two PINs do not match.'); return; }
    busy = true; $('authSubmit').disabled = true; $('authSubmit').textContent = 'One moment...'; error('');
    try {
      const first = mode === 'create' && !(await NL.vault.hasUsers());
      let code = null;
      if (mode === 'login') await NL.vault.signIn(email, pin);
      else if (mode === 'create') code = await NL.vault.create(email, pin);
      else code = await NL.vault.resetPin(email, v('authCode'), pin);
      setTries(null);
      try { localStorage.setItem(LAST_EMAIL, email); } catch (x) { /* storage off */ }
      if (code) await new Promise(done => showReset(code, done));
      if (first && await NL.legacy.migrate().catch(() => 'password') === 'password') await showOldPassword();
      enter();
    } catch (x) {
      if (x.wrongSecret) wrongTry();
      if ($('authSubmit')) { $('authSubmit').textContent = COPY[mode].go; $('authSubmit').disabled = false; }
      ['authPin', 'authAgain', 'authCode'].forEach(id => { if ($(id) && x.wrongSecret) $(id).value = ''; });
      busy = false; if (!showWait()) error(x.message || 'Something went wrong. Try again.');
    }
    busy = false;
  }

  function enter() {
    document.body.removeAttribute('data-locked');
    $('authGate').hidden = true; $('authCard').innerHTML = '';
    touch();
    if (NL.auth.onUnlock) NL.auth.onUnlock();
  }

  /* ---------- locking: save, then reload so nothing readable stays in memory ---------- */
  let last = Date.now();
  const touch = () => { last = Date.now(); };
  const signedIn = () => !!NL.vault.user;
  async function lock() {
    if (NL.auth.beforeLock && !(await NL.auth.beforeLock())) return false;
    NL.auth.reload();
    return true;
  }
  ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(t => document.addEventListener(t, touch, { passive: true }));
  function idle() {
    const min = NL.auth.idleMinutes();
    if (signedIn() && min && Date.now() - last > min * 60000) { touch(); lock(); }
  }
  setInterval(idle, 15000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) idle(); });

  document.addEventListener('submit', e => { if (e.target.id === 'authForm') submit(e); });
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('#authCard [data-mode]'); if (b && !busy) show(b.dataset.mode); });
  document.addEventListener('input', e => { if (e.target.classList && e.target.classList.contains('pin')) e.target.value = e.target.value.replace(/\D/g, '').slice(0, 8); });

  NL.auth = { lock, touch, idle, show, onUnlock: null, beforeLock: null, idleMinutes: () => 15, reload: () => location.reload() };
  NL.auth.start = async () => { show(await NL.vault.hasUsers() ? 'login' : 'create'); };
})();
