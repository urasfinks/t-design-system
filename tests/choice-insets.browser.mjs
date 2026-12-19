import assert from 'node:assert/strict';
import { openCatalog } from './helpers/catalog-page.mjs';

const { page, close } = await openCatalog({ port: 4389 });
try {
  for (const width of [320, 375, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const theme of ['light', 'dark', 'ios-dark']) {
      const result = await page.evaluate(theme => {
        const root = document.documentElement;
        root.dataset.theme = theme;
        const all = selector => [...document.querySelectorAll(selector)];
        const insets = selector => [...new Set(all(selector).flatMap(el => {
          const s = getComputedStyle(el);
          return [s.paddingInlineStart, s.paddingInlineEnd];
        }))];
        const counters = all('.tg-avatar-group__more').map(el => {
          const b = el.getBoundingClientRect();
          const range = document.createRange();
          range.selectNodeContents(el);
          const text = range.getBoundingClientRect();
          return [b.width, b.height, text.left - b.left, b.right - text.right];
        });
        const overflow = all('.tg-segmented, .tg-site-nav, .tg-table-toolbar__filters, .tg-avatar-group')
          .filter(el => el.scrollWidth > el.clientWidth + 1)
          .map(el => el.querySelector('legend')?.textContent ?? el.className);
        const filterRows = new Set(all('.tg-table-toolbar__filters .tg-chip').map(el => el.offsetTop)).size;
        return { counters, overflow, filterRows, pageOverflow: root.scrollWidth > innerWidth,
          chips: insets('.tg-chip'), segments: insets('.tg-segmented__item'), links: insets('.tg-site-nav__link') };
      }, theme);
      const context = JSON.stringify({ width, theme, result });
      assert.equal(result.pageOverflow, false, context);
      // The project view has an existing horizontally scrollable radio group.
      assert.ok(result.overflow.every(name => name === 'Вид проектов'), context);
      if (width >= 375) assert.equal(result.filterRows, 1, context);
      for (const values of [result.chips, result.segments, result.links]) {
        assert.deepEqual(values, [width <= 576 ? '12px' : '16px'], context);
      }
      const [short, long] = result.counters;
      assert.ok(Math.abs(short[0] - short[1]) < 1 && long[0] > long[1], context);
      assert.ok(long[2] >= 11.5 && Math.abs(long[2] - long[3]) < 1, context);
    }
  }
  await page.evaluate(() => document.documentElement.style.setProperty('--space-4', '10px'));
  for (const selector of ['.tg-chip', '.tg-site-nav__link', '.tg-segmented__item', '.tg-avatar-group__more']) {
    assert.equal(await page.locator(selector).first().evaluate(el => getComputedStyle(el).paddingInlineStart), '10px', selector);
  }
  console.log('Choice and counter insets passed across 5 widths, 3 themes and token overrides.');
} finally { await close(); }
