/* Loads the real index.html and scripts into jsdom, with real Web Crypto and an in-memory IndexedDB. */
import { readFileSync } from 'node:fs';
import { webcrypto } from 'node:crypto';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import { IDBFactory } from 'fake-indexeddb';

export const root = new URL('../', import.meta.url);
export const read = p => readFileSync(new URL(p, root), 'utf8');
export const wait = ms => new Promise(r => setTimeout(r, ms));
export async function until(fn, what = 'condition', ms = 8000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { const v = await fn(); if (v) return v; await wait(15); }
  throw new Error('Timed out waiting for ' + what);
}

export async function openApp({ idb = new IDBFactory(), local = {}, search = '', errors = [] } = {}) {
  const scripts = [];
  const html = read('index.html').replace(/<script src="([^"]+)"><\/script>/g, (m, f) => { scripts.push(f); return ''; }).replace(/<link rel="stylesheet"[^>]+>/g, '');
  const dom = new JSDOM(html, {
    url: 'http://localhost/' + search, runScripts: 'outside-only', pretendToBeVisual: true,
    beforeParse(w) {
      Object.defineProperty(w, 'crypto', { value: webcrypto });
      Object.assign(w, { indexedDB: idb, TextEncoder, TextDecoder, scrollTo() {} });
      w.HTMLCanvasElement.prototype.getContext = () => new Proxy({}, { get: (t, k) => (k === 'measureText' ? () => ({ width: 10 }) : k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
      w.HTMLCanvasElement.prototype.toDataURL = () => 'data:image/jpeg;base64,AA==';
      for (const [k, v] of Object.entries(local)) w.localStorage.setItem(k, v);
      w.addEventListener('error', e => errors.push(e.error || e.message));
      w.addEventListener('unhandledrejection', e => errors.push(e.reason));
    }
  });
  const w = dom.window, $ = s => w.document.querySelector(s);
  /* each file runs under its own path, so coverage can see it */
  for (const f of scripts) {
    try { new vm.Script(read(f), { filename: fileURLToPath(new URL(f, root)) }).runInContext(dom.getInternalVMContext()); }
    catch (e) { errors.push(e); }
  }
  await until(() => $('#authForm'), 'sign-in form');
  let reloads = 0; w.NL.auth.reload = () => { reloads++; };
  const app = {
    w, $, $$: s => [...w.document.querySelectorAll(s)], NL: w.NL, idb, errors,
    get reloads() { return reloads; },
    local: () => Object.fromEntries(Object.keys(w.localStorage).map(k => [k, w.localStorage.getItem(k)])),
    fill(sel, v) { const el = $(sel); el.value = v; el.dispatchEvent(new w.Event('input', { bubbles: true })); el.dispatchEvent(new w.Event('change', { bubbles: true })); },
    click(sel) { const el = typeof sel === 'string' ? $(sel) : sel; if (!el) throw new Error('No element ' + sel); el.click(); },
    act(name) { app.click('[data-act="' + name + '"]'); },
    submit() { $('#authForm').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); },
    async signUp(email = 'thomas@example.com', pin = '48151623') {
      if (!$('#authAgain')) app.click('#authCard [data-mode=create]');
      app.fill('#authEmail', email); app.fill('#authPin', pin); app.fill('#authAgain', pin); app.submit();
      const code = (await until(() => $('#resetPin'), 'reset PIN')).textContent.replace(/\D/g, '');
      $('#resetSaved').click(); $('#resetDone').click();
      return code;
    },
    async signIn(email = 'thomas@example.com', pin = '48151623') { app.fill('#authEmail', email); app.fill('#authPin', pin); app.submit(); await until(() => !w.document.body.hasAttribute('data-locked'), 'unlock'); },
    ready: () => until(() => !w.document.body.hasAttribute('data-locked') && /saved/.test($('#saved').textContent) && !/device/.test($('#saved').textContent), 'first save'),
    async continueDraft() { app.click(await until(() => $('[data-mbtn=restore]'), 'welcome back')); await app.ready(); },
    saved: () => until(async () => { await wait(300); return true; }),
    close: () => w.close()
  };
  return app;
}
