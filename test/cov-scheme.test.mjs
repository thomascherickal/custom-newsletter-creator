import test from 'node:test';
import assert from 'node:assert/strict';
import { openApp } from './app.mjs';

test('own-colour pickers start from the background of a light theme and of a dark one', async () => {
  const a = await openApp(); await a.signUp(); await a.ready();
  for (const [id, other] of [['light', 'darkBg'], ['dark', 'lightBg']]) {
    a.click('#themeStrip .swatch[data-v=' + id + ']');
    a.act('openAppearance');
    assert.equal(a.$('.scrim [data-col=' + other + ']').value, other === 'darkBg' ? '#000000' : '#e4e5e9');
    a.click('[data-mbtn=close]');
  }
  assert.deepEqual(a.errors, []); a.close();
});
