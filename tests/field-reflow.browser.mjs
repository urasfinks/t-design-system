import assert from 'node:assert/strict';
import { openCatalog } from './helpers/catalog-page.mjs';

const { page, close } = await openCatalog({ port: 4293 });
try {
  for (const width of [320, 390, 1440]) for (const size of [16, 32]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(size => { document.documentElement.style.fontSize = size + 'px'; }, size);
    await page.locator('#demo-otp').fill('246810');
    assert.deepEqual(await page.locator('#demo-otp ~ .tg-otp__group .tg-otp__slot').allTextContents(), [...'246810']);
    const fields = page.locator('.tg-field:has(#demo-guests), .tg-field:has(#demo-qty), .tg-field:has(#demo-otp)');
    const results = await fields.evaluateAll(nodes => nodes.map(field => {
      const area = field.getBoundingClientRect();
      const controls = [...field.querySelectorAll('button, input, .tg-otp__slot')];
      const rects = controls.map(control => control.getBoundingClientRect());
      return {
        count: controls.length,
        inside: rects.every(r => r.left >= area.left - .5 && r.right <= area.right + .5),
        targets: controls.every((el, i) => el.matches('.tg-otp__slot') || (rects[i].width >= 44 && rects[i].height >= 44)),
        rows: new Set(rects.filter((_, i) => !controls[i].matches('.tg-otp__input')).map(r => r.y)).size
      };
    }));
    const context = JSON.stringify({ width, size, results });
    assert.deepEqual(results.map(r => r.count), [3, 3, 7], context);
    assert.ok(results.every(r => r.inside && r.targets), context);
    if (size === 16 || width === 1440) assert.ok(results.every(r => r.rows === 1), context);
    else {
      assert.equal(results[2].rows, 2, context);
      // The wider phone still has room for a horizontal stepper.
      assert.deepEqual(results.slice(0, 2).map(r => r.rows), width === 320 ? [3, 3] : [1, 1], context);
    }
  }
} finally { await close(); }
