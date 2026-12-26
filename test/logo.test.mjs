import test from 'node:test';
import assert from 'node:assert/strict';
import { openApp, read } from './app.mjs';

test('logos keep their ratio inside a size box and are not rounded or cropped', async () => {
  const a = await openApp();
  const s = a.NL.sampleState();
  s.logo = { src: 'https://example.com/tall.png', alt: 'Tall logo' };
  s.style.logoSize = 96;
  const img = /<img[^>]*alt="Tall logo"[^>]*>/.exec(a.NL.render(s, { editable: false }))[0];
  for (const want of ['width:auto', 'height:auto', 'max-width:96px', 'max-height:96px']) assert.ok(img.includes(want), want + ' in ' + img);
  assert.ok(!img.includes('border-radius'), img);
  assert.match(read('css/app.css'), /:is\(\.brand, \.auth-brand, \.credit\) img \{ object-fit: contain; border-radius: 0/);
  a.close();
});
