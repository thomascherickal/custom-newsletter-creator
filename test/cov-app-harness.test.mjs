/* Shared helpers for the js/app.js coverage tests (no tests of its own). Like app.mjs, but with hooks
   that run before the scripts (and before app.js), so load-time branches and the extension context can be reached. */
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import { IDBFactory } from 'fake-indexeddb';
import { read, root, until, wait } from './app.mjs';
export { until, wait, read };

export const EMAIL = 'thomas@example.com', PIN = '48151623';
export const reply = (body, status = 200) => ({ ok: status < 300, status, statusText: 'S' + status, text: async () => (typeof body === 'string' ? body : JSON.stringify(body)), json: async () => (typeof body === 'string' ? JSON.parse(body) : body) });

export async function boot({ idb = new IDBFactory(), local = {}, hash = '', search = '', url, before, beforeApp } = {}) {
  const scripts = [], errors = [];
  const html = read('index.html').replace(/<script src="([^"]+)"><\/script>/g, (m, f) => { scripts.push(f); return ''; }).replace(/<link rel="stylesheet"[^>]+>/g, '');
  const dom = new JSDOM(html, {
    url: url || 'http://localhost/' + search + hash, runScripts: 'outside-only', pretendToBeVisual: true,
    beforeParse(w) {
      Object.defineProperty(w, 'crypto', { value: webcrypto });
      Object.assign(w, { indexedDB: idb, TextEncoder, TextDecoder, scrollTo() {} });
      w.HTMLCanvasElement.prototype.getContext = () => new Proxy({}, { get: (t, k) => (k === 'measureText' ? s => ({ width: String(s).length * 40 }) : k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
      w.HTMLCanvasElement.prototype.toDataURL = type => 'data:' + type + ';base64,AA==';
      for (const [k, v] of Object.entries(local)) w.localStorage.setItem(k, v);
      w.addEventListener('error', e => errors.push(e.error || e.message));
      w.fetch = async () => { throw new TypeError('Failed to fetch'); };
    }
  });
  const w = dom.window, $ = s => w.document.querySelector(s);
  if (before) before(w);
  const app = { w, $, idb, errors, ctx: null, reloads: 0, downloads: [], clicks: [] };
  for (const f of scripts) {
    if (f === 'js/app.js') {
      w.NL.ext.push(c => { app.ctx = c; });
      if (beforeApp) beforeApp(w, app);
    }
    new vm.Script(read(f), { filename: fileURLToPath(new URL(f, root)) }).runInContext(dom.getInternalVMContext());
  }
  w.NL.auth.reload = () => { app.reloads++; };
  w.URL.createObjectURL = blob => { app.downloads.push({ blob }); return 'blob:x' + app.downloads.length; };
  w.URL.revokeObjectURL = () => {};
  w.HTMLAnchorElement.prototype.click = function () { app.clicks.push({ href: this.href, name: this.download, target: this.target }); };
  const $$ = s => [...w.document.querySelectorAll(s)];
  Object.defineProperty(app, 'state', { get: () => app.ctx.state });
  Object.assign(app, {
    $$,
    local: () => Object.fromEntries(Object.keys(w.localStorage).map(k => [k, w.localStorage.getItem(k)])),
    toasts: () => $$('.toast').map(t => t.textContent),
    said: (re) => until(() => $$('.toast').some(t => re.test(t.textContent)), 'toast ' + re),
    clearToasts: () => $$('.toast').forEach(t => t.remove()),
    click(sel) { const el = typeof sel === 'string' ? $(sel) : sel; assert.ok(el, 'element ' + sel); el.click(); return el; },
    act(name, extra = '') { return app.click('[data-act="' + name + '"]' + extra); },
    goto(n) { app.click('#rail [data-n="' + n + '"]'); },
    fire(el, type, init = {}) { const C = /key/.test(type) ? w.KeyboardEvent : /click/.test(type) ? w.MouseEvent : w.Event; const e = new C(type, Object.assign({ bubbles: true, cancelable: true }, init)); (typeof el === 'string' ? $(el) : el).dispatchEvent(e); return e; },
    key(key, init = {}, el = w.document.body) { return app.fire(el, 'keydown', Object.assign({ key }, init)); },
    fill(sel, v) { const el = typeof sel === 'string' ? $(sel) : sel; assert.ok(el, 'field ' + sel); el.value = v; app.fire(el, 'input'); app.fire(el, 'change'); },
    check(sel, on) { const el = $(sel); el.checked = on; app.fire(el, 'change'); },
    file(sel, files) { const el = $(sel); Object.defineProperty(el, 'files', { configurable: true, value: files }); app.fire(el, 'change'); },
    async modal(title) { return until(() => $$('.scrim .modal').find(m => m.getAttribute('aria-label').startsWith(title)), 'modal ' + title); },
    async answer(title, id) { const m = await app.modal(title); app.click(m.querySelector('[data-mbtn="' + id + '"]')); await wait(20); },
    unlocked: () => until(() => !w.document.body.hasAttribute('data-locked'), 'unlock'),
    ready: () => until(() => !w.document.body.hasAttribute('data-locked') && /Encrypted and saved/.test($('#saved').textContent), 'first save'),
    submit() { app.fire('#authForm', 'submit'); },
    async signUp() {
      await until(() => $('#authForm'), 'sign-in form');
      if (!$('#authAgain')) app.click('#authCard [data-mode=create]');
      app.fill('#authEmail', EMAIL); app.fill('#authPin', PIN); app.fill('#authAgain', PIN); app.submit();
      await until(() => $('#resetPin'), 'reset PIN'); $('#resetSaved').click(); $('#resetDone').click();
    },
    async signIn() { await until(() => $('#authForm'), 'sign-in form'); app.fill('#authEmail', EMAIL); app.fill('#authPin', PIN); app.submit(); await app.unlocked(); },
    close: () => w.close()
  });
  return app;
}
export async function start(opts) { const a = await boot(opts); await a.signUp(); await a.ready(); return a; }
