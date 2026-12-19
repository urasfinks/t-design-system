import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright';
import { readFile } from 'node:fs/promises';

const browser = await (process.argv.includes('--webkit') ? webkit : chromium).launch();
try {
  const page = await browser.newPage();
  await page.setContent(`<article class="tg-card"><div class="tg-list">
    <button class="tg-btn">Далее</button><button class="tg-btn tg-btn--pill">Ещё</button>
    <div class="tg-avatar"></div></div></article>`);
  await page.addStyleTag({ content: await readFile('dist/t-design-system.css', 'utf8') });
  const supported = await page.evaluate(() => CSS.supports('corner-shape', 'superellipse(1.5)'));
  for (const theme of ['light', 'dark', 'ios-dark']) {
    const measure = profile => page.evaluate(({ theme, profile }) => {
      const root = document.documentElement;
      root.dataset.theme = theme;
      root.style.setProperty('--corner-shape', profile);
      return [...document.querySelectorAll('[class]')].map(el => {
        const css = getComputedStyle(el);
        return [css.getPropertyValue('corner-shape'), css.borderRadius, el.offsetWidth, el.offsetHeight];
      });
    }, { theme, profile });
    const normal = await measure('');
    const round = await measure('round');
    assert.deepEqual(normal.map(row => row.slice(1)), round.map(row => row.slice(1)));
    assert.deepEqual(normal.map(row => row[1]), supported
      ? ['28px', '28px', '18px', '9999px', '50%']
      : ['21px', '21px', '14px', '9999px', '50%']);
    if (supported) {
      assert.deepEqual(normal.map(row => row[0]), [...Array(3).fill('superellipse(1.5)'), 'round', 'round']);
      assert.ok(round.every(row => row[0] === 'round'));
    }
  }
  console.log(browser.browserType().name(), supported ? 'continuous corners' : 'radius fallback');
} finally { await browser.close(); }
