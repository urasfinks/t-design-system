import assert from 'node:assert/strict';
import { openCatalog } from './helpers/catalog-page.mjs';

const { page, close } = await openCatalog({ port: 4267, path: '/docs/#empty' });
try {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    for (const theme of ['light', 'dark', 'ios-dark']) {
      await page.selectOption('#theme', theme);
      const result = await page.evaluate(() => {
        const start = el => {
          const range = document.createRange();
          range.selectNodeContents(el);
          return range.getBoundingClientRect().left;
        };
        const pairs = [...document.querySelectorAll('.example-panel > .example-rule + .example-code > summary')];
        const empty = document.querySelector('#empty .example-code > summary');
        const offsets = summary => [start(summary.parentElement.previousElementSibling), start(summary)];
        return {
          count: pairs.length,
          empty: offsets(empty),
          shifted: pairs.filter(el => {
            const [rule, label] = offsets(el);
            return Math.abs(rule - label) > 0.5;
          }).length
        };
      });
      console.log(width, theme, result);
      assert.ok(result.count > 50);
      assert.equal(result.shifted, 0);
    }
  }
} finally { await close(); }
