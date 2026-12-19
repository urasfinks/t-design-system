import assert from 'node:assert/strict';
import { openCatalog } from './helpers/catalog-page.mjs';

const { page, close } = await openCatalog({ port: 4266, path: '/docs/#overlay-sheet' });
try {
  const panel = page.locator('#demo-side-dialog');
  const opener = page.locator('#open-side-dialog');
  for (const theme of ['light', 'dark', 'ios-dark']) {
    await page.selectOption('#theme', theme);
    await opener.click();
    const box = await panel.boundingBox();
    const radius = await panel.evaluate(el => getComputedStyle(el).borderRadius);
    assert.ok(box.x > 0 && box.y === 0 && box.height === page.viewportSize().height);
    await page.locator('#demo-side-title').click();
    assert.ok(await panel.isVisible());
    await page.mouse.click(box.x / 2, 200);
    const open = await panel.evaluate(el => el.open);
    console.log({ theme, radius, open });
    assert.equal(radius, '0px');
    assert.equal(open, false);
    await opener.click();
    await page.keyboard.press('Escape');
    await panel.waitFor({ state: 'hidden' });
    await opener.click();
    await panel.locator('[data-close-side]').click();
    await panel.waitFor({ state: 'hidden' });
  }
} finally { await close(); }
