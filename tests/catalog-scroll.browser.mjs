import assert from 'node:assert/strict';
import { openCatalog } from './helpers/catalog-page.mjs';

const { page, close } = await openCatalog({ port: 4264, path: '/docs/#picker-color' });
try {
  page.setDefaultTimeout(12000);
  for (const width of [1440, 390]) {
    await page.emulateMedia({ reducedMotion: width === 1440 ? 'no-preference' : 'reduce' });
    await page.setViewportSize({ width, height: 850 });
    await page.goto(`http://127.0.0.1:4264/docs/?width=${width}#picker-color`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => Math.abs(document.querySelector('#picker-color').getBoundingClientRect().top) < 280);
    const length = await page.evaluate(() => history.length);
    await page.mouse.move(width - 22, 400);
    const distance = await page.locator('#picker-emoji').evaluate(el => el.getBoundingClientRect().top + 83);
    await page.mouse.wheel(0, Math.round(distance));
    await page.waitForFunction(() => document.querySelector('#section-select').value === 'picker-emoji');
    const position = () => page.locator('#picker-emoji').evaluate(el => el.getBoundingClientRect().top);
    const before = await position();
    await page.reload({ waitUntil: 'networkidle' });
    const after = await position();
    console.log({ width, before, after, hash: new URL(page.url()).hash });
    assert.equal(new URL(page.url()).hash, '#picker-emoji');
    assert.ok(Math.abs(before - after) <= 1, 'reload preserves the offset within the section');
    assert.equal(await page.evaluate(() => history.length), length);
    // Reload during the debounce window. Wait for the viewport, never for history.
    for (const delta of [30, 60]) {
      await page.mouse.wheel(0, 30);
      await page.waitForFunction(top => Math.abs(document.getElementById('picker-emoji').getBoundingClientRect().top - top) <= 1, before - delta);
    }
    await page.reload({ waitUntil: 'networkidle' });
    const restored = await position();
    assert.ok(Math.abs(before - 60 - restored) <= 1, `second scroll in the same section: expected ${before - 60}, got ${restored}`);
    if (width === 1440) {
      await page.locator('.nav-link[href="#picker-color"]').click();
      await page.waitForURL('**#picker-color');
      await page.goBack();
      await page.waitForFunction(() => location.hash === '#picker-emoji');
      await page.waitForFunction(top => Math.abs(document.getElementById('picker-emoji').getBoundingClientRect().top - top) <= 1, before - 60);
      await page.goForward();
      await page.waitForFunction(() => location.hash === '#picker-color');
    }
  }
} finally { await close(); }
